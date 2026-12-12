import "server-only";

import { APICallError, type LanguageModel } from "ai";
import { judgeShown } from "@/agent/shown";
import {
  adaptChosenBullets,
  evaluateTailored,
  proposeStrengths,
  reviseTailored,
  scoreRelevance,
  writeSummary,
} from "@/agent/tailor";
import { describeProviderFailure, type ProviderFailure } from "@/agent/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import type { StoredJobProfile } from "@/lib/job-data";
import type {
  AtsResult,
  RemainingItem,
  RunScores,
  TailorStage,
  TailoredBullet,
  TailoredContent,
  TailoredEducation,
  TailoredJob,
  TailoredStrength,
} from "@/lib/tailor-types";
import { stripUngivenNumbers } from "@/rules/draft-numbers";
import { contentWords } from "@/rules/fit-check";
import type { LikelyProblem, ProfileSkill, ProfileTheme } from "@/rules/job-profile";
import {
  atsMatch,
  chooseThree,
  codeRelevance,
  creditShown,
  guardAdapted,
  keepStrengths,
  newPostingPhrase,
  pickAndOrder,
  reviewDecision,
  scoreOutOf100,
  skillNames,
  summaryProblems,
  keepValidSummary,
  type SourceBullet,
  type SourceJob,
} from "@/rules/tailor";
import { checkWholeResume, type ResumeIssue } from "@/rules/whole-resume";

type RunInput = {
  userId: string;
  resumeId: string;
  writer: LanguageModel;
  evaluator: LanguageModel;
  provider: string;
  model: string;
  evaluatorModel: string;
  secret: string;
};

type MasterBullet = SourceBullet & { educationId: string | null };
type MasterJob = SourceJob;
type MasterEducation = {
  id: string;
  school: string;
  degree: string;
  field: string;
  certifications: string;
  position: number;
};

export async function runTailoring(input: RunInput) {
  const admin = createAdminClient();

  try {
    if (!(await stillRunning(admin, input))) {
      return;
    }

    const loaded = await loadBundle(admin, input.userId, input.resumeId);

    if (!loaded) {
      await fail(admin, input, "This tailored resume could not be loaded.");
      return;
    }

    const done = await doneStages(admin, input);
    let content = loaded.content;
    let summary = loaded.summary;
    let strengths = loaded.strengths;
    let score = loaded.score;
    const today = new Date();
    const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

    if (!done.has("picking")) {
      await beat(admin, input);
      const picked = await pickStage(input, loaded, todayUtc);

      if (picked.jobs.length === 0) {
        await fail(admin, input, "No jobs ended within the last 10 years, so there is nothing to tailor.");
        return;
      }

      content = {
        ...emptyContent(),
        jobs: picked.jobs,
        education: picked.education,
        skills: picked.skills,
      };
      await saveContent(admin, input, content, summary, strengths, null, null, []);
      await markStage(admin, input, "picking", "done", picked.detail, {}, input.model);
    }

    if (!(await stillRunning(admin, input))) {
      return;
    }

    if (!done.has("adapting")) {
      await beat(admin, input);
      const adapted = await adaptStage(input, loaded.profile, content);
      content = { ...content, jobs: adapted.jobs };
      await saveContent(admin, input, content, summary, strengths, null, null, []);
      await markStage(admin, input, "adapting", "done", adapted.detail, {}, input.model);
    }

    if (!(await stillRunning(admin, input))) {
      return;
    }

    if (!done.has("summary")) {
      await beat(admin, input);
      const written = await summaryStage(input, loaded, content);
      summary = written.summary;
      strengths = written.strengths;
      content = { ...content, skills: written.skills, missingStrengths: written.missing };
      await saveContent(admin, input, content, summary, strengths, null, null, []);
      await markStage(admin, input, "summary", "done", written.detail, {}, input.model);
    }

    if (!(await stillRunning(admin, input))) {
      return;
    }

    if (!done.has("claims")) {
      await beat(admin, input);
      const checked = claimsStage(loaded, content, summary, todayUtc, chosenStrengthNames(strengths));
      content = checked.content;
      summary = checked.summary;
      await saveContent(admin, input, content, summary, strengths, null, null, checked.remaining);
      await markStage(admin, input, "claims", "done", checked.detail, {}, input.model);
    }

    if (!(await stillRunning(admin, input))) {
      return;
    }

    if (!done.has("reviewing")) {
      const reviewed = await reviewStage(admin, input, loaded, content, summary, strengths);

      if (!reviewed) {
        return;
      }

      content = reviewed.content;
      summary = reviewed.summary;
      score = reviewed.score;
      await saveContent(admin, input, content, summary, strengths, score, null, reviewed.remaining);
      await markStage(admin, input, "reviewing", "done", reviewed.detail, reviewed.scores, input.evaluatorModel);
    }

    if (!(await stillRunning(admin, input))) {
      return;
    }

    if (!done.has("ats")) {
      await beat(admin, input);
      const match = await atsWithShown(input, loaded.profile, content, summary);
      const detail = atsDetail(match);
      content = { ...content, ats: match };
      const remaining = mergeRemaining(content.issues, match, loaded.profile);
      await saveContent(admin, input, content, summary, strengths, score, match.percent, remaining);
      await markStage(admin, input, "ats", "done", detail, {}, input.model);
    }

    await admin
      .from("tailored_resumes")
      .update({ run_state: "done", updated_at: new Date().toISOString() })
      .eq("id", input.resumeId)
      .eq("user_id", input.userId)
      .eq("run_state", "running");
  } catch (error) {
    await fail(admin, input, failureMessage(error, input.secret));
  }
}

async function pickStage(
  input: RunInput,
  loaded: Bundle,
  today: Date,
): Promise<{ jobs: TailoredJob[]; education: TailoredEducation[]; skills: TailoredContent["skills"]; detail: string }> {
  const role = roleBrief(loaded.profile);
  const lines = loaded.bullets
    .filter((bullet) => bullet.jobId)
    .map((bullet) => `${bullet.id}: ${bullet.text}`)
    .join("\n")
    .slice(0, 24_000);
  const relevance = new Map<string, { relevance: number; reason: string }>();

  try {
    const scored = await scoreRelevance(input.writer, lines, role);

    for (const score of scored.scores) {
      relevance.set(score.bulletId, {
        relevance: Math.max(0, Math.min(100, Math.round(score.relevance))),
        reason: score.reason.trim(),
      });
    }
  } catch {
    // The score still has a code relevance, so a model miss does not invent bullets.
  }

  for (const bullet of loaded.bullets) {
    if (!bullet.jobId || relevance.has(bullet.id)) {
      continue;
    }

    relevance.set(bullet.id, {
      relevance: codeRelevance(bullet, loaded.profile.skills, loaded.profile.themes, loaded.profile.likelyProblems),
      reason: "",
    });
  }

  const picked = pickAndOrder({
    jobs: loaded.jobs,
    bullets: loaded.bullets
      .filter((bullet) => Boolean(bullet.jobId))
      .map((bullet) => ({
        id: bullet.id,
        jobId: bullet.jobId,
        text: bullet.text,
        isHonor: bullet.isHonor,
        status: bullet.status,
        accomplishmentTypes: bullet.accomplishmentTypes,
        estimated: bullet.estimated,
      })),
    relevance,
    today,
  });
  const jobs: TailoredJob[] = picked.map((job) => ({
    id: job.id,
    company: job.company,
    title: job.title,
    startDate: job.startDate,
    endDate: job.endDate,
    isCurrent: job.isCurrent,
    section: job.section,
    bullets: job.bullets.map((bullet) => ({
      id: bullet.id,
      sourceText: bullet.text,
      text: bullet.text,
      reason: bullet.reason,
      score: bullet.score,
      pinned: false,
      isHonor: bullet.isHonor,
      accomplishmentTypes: bullet.accomplishmentTypes,
      change: "kept" as const,
    })),
  }));
  const chosenText = jobs.flatMap((job) => job.bullets.map((bullet) => bullet.text)).join("\n");
  const education = educationFor(loaded, chosenText);
  const skills = skillGroups([], loaded.skillNames, loaded.profile.skills, chosenText);
  const count = jobs.reduce((sum, job) => sum + job.bullets.length, 0);

  return {
    jobs,
    education,
    skills,
    detail: `${count} ${count === 1 ? "bullet" : "bullets"} from ${jobs.length} ${jobs.length === 1 ? "job" : "jobs"}, most relevant first.`,
  };
}

async function adaptStage(input: RunInput, profile: StoredJobProfile, content: TailoredContent) {
  const role = roleBrief(profile);
  const names = profile.skills.flatMap(skillNames);
  const lines = content.jobs
    .map((job) => `${job.title} at ${job.company}\n${job.bullets.map((bullet) => `${bullet.id}: ${bullet.sourceText}`).join("\n")}`)
    .join("\n\n")
    .slice(0, 24_000);
  const changes = new Map<string, { text: string; change: TailoredBullet["change"] }>();

  try {
    const adapted = await adaptChosenBullets(input.writer, lines, names.join(", "), role);

    for (const bullet of adapted.bullets) {
      changes.set(bullet.bulletId, { text: bullet.text, change: bullet.change });
    }
  } catch {
    return {
      jobs: content.jobs,
      detail: "Bullets stayed as written because adapting did not finish. Nothing new was added.",
    };
  }

  const jobs = content.jobs.map((job) => {
    const sources = job.bullets.map((bullet) => bullet.sourceText);
    return {
      ...job,
      bullets: job.bullets.map((bullet) => {
        const next = changes.get(bullet.id);

        if (!next) {
          return bullet;
        }

        const guarded = guardAdapted(bullet.sourceText, next.text, sources, profile.sourceText, names);
        const text = looksBroken(guarded.text, bullet.sourceText) ? bullet.sourceText : guarded.text || bullet.sourceText;
        const change = guarded.reverted || text === bullet.sourceText ? "kept" : next.change;
        return { ...bullet, text, change };
      }),
    };
  });
  const changed = jobs.flatMap((job) => job.bullets).filter((bullet) => bullet.change !== "kept");
  const counts = ["reordered", "combined", "trimmed", "term"]
    .map((kind) => {
      const count = changed.filter((bullet) => bullet.change === kind).length;
      return count > 0 ? `${count} ${kind === "term" ? "skill term" : kind}` : "";
    })
    .filter(Boolean);

  return {
    jobs: dedupeJobs(jobs),
    detail: changed.length === 0 ? "No bullets needed a change. Nothing new was added." : `${changed.length} changed: ${counts.join(", ")}. Nothing new was added.`,
  };
}

function chosenStrengthNames(strengths: { chosen?: boolean; name?: string }[]) {
  return strengths.filter((item) => item.chosen && item.name?.trim()).map((item) => item.name?.trim() ?? "");
}

function summaryCheck(loaded: Bundle, strengthNames: string[] = []) {
  const companies = [
    ...new Set(
      [loaded.profile.company, ...loaded.jobs.map((job) => job.company)]
        .map((company) => company.trim())
        .filter((company) => company.length > 2),
    ),
  ];
  const identity = loaded.profile.title.trim();
  const themes = [...loaded.profile.themes]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((theme) => theme.work)
    .filter(Boolean);

  return {
    companies,
    identity,
    hints: contentWords(identity),
    themes,
    extra: {
      themes,
      skills: loaded.profile.skills.flatMap(skillNames),
      posting: loaded.profile.sourceText,
      sources: loaded.bullets.map((bullet) => bullet.text),
      targetTitle: identity,
      strengthNames,
    },
  };
}

async function summaryStage(input: RunInput, loaded: Bundle, content: TailoredContent) {
  const bullets = content.jobs.flatMap((job) =>
    job.bullets.map((bullet) => ({ id: bullet.id, text: bullet.sourceText, company: job.company, reason: bullet.reason, score: bullet.score })),
  );
  const promptBullets = bullets.map((bullet) => `${bullet.id} (${bullet.company}): ${bullet.text}`).join("\n").slice(0, 24_000);
  let proposed: TailoredStrength[] = [];
  let missing: string[] = [];
  let skills = content.skills;

  try {
    const answer = await proposeStrengths(input.writer, promptBullets, loaded.skillNames.join(", "), roleBrief(loaded.profile));
    const kept = keepStrengths(answer.strengths, bullets.map((bullet) => ({ id: bullet.id, text: bullet.text })));
    const chosen = new Set(chooseThree(kept).map((item) => item.name));
    proposed = kept.map((item, index) => ({ ...item, id: `strength-${index}`, chosen: chosen.has(item.name) }));
    missing = answer.missing.map((item) => item.trim()).filter(Boolean).slice(0, 6);
    skills = skillGroups(answer.skillGroups, loaded.skillNames, loaded.profile.skills, promptBullets);
  } catch {
    proposed = [];
  }

  if (proposed.filter((item) => item.chosen).length < 3) {
    proposed = fillStrengths(proposed, bullets);
  }

  const selected = proposed.filter((item) => item.chosen).slice(0, 3);
  const strengthText = selected
    .map((item) => `${item.name} (${item.kind}): ${item.fit}\n${item.evidence.map((piece) => piece.quote).join("\n")}`)
    .join("\n\n");
  const problem = loaded.profile.likelyProblems[0]?.problem || "Not stated";
  const check = summaryCheck(loaded, selected.map((item) => item.name));
  const skillList = check.extra.skills?.join(", ") ?? "";
  let summary = await draftSummary(input.writer, strengthText, skillList, problem, check.identity, check.themes.join("; "), "None.");
  let problems = summaryProblems(summary, check.companies, check.hints, check.extra);

  if (problems.length > 0) {
    summary = await draftSummary(input.writer, strengthText, skillList, problem, check.identity, check.themes.join("; "), problems.join(" "));
    problems = summaryProblems(summary, check.companies, check.hints, check.extra);
  }

  if (!summary.trim() || problems.length > 0) {
    throw new Error(`The summary did not stay within the rules: ${problems[0] ?? "Write exactly 3 sentences."} Try again.`);
  }

  const names = selected.map((item) => item.name);
  const detail = `Built on ${names.length} ${names.length === 1 ? "strength" : "strengths"}: ${listWords(names)}.`;

  return { summary, strengths: proposed, skills, missing, detail };
}

function claimsStage(loaded: Bundle, content: TailoredContent, summary: string, today: Date, strengthNames: string[] = []) {
  const masterTexts = loaded.bullets.map((bullet) => bullet.text);
  const names = loaded.profile.skills.flatMap(skillNames);
  const removed: string[] = [];
  const jobs = content.jobs.map((job) => ({
    ...job,
    bullets: job.bullets.map((bullet) => {
      const guarded = guardAdapted(bullet.sourceText, bullet.text, job.bullets.map((item) => item.sourceText), loaded.profile.sourceText, names);

      if (guarded.reverted === "verb") {
        removed.push(`"${openingWord(bullet.text)}" where your bullet says "${openingWord(bullet.sourceText)}"`);
      }

      removed.push(...guarded.removed);
      return { ...bullet, text: guarded.text || bullet.sourceText, change: guarded.reverted ? "kept" : bullet.change };
    }),
  }));
  const stripped = stripUngivenNumbers(summary, masterTexts);
  removed.push(...stripped.removed);
  const check = summaryCheck(loaded, strengthNames);
  const summaryIssues = summaryProblems(stripped.text, check.companies, check.hints, check.extra);

  if (summaryIssues.length > 0) {
    throw new Error(`The summary did not stay within the rules: ${summaryIssues[0]} Try again.`);
  }

  const nextSummary = stripped.text;
  const phrase = newPostingPhrase(masterTexts.join("\n"), nextSummary, loaded.profile.sourceText, names);

  if (phrase) {
    removed.push(`"${phrase}" was copied from the posting`);
  }

  const checked = applyWhole({ ...content, jobs }, nextSummary, loaded, today);
  const detail = removed.length === 0
    ? "Every number and verb matches the master resume."
    : `${removed.length} unsupported ${removed.length === 1 ? "item" : "items"} removed (${removed.slice(0, 3).join("; ")}).`;

  return {
    content: checked.content,
    summary: checked.summary,
    detail,
    remaining: checked.content.issues.filter((issue) => issue.action === "warning").map((issue) => ({ message: issue.message, fix: issue.check })),
  };
}

async function reviewStage(
  admin: ReturnType<typeof createAdminClient>,
  input: RunInput,
  loaded: Bundle,
  content: TailoredContent,
  summary: string,
  strengths: TailoredStrength[],
) {
  const existing = await admin
    .from("tailoring_runs")
    .select("area_scores")
    .eq("tailored_resume_id", input.resumeId)
    .eq("user_id", input.userId)
    .eq("stage", "reviewing")
    .maybeSingle();
  const prior = readScores(existing.data?.area_scores);
  const finished = (prior.rounds ?? []).filter((round) => round.score !== null);
  let round = finished.length + 1;
  let previousTotal = finished.length > 0 ? finished[finished.length - 1]?.score ?? null : null;
  let current = content;
  let currentSummary = summary;
  const rounds = [...finished];
  let lastNote = "Reviewing now.";
  let lastScore = previousTotal ?? 0;

  while (round <= 3) {
    if (!(await stillRunning(admin, input))) {
      return null;
    }

    await beat(admin, input);
    await markStage(
      admin,
      input,
      "reviewing",
      "running",
      "A separate review scores the resume, then it is revised. Stops early once everything passes.",
      { rounds: [...rounds, { round, score: null, note: "reviewing now." }] },
      input.evaluatorModel,
    );
    const evaluation = await evaluateTailored(
      input.evaluator,
      masterDocument(loaded),
      roleBrief(loaded.profile),
      tailoredDocument(currentSummary, current),
    );
    const areas = [
      evaluation.areas.fit.score,
      evaluation.areas.strength.score,
      evaluation.areas.differentiation.score,
      evaluation.areas.clarity.score,
      evaluation.areas.skim.score,
    ];
    const total = scoreOutOf100(areas);
    const fixes = [
      ...Object.values(evaluation.areas).filter((area) => area.score < 4 && area.fix.trim()).map((area) => area.fix.trim()),
      ...evaluation.generic.map((item) => `${item.test} swap: "${item.quote}" ${item.fix}`.trim()),
      ...evaluation.questions.map((question) => `Question: ${question}`),
    ];
    lastNote = fixes[0] || "Every area passed.";
    lastScore = total;
    rounds.push({ round, score: total, note: lastNote });
    const cleaned = removeQuotes(current, currentSummary, evaluation.remove.map((item) => item.quote), masterDocument(loaded));
    current = cleaned.content;
    currentSummary = cleaned.summary;
    const decision = reviewDecision({ round, areas, previousTotal, total });
    previousTotal = total;
    await markStage(
      admin,
      input,
      "reviewing",
      "running",
      "A separate review scores the resume, then it is revised. Stops early once everything passes.",
      {
        rounds,
        areas: {
          fit: evaluation.areas.fit.score,
          strength: evaluation.areas.strength.score,
          differentiation: evaluation.areas.differentiation.score,
          clarity: evaluation.areas.clarity.score,
          skim: evaluation.areas.skim.score,
        },
      },
      input.evaluatorModel,
    );

    if (decision === "stop") {
      break;
    }

    await beat(admin, input);
    const revision = await reviseTailored(input.writer, masterDocument(loaded), tailoredDocument(currentSummary, current), fixes.join("\n"));
    const names = loaded.profile.skills.flatMap(skillNames);
    const masterTexts = loaded.bullets.map((bullet) => bullet.text);
    const check = summaryCheck(loaded, chosenStrengthNames(strengths));
    const revised = stripUngivenNumbers(revision.summary, masterTexts).text;
    currentSummary = keepValidSummary(currentSummary, revised, check.companies, check.hints, check.extra);
    const byId = new Map(revision.bullets.map((bullet) => [bullet.bulletId, bullet.text]));
    current = {
      ...current,
      jobs: current.jobs.map((job) => ({
        ...job,
        bullets: job.bullets.map((bullet) => {
          const next = byId.get(bullet.id);

          if (!next) {
            return bullet;
          }

          const guarded = guardAdapted(bullet.sourceText, next, job.bullets.map((item) => item.sourceText), loaded.profile.sourceText, names);
          return { ...bullet, text: guarded.text || bullet.sourceText };
        }),
      })),
    };
    const checked = applyWhole(current, currentSummary, loaded, new Date());
    current = checked.content;
    currentSummary = checked.summary;
    round += 1;
  }

  const match = atsFor(loaded.profile, current, currentSummary);
  const remaining = [
    ...current.issues.filter((issue) => issue.action === "warning").map((issue) => ({ message: issue.message, fix: issue.check })),
    ...rounds.filter((item) => item.note && item.note !== "Every area passed.").map((item) => ({ message: item.note, fix: `Round ${item.round}` })),
    ...match.missing.map((name) => ({ message: `${name} is not in the master resume, so it was not added.`, fix: "ATS match" })),
  ];

  return {
    content: { ...current, ats: match },
    summary: currentSummary,
    score: lastScore,
    detail: `Round ${rounds.length} of 3.`,
    scores: { rounds, areas: prior.areas } satisfies RunScores,
    remaining,
    strengths,
  };
}

function applyWhole(content: TailoredContent, summary: string, loaded: Bundle, today: Date) {
  const flat = content.jobs.flatMap((job) =>
    job.bullets.map((bullet) => ({
      id: bullet.id,
      jobId: job.id,
      text: bullet.text,
      isHonor: bullet.isHonor,
      isCurrent: job.isCurrent,
      pinned: bullet.pinned,
      score: bullet.score,
      accomplishmentTypes: bullet.accomplishmentTypes,
    })),
  );
  const masterText = loaded.bullets.map((bullet) => bullet.text).join("\n").toLowerCase();
  const coveredMust = loaded.profile.skills
    .filter((skill) => skill.requirement === "must")
    .flatMap(skillNames)
    .filter((name) => masterText.includes(name.toLowerCase()));
  const topMust = [...loaded.profile.skills]
    .filter((skill) => skill.requirement === "must")
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5)
    .map((skill) => skill.capability);
  const focus = [loaded.profile.themes[0]?.work, loaded.profile.likelyProblems[0]?.problem, ...(loaded.profile.likelyProblems[0]?.types ?? [])]
    .filter(Boolean)
    .join(" ");
  const checked = checkWholeResume({
    bullets: flat,
    summary,
    skillsText: content.skills.flatMap((group) => group.names).join(", "),
    coveredMustNames: coveredMust,
    topMustNames: topMust,
    skillNames: loaded.skillNames,
    focusWords: focus,
    mostRecentJobId: content.jobs.find((job) => job.section === "experience")?.id ?? null,
    jobs: loaded.jobs,
    today,
  });
  const jobs = content.jobs.map((job) => ({
    ...job,
    bullets: checked.bullets
      .filter((bullet) => bullet.jobId === job.id)
      .map((bullet) => {
        const original = job.bullets.find((item) => item.id === bullet.id);
        return original ? { ...original, text: bullet.text } : original;
      })
      .filter((bullet): bullet is TailoredBullet => Boolean(bullet)),
  }));

  return { content: { ...content, jobs: dedupeJobs(jobs), issues: checked.issues }, summary: checked.summary };
}

async function atsWithShown(input: RunInput, profile: StoredJobProfile, content: TailoredContent, summary: string) {
  const literal = atsFor(profile, content, summary);

  if (literal.missing.length === 0) {
    return literal;
  }

  try {
    const shown = await judgeShown(
      input.writer,
      tailoredDocument(summary, content),
      literal.missing.map((name) => name).join("\n"),
    );
    return creditShown(literal, shown, tailoredDocument(summary, content));
  } catch {
    return literal;
  }
}

function atsFor(profile: StoredJobProfile, content: TailoredContent, summary: string): AtsResult {
  const text = [
    summary,
    ...content.jobs.flatMap((job) => job.bullets.map((bullet) => bullet.text)),
    ...content.skills.flatMap((group) => group.names),
    ...content.education.flatMap((item) => [item.school, item.degree, item.field, item.certifications, ...item.bullets.map((bullet) => bullet.text)]),
  ].join("\n");
  const match = atsMatch(text, profile.skills);
  return {
    percent: match.percent,
    mustFound: match.mustFound,
    mustTotal: match.mustTotal,
    niceFound: match.niceFound,
    missing: match.missing,
  };
}

function atsDetail(match: AtsResult) {
  const missing = match.missing.length > 0 ? ` Missing from the master resume: ${listWords(match.missing)}.` : "";
  return `${match.percent}% of must-haves. ${match.niceFound} nice-to-haves found. Target: 80% of must-haves, without stuffing keywords.${missing}`;
}

function educationFor(loaded: Bundle, chosenText: string): TailoredEducation[] {
  const hay = chosenText.toLowerCase();

  return loaded.education.map((item) => ({
    id: item.id,
    school: item.school,
    degree: item.degree,
    field: item.field,
    certifications: item.certifications,
    bullets: loaded.bullets
      .filter((bullet) => bullet.educationId === item.id)
      .filter((bullet) =>
        loaded.profile.skills.some((skill) => {
          if (skill.requirement !== "must") {
            return false;
          }

          return skillNames(skill).some((name) => {
            const needle = name.toLowerCase();
            return bullet.text.toLowerCase().includes(needle) && !hay.includes(needle);
          });
        }),
      )
      .slice(0, 3)
      .map((bullet) => ({ id: bullet.id, text: bullet.text })),
  }));
}

function skillGroups(
  proposed: { category: string; names: string[] }[],
  masterNames: string[],
  skills: ProfileSkill[],
  text: string,
) {
  const allowed = new Map(masterNames.map((name) => [name.toLowerCase(), name]));
  const used = new Set<string>();
  const groups = proposed
    .map((group) => ({
      category: group.category.trim() || "Skills",
      names: group.names
        .map((name) => allowed.get(name.trim().toLowerCase()))
        .filter((name): name is string => {
          if (!name || used.has(name.toLowerCase())) {
            return false;
          }

          used.add(name.toLowerCase());
          return true;
        }),
    }))
    .filter((group) => group.names.length > 0)
    .slice(0, 5);

  if (groups.length > 0) {
    return trimSkills(groups);
  }

  const ranked = [...masterNames].sort((left, right) => skillRank(right, skills, text) - skillRank(left, skills, text));
  return [{ category: "Skills", names: ranked.slice(0, 25) }];
}

function trimSkills(groups: { category: string; names: string[] }[]) {
  let left = 25;
  return groups
    .map((group) => {
      const names = group.names.slice(0, left);
      left -= names.length;
      return { ...group, names };
    })
    .filter((group) => group.names.length > 0);
}

function skillRank(name: string, skills: ProfileSkill[], text: string) {
  const needle = name.toLowerCase();
  const match = skills.find((skill) => skillNames(skill).some((item) => item.toLowerCase() === needle));
  const requirement = match?.requirement === "must" ? 100 : match?.requirement === "nice" ? 50 : 10;
  return requirement + (text.toLowerCase().includes(needle) ? 20 : 0);
}

function fillStrengths(
  current: TailoredStrength[],
  bullets: { id: string; text: string; company: string; reason: string; score: number }[],
) {
  const chosen = new Set(current.filter((item) => item.chosen).map((item) => item.id));
  const next = [...current];

  for (const bullet of [...bullets].sort((a, b) => b.score - a.score)) {
    if ([...next].filter((item) => item.chosen || chosen.has(item.id)).length >= 3 && next.filter((item) => item.chosen).length >= 3) {
      break;
    }

    if (next.filter((item) => item.chosen).length >= 3) {
      break;
    }

    if (next.some((item) => item.evidence.some((piece) => piece.bulletId === bullet.id))) {
      const existing = next.find((item) => item.evidence.some((piece) => piece.bulletId === bullet.id));

      if (existing && next.filter((item) => item.chosen).length < 3) {
        existing.chosen = true;
      }

      continue;
    }

    next.push({
      id: `strength-bullet-${bullet.id}`,
      name: bullet.text.length > 80 ? `${bullet.text.slice(0, 77).trim()}…` : bullet.text,
      kind: "bullet",
      fit: bullet.reason,
      shownIn: bullet.company,
      evidence: [{ bulletId: bullet.id, quote: bullet.text }],
      skills: [],
      chosen: true,
    });
  }

  let kept = 0;

  for (const item of next) {
    if (item.chosen && kept < 3) {
      kept += 1;
    } else {
      item.chosen = false;
    }
  }

  return next;
}

function removeQuotes(content: TailoredContent, summary: string, quotes: string[], master: string) {
  const masterText = master.toLowerCase();
  const jobs = dedupeJobs(
    content.jobs.map((job) => ({
      ...job,
      bullets: job.bullets.map((bullet) => {
        const source = bullet.sourceText.toLowerCase();
        const unsupported = quotes.some((quote) => {
          const needle = quote.trim().toLowerCase();
          return needle.length >= 12 && !source.includes(needle) && !masterText.includes(needle) && bullet.text.toLowerCase().includes(needle);
        });
        const text = unsupported || looksBroken(bullet.text, bullet.sourceText) ? bullet.sourceText : bullet.text;
        return { ...bullet, text };
      }),
    })),
  );

  return { content: { ...content, jobs }, summary };
}

function looksBroken(text: string, source: string) {
  const trimmed = text.trim();
  const original = source.trim();

  if (/^[,.;:]/.test(trimmed)) {
    return true;
  }

  const same = original.toLowerCase();
  const next = trimmed.toLowerCase();

  if (same.includes(next) && next.length < same.length * 0.75 && !same.startsWith(next.slice(0, 24))) {
    return true;
  }

  return original.length > 80 && trimmed.length < original.length * 0.65 && !/[.!?]$/.test(trimmed);
}

function dedupeJobs(jobs: TailoredJob[]) {
  return jobs.map((job) => {
    const seen = new Set<string>();
    const bullets = job.bullets.filter((bullet) => {
      const key = bullet.text.toLowerCase().replace(/\s+/g, " ").trim();

      if (!key || seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    });

    return {
      ...job,
      bullets: bullets.filter(
        (bullet) =>
          !bullets.some(
            (other) =>
              other.id !== bullet.id &&
              other.text.length > bullet.text.length + 20 &&
              other.text.toLowerCase().includes(bullet.text.toLowerCase().slice(0, 40)),
          ),
      ),
    };
  });
}

async function draftSummary(
  model: RunInput["writer"],
  strengths: string,
  skills: string,
  problem: string,
  identity: string,
  themes: string,
  repair: string,
) {
  try {
    const written = await writeSummary(model, strengths, skills, problem, identity, themes, repair);
    return written.sentences.map(finishSentence).filter(Boolean).join(" ");
  } catch {
    return "";
  }
}

function roleBrief(profile: StoredJobProfile) {
  return [
    `Title: ${profile.title}`,
    `Company: ${profile.company}`,
    `Level: ${profile.seniority?.level ?? "unclear"}`,
    "Skills:",
    ...profile.skills.map((skill) => `${skill.requirement}: ${skill.capability}${skill.examples.length > 0 ? ` (${skill.examples.join(", ")})` : ""}`),
    "Themes:",
    ...profile.themes.map((theme: ProfileTheme) => `${theme.requirement}: ${theme.work}`),
    "Likely problems:",
    ...profile.likelyProblems.map((problem: LikelyProblem) => problem.problem),
  ].join("\n");
}

function masterDocument(loaded: Bundle) {
  return [
    ...loaded.jobs.map((job) => {
      const bullets = loaded.bullets.filter((bullet) => bullet.jobId === job.id).map((bullet) => `- ${bullet.text}`);
      return `${job.title}, ${job.company}${job.startDate ? `, ${job.startDate}` : ""}${job.isCurrent ? ", current" : job.endDate ? `, ended ${job.endDate}` : ""}\n${bullets.join("\n")}`;
    }),
    `Skills: ${loaded.skillNames.join(", ")}`,
    ...loaded.education.map((item) => `Education: ${[item.school, item.degree, item.field].filter(Boolean).join(", ")}`),
  ].join("\n\n");
}

function tailoredDocument(summary: string, content: TailoredContent) {
  return [
    `Summary: ${summary}`,
    ...content.jobs.map((job) => `${job.title}, ${job.company}\n${job.bullets.map((bullet) => `- ${bullet.text}`).join("\n")}`),
    `Skills: ${content.skills.flatMap((group) => group.names).join(", ")}`,
    ...content.education.map((item) => `Education: ${[item.school, item.degree, item.field, item.certifications].filter(Boolean).join(", ")}`),
  ].join("\n\n");
}

function mergeRemaining(issues: ResumeIssue[], match: AtsResult, profile: StoredJobProfile) {
  return [
    ...issues.filter((issue) => issue.action === "warning").map((issue) => ({ message: issue.message, fix: issue.check })),
    ...match.missing.map((name) => ({
      message: `${name} is not in the master resume, so it was not added.`,
      fix: profile.skills.some((skill) => skill.capability === name) ? "ATS match" : "ATS match",
    })),
  ];
}

function emptyContent(): TailoredContent {
  return { jobs: [], education: [], skills: [], issues: [], ats: null, missingStrengths: [] };
}

function finishSentence(sentence: string) {
  const text = sentence.trim();

  if (!text) {
    return "";
  }

  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function listWords(items: string[]) {
  if (items.length <= 1) {
    return items[0] ?? "";
  }

  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function openingWord(text: string) {
  return text.trim().match(/^[A-Za-z]+/)?.[0] ?? text.trim().slice(0, 24);
}

function readScores(value: unknown): RunScores {
  if (!value || typeof value !== "object") {
    return {};
  }

  return value as RunScores;
}

type Bundle = {
  profile: StoredJobProfile;
  jobs: MasterJob[];
  bullets: MasterBullet[];
  education: MasterEducation[];
  skillNames: string[];
  content: TailoredContent;
  summary: string;
  strengths: TailoredStrength[];
  score: number | null;
};

async function loadBundle(admin: ReturnType<typeof createAdminClient>, userId: string, resumeId: string): Promise<Bundle | null> {
  const resume = await admin.from("tailored_resumes").select("*").eq("id", resumeId).eq("user_id", userId).maybeSingle();

  if (!resume.data) {
    return null;
  }

  const masterId = String(resume.data.master_id);
  const profileId = String(resume.data.job_profile_id);
  const [profile, jobs, education, skills] = await Promise.all([
    admin.from("job_profiles").select("*").eq("id", profileId).eq("user_id", userId).maybeSingle(),
    admin.from("jobs").select("id, company, title, start_date, end_date, is_current, kind, has_external_client").eq("master_id", masterId).eq("user_id", userId),
    admin.from("education").select("id, school, degree, field, certifications, position").eq("master_id", masterId).eq("user_id", userId).order("position"),
    admin.from("skills").select("name").eq("master_id", masterId).eq("user_id", userId),
  ]);

  if (!profile.data) {
    return null;
  }

  const jobRows = jobs.data ?? [];
  const jobIds = jobRows.map((job) => job.id);
  const educationIds = (education.data ?? []).map((item) => item.id);
  const [jobBullets, educationBullets] = await Promise.all([
    jobIds.length === 0 ? Promise.resolve({ data: [] }) : admin.from("bullets").select("id, job_id, text, is_honor, status, accomplishment_types, decisions").in("job_id", jobIds).eq("user_id", userId),
    educationIds.length === 0 ? Promise.resolve({ data: [] }) : admin.from("bullets").select("id, education_id, text, is_honor, status, accomplishment_types, decisions").in("education_id", educationIds).eq("user_id", userId),
  ]);
  const bullets = [...(jobBullets.data ?? []), ...(educationBullets.data ?? [])].map(toBullet);

  return {
    profile: toProfile(profile.data),
    jobs: jobRows.map((job) => ({
      id: job.id,
      company: job.company ?? "",
      title: job.title ?? "",
      startDate: job.start_date,
      endDate: job.end_date,
      isCurrent: Boolean(job.is_current),
      kind: job.kind === "volunteer" || job.kind === "project" || job.kind === "research" ? job.kind : "job",
      hasExternalClient: Boolean(job.has_external_client),
    })),
    bullets,
    education: (education.data ?? []).map((item) => ({
      id: item.id,
      school: item.school ?? "",
      degree: item.degree ?? "",
      field: item.field ?? "",
      certifications: item.certifications ?? "",
      position: item.position ?? 0,
    })),
    skillNames: (skills.data ?? []).map((skill) => skill.name).filter(Boolean),
    content: readContent(resume.data.content),
    summary: resume.data.summary ?? "",
    strengths: readStrengths(resume.data.strengths),
    score: typeof resume.data.score === "number" ? resume.data.score : null,
  };
}

function toBullet(row: {
  id: string;
  job_id?: string | null;
  education_id?: string | null;
  text: string | null;
  is_honor: boolean | null;
  status: string | null;
  accomplishment_types: unknown;
  decisions: unknown;
}): MasterBullet {
  const decisions = row.decisions && typeof row.decisions === "object" ? (row.decisions as { numbers?: { choice?: string }[] }) : {};
  return {
    id: row.id,
    jobId: row.job_id ?? "",
    educationId: row.education_id ?? null,
    text: row.text ?? "",
    isHonor: Boolean(row.is_honor),
    status: row.status === "ready" || row.status === "kept as is" ? row.status : "review",
    accomplishmentTypes: Array.isArray(row.accomplishment_types) ? row.accomplishment_types.map(String) : [],
    estimated: (decisions.numbers ?? []).some((item) => item.choice === "estimate"),
  };
}

function toProfile(row: Record<string, unknown>): StoredJobProfile {
  return {
    id: String(row.id),
    masterId: String(row.master_id),
    purpose: row.purpose === "target" ? "target" : "application",
    sourceUrl: typeof row.source_url === "string" ? row.source_url : null,
    sourceText: typeof row.source_text === "string" ? row.source_text : "",
    readStatus: row.read_status === "partial" || row.read_status === "unreadable" || row.read_status === "wrong_page" ? row.read_status : "full",
    company: typeof row.company === "string" ? row.company : "",
    title: typeof row.title === "string" ? row.title : "",
    reqNumber: typeof row.req_number === "string" ? row.req_number : "",
    name: typeof row.name === "string" ? row.name : "",
    skills: Array.isArray(row.skills) ? (row.skills as ProfileSkill[]) : [],
    themes: Array.isArray(row.themes) ? (row.themes as ProfileTheme[]) : [],
    seniority: row.seniority && typeof row.seniority === "object" ? (row.seniority as StoredJobProfile["seniority"]) : null,
    likelyProblems: Array.isArray(row.likely_problems) ? (row.likely_problems as LikelyProblem[]) : [],
    research: { status: "skipped", facts: [], companies: [], note: null },
  };
}

export function repairContent(content: TailoredContent) {
  const jobs = dedupeJobs(
    content.jobs.map((job) => ({
      ...job,
      bullets: job.bullets.map((bullet) =>
        looksBroken(bullet.text, bullet.sourceText) ? { ...bullet, text: bullet.sourceText, change: "kept" as const } : bullet,
      ),
    })),
  );
  const before = content.jobs.flatMap((job) => job.bullets.map((bullet) => bullet.text)).join("\n");
  const after = jobs.flatMap((job) => job.bullets.map((bullet) => bullet.text)).join("\n");

  return { content: { ...content, jobs }, changed: before !== after };
}

export function readContent(value: unknown): TailoredContent {
  if (!value || typeof value !== "object") {
    return emptyContent();
  }

  const record = value as Partial<TailoredContent>;
  return {
    jobs: Array.isArray(record.jobs) ? record.jobs : [],
    education: Array.isArray(record.education) ? record.education : [],
    skills: Array.isArray(record.skills) ? record.skills : [],
    issues: Array.isArray(record.issues) ? record.issues : [],
    ats: record.ats ?? null,
    missingStrengths: Array.isArray(record.missingStrengths) ? record.missingStrengths : [],
  };
}

export function readStrengths(value: unknown): TailoredStrength[] {
  return Array.isArray(value) ? (value as TailoredStrength[]) : [];
}

async function doneStages(admin: ReturnType<typeof createAdminClient>, input: RunInput) {
  const runs = await admin.from("tailoring_runs").select("stage, state").eq("tailored_resume_id", input.resumeId).eq("user_id", input.userId);
  return new Set((runs.data ?? []).filter((run) => run.state === "done").map((run) => String(run.stage)));
}

async function stillRunning(admin: ReturnType<typeof createAdminClient>, input: RunInput) {
  const row = await admin.from("tailored_resumes").select("run_state").eq("id", input.resumeId).eq("user_id", input.userId).maybeSingle();
  return row.data?.run_state === "running";
}

async function beat(admin: ReturnType<typeof createAdminClient>, input: RunInput) {
  await admin.from("tailored_resumes").update({ updated_at: new Date().toISOString() }).eq("id", input.resumeId).eq("user_id", input.userId).eq("run_state", "running");
}

async function saveContent(
  admin: ReturnType<typeof createAdminClient>,
  input: RunInput,
  content: TailoredContent,
  summary: string,
  strengths: TailoredStrength[],
  score: number | null,
  ats: number | null,
  remaining: RemainingItem[],
) {
  await admin
    .from("tailored_resumes")
    .update({
      content,
      summary,
      strengths,
      score,
      ats_pct: ats,
      remaining,
      provider: input.provider,
      model: input.model,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.resumeId)
    .eq("user_id", input.userId);
}

async function markStage(
  admin: ReturnType<typeof createAdminClient>,
  input: RunInput,
  stage: TailorStage,
  state: "running" | "done" | "error",
  detail: string,
  areaScores: RunScores,
  model: string,
) {
  await admin.from("tailoring_runs").upsert(
    {
      user_id: input.userId,
      tailored_resume_id: input.resumeId,
      stage,
      round: stage === "reviewing" ? (areaScores.rounds?.length ?? 0) : 0,
      area_scores: areaScores,
      state,
      detail,
      provider: stage === "reviewing" ? input.provider : input.provider,
      model,
    },
    { onConflict: "tailored_resume_id,stage" },
  );
}

async function fail(admin: ReturnType<typeof createAdminClient>, input: RunInput, message: string) {
  await admin
    .from("tailored_resumes")
    .update({ run_state: "error", updated_at: new Date().toISOString() })
    .eq("id", input.resumeId)
    .eq("user_id", input.userId)
    .eq("run_state", "running");
  await admin.from("tailoring_runs").upsert(
    {
      user_id: input.userId,
      tailored_resume_id: input.resumeId,
      stage: "error",
      round: 0,
      area_scores: {},
      state: "error",
      detail: message,
      provider: input.provider,
      model: input.model,
    },
    { onConflict: "tailored_resume_id,stage" },
  );
}

function failureMessage(error: unknown, secret: string) {
  if (
    error instanceof Error &&
    (error.message === "Add your own model in AI settings." ||
      error.message.startsWith("The summary did not stay within the rules"))
  ) {
    return error.message;
  }

  const failure: ProviderFailure = APICallError.isInstance(error)
    ? { name: error.name, statusCode: error.statusCode, message: error.message }
    : error instanceof Error
      ? { name: error.name, message: error.message }
      : {};
  return describeProviderFailure(failure, secret);
}
