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
import { fillApplicationTitle, type StoredJobProfile } from "@/lib/job-data";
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
  careerPatterns,
  chooseThree,
  codeRelevance,
  creditShown,
  guardAdapted,
  keepStrengths,
  newPostingPhrase,
  pickAndOrder,
  rankRoleSkills,
  reviewDecision,
  scoreOutOf100,
  skillNames,
  summaryProblems,
  patternLabel,
  normalizeSummary,
  fallbackSummary,
  isVaguePatternName,
  ensureResultSentence,
  limitSummaryResults,
  keepValidSummary,
  type SourceBullet,
  type SourceJob,
} from "@/rules/tailor";
import { applyAtsWording, isSoftSkill, reachableMustHaves } from "@/rules/ats-terms";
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

type MasterBullet = SourceBullet & { educationId: string | null; position: number };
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
    if (!bullet.jobId) {
      continue;
    }

    const code = codeRelevance(bullet, loaded.profile.skills, loaded.profile.themes, loaded.profile.likelyProblems);
    const model = relevance.get(bullet.id);

    relevance.set(bullet.id, {
      relevance: Math.max(code, model?.relevance ?? 0),
      reason: model?.reason || "",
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
  const positions = new Map(loaded.bullets.map((bullet) => [bullet.id, bullet.position]));
  const jobs: TailoredJob[] = picked.map((job) => {
    const masterOrder = [...job.bullets].sort(
      (left, right) => (positions.get(left.id) ?? 0) - (positions.get(right.id) ?? 0) || left.id.localeCompare(right.id),
    );

    return {
      id: job.id,
      company: job.company,
      title: job.title,
      startDate: job.startDate,
      endDate: job.endDate,
      isCurrent: job.isCurrent,
      section: job.section,
      context: job.companyContext?.trim() ?? "",
      bullets: job.bullets.map((bullet, index) => ({
        id: bullet.id,
        sourceText: bullet.text,
        text: bullet.text,
        reason: bullet.reason,
        score: bullet.score,
        pinned: false,
        isHonor: bullet.isHonor,
        accomplishmentTypes: bullet.accomplishmentTypes,
        change: masterOrder[index]?.id === bullet.id ? ("kept" as const) : ("reordered" as const),
      })),
    };
  });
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
  const changes = new Map<string, { text: string; change: TailoredBullet["change"] }>();
  const allowed = new Set<TailoredBullet["change"]>(["kept", "reordered", "trimmed", "combined", "term", "synonym"]);
  const chunks: string[] = [];
  let chunk: string[] = [];

  for (const job of content.jobs) {
    for (const bullet of job.bullets) {
      chunk.push(`${bullet.id}: ${bullet.sourceText}`);

      if (chunk.length === 8) {
        chunks.push(chunk.join("\n"));
        chunk = [];
      }
    }
  }

  if (chunk.length > 0) {
    chunks.push(chunk.join("\n"));
  }

  let adaptedAny = false;

  for (const piece of chunks) {
    try {
      const adapted = await adaptChosenBullets(input.writer, piece, names.join(", "), role);
      adaptedAny = true;

      for (const bullet of adapted.bullets) {
        const change = allowed.has(bullet.change as TailoredBullet["change"]) ? (bullet.change as TailoredBullet["change"]) : "kept";
        changes.set(bullet.bulletId, { text: bullet.text, change });
      }
    } catch {
      // A chunk that does not finish leaves those bullets as written. Other chunks still apply.
    }
  }

  if (!adaptedAny && !content.jobs.some((job) => job.bullets.some((bullet) => bullet.change === "reordered"))) {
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
        const change = text === bullet.sourceText ? (bullet.change === "reordered" ? "reordered" : "kept") : next.change;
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
  let kept: ReturnType<typeof keepStrengths> = [];
  let missing: string[] = [];
  let skills = content.skills;

  try {
    const answer = await proposeStrengths(input.writer, promptBullets, loaded.skillNames.join(", "), roleBrief(loaded.profile));
    kept = keepStrengths(answer.strengths, bullets.map((bullet) => ({ id: bullet.id, text: bullet.text })));
    missing = answer.missing.map((item) => item.trim()).filter(Boolean).slice(0, 6);
    skills = skillGroups(answer.skillGroups, loaded.skillNames, loaded.profile.skills, promptBullets);
  } catch {
    kept = [];
  }

  const covered = new Set(kept.flatMap((item) => item.evidence.map((piece) => piece.bulletId)));
  const derived = chooseThree(kept).length >= 3
    ? []
    : careerPatterns(bullets).filter((item) => item.evidence.some((piece) => !covered.has(piece.bulletId)));
  const combined = [...kept, ...derived];
  const chosen = new Set(chooseThree(combined).map((item) => item.name));
  let proposed: TailoredStrength[] = combined.map((item, index) => ({ ...item, id: `strength-${index}`, chosen: chosen.has(item.name) }));

  const selected = proposed
    .filter((item) => item.chosen)
    .slice(0, 3)
    .map((item) => ({ ...item, name: patternLabel(item.name) }));

  if (selected.length === 0) {
    throw new Error("No strength showed up in more than one bullet. A single accomplishment is not a strength. Try again.");
  }
  const labeled = new Map(selected.map((item) => [item.id, item.name]));
  proposed = proposed.map((item) => (labeled.has(item.id) ? { ...item, name: labeled.get(item.id) ?? item.name } : item));
  const strengthText = selected
    .map((item) => {
      const heading = isVaguePatternName(item.name) ? "Pattern in the quotes" : item.name;
      return `${heading} (${item.kind}): ${item.fit}\n${item.evidence.map((piece) => piece.quote).join("\n")}`;
    })
    .join("\n\n");
  const problem = loaded.profile.likelyProblems[0]?.problem || "Not stated";
  const check = summaryCheck(loaded, selected.map((item) => item.name).filter((name) => !isVaguePatternName(name)));
  const skillList = check.extra.skills?.join(", ") ?? "";
  let summary = ensureResultSentence(
    await draftSummary(input.writer, strengthText, skillList, problem, check.identity, check.themes.join("; "), "None."),
    check.extra.sources ?? [],
    check.companies,
  );
  let problems = summaryProblems(summary, check.companies, check.hints, check.extra);

  if (problems.length > 0) {
    summary = ensureResultSentence(
      await draftSummary(input.writer, strengthText, skillList, problem, check.identity, check.themes.join("; "), problems.join(" ")),
      check.extra.sources ?? [],
      check.companies,
    );
    problems = summaryProblems(summary, check.companies, check.hints, check.extra);
  }

  if (!summary.trim() || problems.length > 0) {
    const fallback = fallbackSummary(
      check.identity,
      selected.map((item) => item.name),
      check.extra.sources ?? [],
      check.companies,
      check.extra,
    );

    if (fallback) {
      summary = fallback;
      problems = [];
    }
  }

  if (!summary.trim() || problems.length > 0) {
    const reason = !summary.trim() ? "The summary could not be written." : problems[0];
    throw new Error(`The summary did not stay within the rules: ${reason} Try again.`);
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
  const limited = ensureResultSentence(limitSummaryResults(stripped.text), masterTexts, check.companies);
  const summaryIssues = summaryProblems(limited, check.companies, check.hints, check.extra);

  if (summaryIssues.length > 0) {
    throw new Error(`The summary did not stay within the rules: ${summaryIssues[0]} Try again.`);
  }

  const nextSummary = limited;
  const phrase = newPostingPhrase(masterTexts.join("\n"), nextSummary, loaded.profile.sourceText, names);

  if (phrase) {
    removed.push(`"${phrase}" was copied from the posting`);
  }

  const worded = applyTailoredTerms({ ...content, jobs }, nextSummary, loaded);
  const checked = applyWhole(worded.content, worded.summary, loaded, today);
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
  let latestAreas = prior.areas;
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
    latestAreas = {
      fit: { score: evaluation.areas.fit.score, fix: evaluation.areas.fit.fix },
      strength: { score: evaluation.areas.strength.score, fix: evaluation.areas.strength.fix },
      differentiation: { score: evaluation.areas.differentiation.score, fix: evaluation.areas.differentiation.fix },
      clarity: { score: evaluation.areas.clarity.score, fix: evaluation.areas.clarity.fix },
      skim: { score: evaluation.areas.skim.score, fix: evaluation.areas.skim.fix },
    };
    rounds.push({ round, score: total, note: lastNote });
    const cleaned = removeQuotes(current, currentSummary, evaluation.remove.map((item) => item.quote), masterDocument(loaded));
    current = cleaned.content;
    currentSummary = cleaned.summary;
    const worded = applyTailoredTerms(current, currentSummary, loaded);
    current = worded.content;
    currentSummary = worded.summary;
    const matchNow = atsFor(loaded.profile, current, currentSummary);
    const reachable = reachableMustHaves(loaded.profile.skills, masterCorpus(loaded), tailoredPlain(currentSummary, current));
    fixes.push(
      ...reachable.map((skill) => `Use the posting's skill name "${skill.capability}" where the master resume already shows it. Do not add a skill the master resume does not show.`),
    );
    const decision = reviewDecision({
      round,
      areas,
      previousTotal,
      total,
      atsPercent: matchNow.percent,
      reachable: reachable.length > 0,
    });
    previousTotal = total;
    await markStage(
      admin,
      input,
      "reviewing",
      "running",
      "A separate review scores the resume, then it is revised. Stops early once everything passes.",
      {
        rounds,
        areas: latestAreas,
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
    const revisedTerms = applyTailoredTerms(current, currentSummary, loaded);
    const checked = applyWhole(revisedTerms.content, revisedTerms.summary, loaded, new Date());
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
    scores: { rounds, areas: latestAreas } satisfies RunScores,
    remaining,
    strengths,
  };
}

export async function rescoreTailored(input: {
  userId: string;
  resumeId: string;
  evaluator: LanguageModel;
  provider: string;
  model: string;
}) {
  const admin = createAdminClient();
  const loaded = await loadBundle(admin, input.userId, input.resumeId);

  if (!loaded) {
    throw new Error("This tailored resume could not be found.");
  }

  const evaluation = await evaluateTailored(
    input.evaluator,
    masterDocument(loaded),
    roleBrief(loaded.profile),
    tailoredDocument(loaded.summary, loaded.content),
  );
  const areas = {
    fit: { score: evaluation.areas.fit.score, fix: evaluation.areas.fit.fix },
    strength: { score: evaluation.areas.strength.score, fix: evaluation.areas.strength.fix },
    differentiation: { score: evaluation.areas.differentiation.score, fix: evaluation.areas.differentiation.fix },
    clarity: { score: evaluation.areas.clarity.score, fix: evaluation.areas.clarity.fix },
    skim: { score: evaluation.areas.skim.score, fix: evaluation.areas.skim.fix },
  };
  const total = scoreOutOf100([
    areas.fit.score,
    areas.strength.score,
    areas.differentiation.score,
    areas.clarity.score,
    areas.skim.score,
  ]);
  const existing = await admin
    .from("tailoring_runs")
    .select("area_scores")
    .eq("tailored_resume_id", input.resumeId)
    .eq("user_id", input.userId)
    .eq("stage", "reviewing")
    .maybeSingle();
  const prior = readScores(existing.data?.area_scores);
  const note = Object.values(areas).find((area) => area.score < 4 && area.fix.trim())?.fix.trim() || "Every area passed.";
  const rounds = [...(prior.rounds ?? []), { round: (prior.rounds?.length ?? 0) + 1, score: total, note }];
  const saved = await admin
    .from("tailored_resumes")
    .update({ score: total, updated_at: new Date().toISOString() })
    .eq("id", input.resumeId)
    .eq("user_id", input.userId);

  if (saved.error) {
    throw new Error("The score could not be saved. Try again.");
  }

  await admin.from("tailoring_runs").upsert(
    {
      user_id: input.userId,
      tailored_resume_id: input.resumeId,
      stage: "reviewing",
      round: rounds.length,
      area_scores: { rounds, areas },
      state: "done",
      detail: `Rechecked. ${total} / 100.`,
      provider: input.provider,
      model: input.model,
    },
    { onConflict: "tailored_resume_id,stage" },
  );

  return total;
}

const scoreAreaIds = ["fit", "strength", "differentiation", "clarity", "skim"] as const;

function storedArea(value: unknown) {
  if (typeof value === "number" && value >= 1 && value <= 5) {
    return { score: value, fix: "" };
  }

  if (!value || typeof value !== "object" || !("score" in value)) {
    return null;
  }

  const score = value.score;
  const fix = "fix" in value && typeof value.fix === "string" ? value.fix.trim() : "";

  if (typeof score !== "number" || score < 1 || score > 5) {
    return null;
  }

  return { score, fix };
}

function acceptedSummary(previous: string, raw: string, sources: string[], check: ReturnType<typeof summaryCheck>) {
  const next = limitSummaryResults(stripUngivenNumbers(normalizeSummary([raw]), sources).text);
  return keepValidSummary(previous, next, check.companies, check.hints, check.extra);
}

export async function applyApprovedFixes(input: {
  userId: string;
  resumeId: string;
  writer: LanguageModel;
  area: string;
  detail: string;
}) {
  const admin = createAdminClient();
  const loaded = await loadBundle(admin, input.userId, input.resumeId);

  if (!loaded) {
    throw new Error("This tailored resume could not be found.");
  }

  const existing = await admin
    .from("tailoring_runs")
    .select("area_scores, provider, model")
    .eq("tailored_resume_id", input.resumeId)
    .eq("user_id", input.userId)
    .eq("stage", "reviewing")
    .maybeSingle();
  const prior = readScores(existing.data?.area_scores);
  const stored = prior.areas ?? {};
  const chosen = input.area === "all" || input.area === "notes" ? [...scoreAreaIds] : scoreAreaIds.filter((id) => id === input.area);
  let fixes = chosen.flatMap((id) => {
    const area = storedArea(stored[id]);
    return area && area.score < 4 && area.fix ? [`${id}: ${area.fix}`] : [];
  });

  if (fixes.length === 0 && input.area === "notes") {
    fixes = (prior.rounds ?? []).flatMap((round) => (round.score !== null && round.note.trim() ? [round.note.trim()] : []));
  }

  if (fixes.length === 0) {
    throw new Error("There is no note to use.");
  }

  const tailored = [
    `Summary: ${loaded.summary}`,
    ...loaded.content.jobs.map((job) => `${job.title}, ${job.company}\n${job.bullets.map((bullet) => `${bullet.id}: ${bullet.text}`).join("\n")}`),
    `Skills: ${loaded.content.skills.flatMap((group) => group.names).join(", ")}`,
  ].join("\n\n");
  const names = loaded.profile.skills.flatMap(skillNames);
  const masterTexts = loaded.bullets.map((bullet) => bullet.text);
  const check = summaryCheck(loaded, chosenStrengthNames(loaded.strengths));
  const detail = input.detail.trim().slice(0, 400);
  const allowedNumbers = detail ? [...masterTexts, detail] : masterTexts;
  const ask = [
    detail ? `The person added this detail for the tailored resume. Use it only where the note asks for a missing fact. Copy any number in it exactly:\n${detail}` : "",
    fixes.join("\n\n"),
    "Change this tailored resume only. Rewrite its summary, reorder its bullets, or edit a bullet already listed above. Copy each id exactly and return every listed id, in the order they should appear. Do not add a bullet that is not listed. Do not change the master resume. If a fix needs a fact that is not on this tailored resume and the person did not add it, leave that line unchanged.",
  ]
    .filter(Boolean)
    .join("\n\n");
  let revision = await reviseTailored(input.writer, masterDocument(loaded), tailored, ask);
  let summary = acceptedSummary(loaded.summary, revision.summary, allowedNumbers, check);
  const summaryProblemsLeft = summary === loaded.summary
    ? summaryProblems(limitSummaryResults(stripUngivenNumbers(normalizeSummary([revision.summary]), allowedNumbers).text), check.companies, check.hints, check.extra)
    : [];

  if (summary === loaded.summary && summaryProblemsLeft.length > 0) {
    revision = await reviseTailored(input.writer, masterDocument(loaded), tailored, `${ask}\n\nFix the summary: ${summaryProblemsLeft.join(" ")}`);
    summary = acceptedSummary(loaded.summary, revision.summary, allowedNumbers, check);
  }
  const jobOf = new Map<string, string>();
  const textById = new Map<string, string>();

  for (const job of loaded.content.jobs) {
    for (const bullet of job.bullets) {
      jobOf.set(bullet.id, job.id);
      textById.set(bullet.id, bullet.text);
    }
  }

  function resolveId(id: string, text: string) {
    if (jobOf.has(id)) {
      return id;
    }

    const hay = text.trim().toLowerCase();

    if (hay.length < 24) {
      return null;
    }

    const head = hay.slice(0, 48);

    for (const [candidate, body] of textById) {
      const source = body.toLowerCase();

      if (source.slice(0, 48) === head || source.includes(head) || hay.includes(source.slice(0, 48))) {
        return candidate;
      }
    }

    return null;
  }

  const orderedResolved = revision.bullets.flatMap((bullet) => {
    const id = resolveId(bullet.bulletId, bullet.text);
    return id ? [id] : [];
  });
  const returned = new Map<string, string>();

  for (const bullet of revision.bullets) {
    const id = resolveId(bullet.bulletId, bullet.text);

    if (id && bullet.text.trim()) {
      returned.set(id, bullet.text);
    }
  }

  let content: TailoredContent = {
    ...loaded.content,
    jobs: loaded.content.jobs.map((job) => {
      const currentIds = job.bullets.map((bullet) => bullet.id);
      const current = new Map(job.bullets.map((bullet) => [bullet.id, bullet]));
      const orderedIds = orderedResolved.filter((id) => jobOf.get(id) === job.id);
      const coversAll = currentIds.every((id) => orderedIds.includes(id));
      const ids = [...new Set(coversAll ? orderedIds : currentIds)];
      const sources = [...job.bullets.map((bullet) => bullet.sourceText), detail].filter(Boolean);

      return {
        ...job,
        bullets: ids.flatMap((id) => {
          const existing = current.get(id);
          const nextText = returned.get(id) ?? "";

          if (existing) {
            if (!nextText.trim() || nextText.trim() === existing.text.trim()) {
              return [existing];
            }

            const guarded = guardAdapted(existing.sourceText, nextText, sources, loaded.profile.sourceText, names);

            if (guarded.reverted) {
              return [existing];
            }

            return [{ ...existing, text: guarded.text }];
          }

          return [];
        }),
      };
    }),
  };
  const worded = applyTailoredTerms(content, summary, loaded);
  const today = new Date();
  const checked = applyWhole(worded.content, worded.summary, loaded, new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())));
  const before = JSON.stringify({
    summary: loaded.summary,
    jobs: loaded.content.jobs.map((job) => job.bullets.map((bullet) => [bullet.id, bullet.text])),
  });
  const after = JSON.stringify({
    summary: checked.summary,
    jobs: checked.content.jobs.map((job) => job.bullets.map((bullet) => [bullet.id, bullet.text])),
  });

  if (before === after) {
    throw new Error("That note did not change this tailored resume. Add a detail if the note asks for a fact you have.");
  }

  const saved = await admin
    .from("tailored_resumes")
    .update({ content: checked.content, summary: checked.summary, updated_at: new Date().toISOString() })
    .eq("id", input.resumeId)
    .eq("user_id", input.userId);

  if (saved.error) {
    throw new Error("The resume could not be saved. Try again.");
  }

  const nextAreas = { ...stored };

  for (const id of chosen) {
    const area = storedArea(nextAreas[id]);

    if (area?.fix) {
      nextAreas[id] = { score: area.score, fix: "" };
    }
  }

  const rounds =
    input.area === "notes"
      ? (prior.rounds ?? []).map((round) => ({ ...round, note: "" }))
      : prior.rounds ?? [];

  await admin.from("tailoring_runs").upsert(
    {
      user_id: input.userId,
      tailored_resume_id: input.resumeId,
      stage: "reviewing",
      round: rounds.length,
      area_scores: { rounds, areas: nextAreas },
      state: "done",
      detail: "Updated this tailored resume from the score note.",
      provider: existing.data?.provider ?? "",
      model: existing.data?.model ?? "",
    },
    { onConflict: "tailored_resume_id,stage" },
  );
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
    softSkillNames: loaded.profile.skills.filter((skill) => isSoftSkill(skill)).map((skill) => skill.capability),
    focusWords: focus,
    mostRecentJobId: content.jobs.find((job) => job.section === "experience")?.id ?? null,
    jobs: loaded.jobs,
    today,
  });
  const swapped = new Set(checked.synonymIds);
  const jobs = content.jobs.map((job) => ({
    ...job,
    bullets: checked.bullets
      .filter((bullet) => bullet.jobId === job.id)
      .map((bullet) => {
        const original = job.bullets.find((item) => item.id === bullet.id);

        if (!original) {
          return original;
        }

        const synonym = swapped.has(bullet.id) && bullet.text.trim() !== original.sourceText.trim();
        return { ...original, text: bullet.text, change: synonym ? "synonym" as const : original.change };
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

function applyTailoredTerms(content: TailoredContent, summary: string, loaded: Bundle) {
  const applied = applyAtsWording({
    skills: loaded.profile.skills,
    summary,
    bullets: content.jobs.flatMap((job) => job.bullets.map((bullet) => ({ id: bullet.id, text: bullet.text }))),
    skillGroups: content.skills,
    educationText: content.education.flatMap((item) => item.bullets.map((bullet) => bullet.text)).join("\n"),
    masterText: masterCorpus(loaded),
  });
  const textById = new Map(applied.bullets.map((bullet) => [bullet.id, bullet.text]));

  return {
    summary: applied.summary,
    content: {
      ...content,
      skills: applied.skillGroups,
      jobs: content.jobs.map((job) => ({
        ...job,
        bullets: job.bullets.map((bullet) => {
          const text = textById.get(bullet.id) ?? bullet.text;

          if (text === bullet.text) {
            return bullet;
          }

          return { ...bullet, text, change: bullet.change === "kept" || bullet.change === "synonym" ? ("term" as const) : bullet.change };
        }),
      })),
    },
  };
}

function masterCorpus(loaded: Bundle) {
  return [...loaded.bullets.map((bullet) => bullet.text), ...loaded.skillNames].join("\n");
}

function tailoredPlain(summary: string, content: TailoredContent) {
  return [
    summary,
    ...content.jobs.flatMap((job) => job.bullets.map((bullet) => bullet.text)),
    ...content.skills.flatMap((group) => group.names),
    ...content.education.flatMap((item) => [item.school, item.degree, item.field, ...item.bullets.map((bullet) => bullet.text)]),
  ].join("\n");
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
  const relevant = new Set(rankRoleSkills(masterNames, skills, text).map((name) => name.toLowerCase()));
  const allowed = new Map(masterNames.map((name) => [name.toLowerCase(), name]));
  const used = new Set<string>();
  const groups = proposed
    .map((group) => ({
      category: group.category.trim() || "Skills",
      names: group.names
        .map((name) => allowed.get(name.trim().toLowerCase()))
        .filter((name): name is string => {
          if (!name || used.has(name.toLowerCase()) || !relevant.has(name.toLowerCase())) {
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

  const ranked = rankRoleSkills(masterNames, skills, text);
  return ranked.length > 0 ? [{ category: "Skills", names: ranked }] : [];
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
    return limitSummaryResults(normalizeSummary(written.sentences.map(finishSentence)));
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
      const context = job.companyContext?.trim() ? `\n${job.companyContext.trim()}` : "";
      return `${job.title}, ${job.company}${job.startDate ? `, ${job.startDate}` : ""}${job.isCurrent ? ", current" : job.endDate ? `, ended ${job.endDate}` : ""}${context}\n${bullets.join("\n")}`;
    }),
    `Skills: ${loaded.skillNames.join(", ")}`,
    ...loaded.education.map((item) => {
      const lines = loaded.bullets.filter((bullet) => bullet.educationId === item.id).map((bullet) => `- ${bullet.text}`);
      return `Education: ${[item.school, item.degree, item.field].filter(Boolean).join(", ")}${lines.length > 0 ? `\n${lines.join("\n")}` : ""}`;
    }),
  ].join("\n\n");
}

function tailoredDocument(summary: string, content: TailoredContent) {
  return [
    `Summary: ${summary}`,
    ...content.jobs.map((job) => `${job.title}, ${job.company}${job.context?.trim() ? `\n${job.context.trim()}` : ""}\n${job.bullets.map((bullet) => `- ${bullet.text}`).join("\n")}`),
    `Skills: ${content.skills.flatMap((group) => group.names).join(", ")}`,
    ...content.education.map((item) => {
      const lines = item.bullets.map((bullet) => `- ${bullet.text}`);
      return `Education: ${[item.school, item.degree, item.field, item.certifications].filter(Boolean).join(", ")}${lines.length > 0 ? `\n${lines.join("\n")}` : ""}`;
    }),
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
    admin.from("jobs").select("id, company, title, company_context, start_date, end_date, is_current, kind, has_external_client").eq("master_id", masterId).eq("user_id", userId),
    admin.from("education").select("id, school, degree, field, certifications, position").eq("master_id", masterId).eq("user_id", userId).order("position"),
    admin.from("skills").select("name").eq("master_id", masterId).eq("user_id", userId),
  ]);

  if (!profile.data) {
    return null;
  }

  const stored = toProfile(profile.data);
  stored.title = await fillApplicationTitle(admin, userId, stored);

  const jobRows = jobs.data ?? [];
  const jobIds = jobRows.map((job) => job.id);
  const educationIds = (education.data ?? []).map((item) => item.id);
  const [jobBullets, educationBullets] = await Promise.all([
    jobIds.length === 0
      ? Promise.resolve({ data: [] })
      : admin.from("bullets").select("id, job_id, text, is_honor, status, accomplishment_types, decisions, position").in("job_id", jobIds).eq("user_id", userId).order("position"),
    educationIds.length === 0 ? Promise.resolve({ data: [] }) : admin.from("bullets").select("id, education_id, text, is_honor, status, accomplishment_types, decisions").in("education_id", educationIds).eq("user_id", userId),
  ]);
  const bullets = [...(jobBullets.data ?? []), ...(educationBullets.data ?? [])].map(toBullet);

  return {
    profile: stored,
    jobs: jobRows.map((job) => ({
      id: job.id,
      company: job.company ?? "",
      title: job.title ?? "",
      startDate: job.start_date,
      endDate: job.end_date,
      isCurrent: Boolean(job.is_current),
      kind: job.kind === "volunteer" || job.kind === "project" || job.kind === "research" ? job.kind : "job",
      hasExternalClient: Boolean(job.has_external_client),
      companyContext: job.company_context ?? "",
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
  position?: number | null;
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
    position: typeof row.position === "number" ? row.position : 0,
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
