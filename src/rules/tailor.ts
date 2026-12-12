import { stripUngivenNumbers } from "@/rules/draft-numbers";
import { contentWords, looselyCovers } from "@/rules/fit-check";
import type { ProfileSkill, ProfileTheme, LikelyProblem } from "@/rules/job-profile";
import { verbIsStronger } from "@/rules/verb-strength";

export type TailorSection = "experience" | "additional";

export type SourceJob = {
  id: string;
  company: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  kind: "job" | "volunteer" | "project" | "research";
  hasExternalClient: boolean;
};

export type SourceBullet = {
  id: string;
  jobId: string;
  text: string;
  isHonor: boolean;
  status: "ready" | "review" | "kept as is";
  accomplishmentTypes: string[];
  estimated: boolean;
};

export type ScoredBullet = SourceBullet & {
  relevance: number;
  strength: number;
  score: number;
  reason: string;
};

export type PickedBullet = ScoredBullet & {
  pinned: boolean;
};

export type PickedJob = SourceJob & {
  section: TailorSection;
  limit: number;
  bullets: PickedBullet[];
};

const MOST_RECENT_LIMIT = 5;
const OTHER_LIMIT = 3;

export function parseDay(value: string | null) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");

  if (!match) {
    return null;
  }

  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

export function endedWithinTenYears(
  job: { endDate: string | null; isCurrent: boolean },
  today: Date,
) {
  if (job.isCurrent) {
    return true;
  }

  const end = parseDay(job.endDate);

  if (!end) {
    return false;
  }

  const cutoff = new Date(Date.UTC(today.getUTCFullYear() - 10, today.getUTCMonth(), today.getUTCDate()));
  return end.getTime() >= cutoff.getTime();
}

export function jobSection(job: Pick<SourceJob, "kind" | "hasExternalClient">): TailorSection {
  if (job.kind === "job" || job.hasExternalClient) {
    return "experience";
  }

  return "additional";
}

export function strengthScore(bullet: Pick<SourceBullet, "text" | "isHonor" | "status" | "estimated">) {
  const hasNumber = /~?\$?\d/.test(bullet.text);
  let score = bullet.isHonor ? 80 : hasNumber ? (bullet.estimated ? 70 : 82) : 60;

  if (bullet.status === "ready") {
    score += 12;
  } else if (bullet.status === "kept as is") {
    score += 6;
  }

  return Math.min(100, score);
}

export function codeRelevance(
  bullet: Pick<SourceBullet, "text" | "accomplishmentTypes">,
  skills: ProfileSkill[],
  themes: ProfileTheme[],
  problems: LikelyProblem[],
) {
  const hay = bullet.text.toLowerCase();
  let best = 10;

  for (const skill of skills) {
    const names = [skill.capability, ...skill.examples];
    const hit = names.some((name) => looselyCovers(name, bullet.text));

    if (!hit) {
      continue;
    }

    best = Math.max(best, skill.requirement === "must" ? 100 : 45);
  }

  const rankedThemes = [...themes].sort((a, b) => b.weight - a.weight);

  rankedThemes.forEach((theme, index) => {
    const words = `${theme.work} ${theme.postingWords}`
      .toLowerCase()
      .match(/[a-z][a-z0-9+.#-]{3,}/g) ?? [];

    if (words.some((word) => hay.includes(word))) {
      best = Math.max(best, index < 3 ? 85 : 35);
    }
  });

  const problemTypes = new Set(problems.flatMap((problem) => problem.types.map((type) => type.toLowerCase())));

  if (bullet.accomplishmentTypes.some((type) => problemTypes.has(type.toLowerCase()))) {
    best = Math.max(best, 70);
  }

  return best;
}

export function combinedScore(relevance: number, strength: number) {
  return Math.round(relevance * 0.6 + strength * 0.4);
}

function dayEnd(job: SourceJob, today: Date) {
  if (job.isCurrent) {
    return today.getTime();
  }

  return parseDay(job.endDate)?.getTime() ?? 0;
}

function rangesOverlap(left: SourceJob, right: SourceJob, today: Date) {
  const leftStart = parseDay(left.startDate)?.getTime() ?? dayEnd(left, today);
  const rightStart = parseDay(right.startDate)?.getTime() ?? dayEnd(right, today);
  return leftStart <= dayEnd(right, today) && rightStart <= dayEnd(left, today);
}

export function bulletLimits(jobs: SourceJob[], relevanceByJob: Map<string, number>, today: Date) {
  const limits = new Map<string, number>();

  for (const section of ["experience", "additional"] as const) {
    const group = jobs.filter((job) => jobSection(job) === section && endedWithinTenYears(job, today));

    if (group.length === 0) {
      continue;
    }

    const latest = [...group].sort((a, b) => dayEnd(b, today) - dayEnd(a, today) || (parseDay(b.startDate)?.getTime() ?? 0) - (parseDay(a.startDate)?.getTime() ?? 0))[0];
    const rivals = group.filter((job) => job.id === latest.id || rangesOverlap(job, latest, today));
    const lead = [...rivals].sort((a, b) => (relevanceByJob.get(b.id) ?? 0) - (relevanceByJob.get(a.id) ?? 0))[0];

    for (const job of group) {
      limits.set(job.id, job.id === lead.id ? MOST_RECENT_LIMIT : OTHER_LIMIT);
    }
  }

  return limits;
}

function selectWithinLimit(bullets: ScoredBullet[], limit: number) {
  const sorted = [...bullets].sort((a, b) => b.score - a.score || positionHint(a, b));
  const picked: ScoredBullet[] = [];
  const deferred: ScoredBullet[] = [];
  const used = new Set<string>();

  for (const bullet of sorted) {
    if (picked.length >= limit) {
      break;
    }

    const type = bullet.accomplishmentTypes[0]?.toLowerCase() ?? "";
    const alternative = sorted.some((other) => {
      if (other.id === bullet.id || picked.some((item) => item.id === other.id)) {
        return false;
      }

      const otherType = other.accomplishmentTypes[0]?.toLowerCase() ?? "";
      return otherType !== type;
    });

    if (type && used.has(type) && alternative && !bullet.isHonor) {
      deferred.push(bullet);
      continue;
    }

    picked.push(bullet);

    if (type) {
      used.add(type);
    }
  }

  for (const bullet of deferred) {
    if (picked.length >= limit) {
      break;
    }

    picked.push(bullet);
  }

  return picked.sort((a, b) => b.score - a.score);
}

function positionHint(left: ScoredBullet, right: ScoredBullet) {
  return left.id < right.id ? -1 : 1;
}

export function pickAndOrder(input: {
  jobs: SourceJob[];
  bullets: SourceBullet[];
  relevance: Map<string, { relevance: number; reason: string }>;
  today: Date;
}) {
  const included = input.jobs.filter((job) => endedWithinTenYears(job, input.today));
  const scored = input.bullets
    .filter((bullet) => included.some((job) => job.id === bullet.jobId))
    .map((bullet) => {
      const relevance = input.relevance.get(bullet.id)?.relevance ?? 10;
      const strength = strengthScore(bullet);
      return {
        ...bullet,
        relevance,
        strength,
        score: combinedScore(relevance, strength),
        reason: input.relevance.get(bullet.id)?.reason || reasonFor(relevance, strength, bullet),
      };
    });
  const relevanceByJob = new Map<string, number>();

  for (const bullet of scored) {
    relevanceByJob.set(bullet.jobId, (relevanceByJob.get(bullet.jobId) ?? 0) + bullet.relevance);
  }

  const limits = bulletLimits(included, relevanceByJob, input.today);
  const jobs: PickedJob[] = included
    .filter((job) => limits.has(job.id))
    .map((job) => ({
      ...job,
      section: jobSection(job),
      limit: limits.get(job.id) ?? OTHER_LIMIT,
      bullets: selectWithinLimit(
        scored.filter((bullet) => bullet.jobId === job.id),
        limits.get(job.id) ?? OTHER_LIMIT,
      ).map((bullet) => ({ ...bullet, pinned: false })),
    }))
    .filter((job) => job.bullets.length > 0)
    .sort((a, b) => dayEnd(b, input.today) - dayEnd(a, input.today));

  return jobs;
}

function reasonFor(relevance: number, strength: number, bullet: SourceBullet) {
  const parts = [
    relevance >= 80 ? "Matches a must-have or top theme" : relevance >= 45 ? "Matches a lower theme or nice-to-have" : "Kept as supporting work",
    bullet.isHonor ? "an honor" : strength >= 80 ? "a result" : "the work it shows",
  ];
  return `${parts[0]}, with ${parts[1]}.`;
}

export function reviewDecision(input: {
  round: number;
  areas: number[];
  previousTotal: number | null;
  total: number;
}) {
  if (input.areas.length > 0 && input.areas.every((score) => score >= 4)) {
    return "stop" as const;
  }

  if (input.round >= 3) {
    return "stop" as const;
  }

  if (input.previousTotal !== null && input.total <= input.previousTotal) {
    return "stop" as const;
  }

  return "revise" as const;
}

export function scoreOutOf100(areas: number[]) {
  return areas.reduce((sum, score) => sum + score, 0) * 4;
}

export function skillNames(skill: ProfileSkill) {
  return [skill.capability, ...skill.examples].map((name) => name.trim()).filter((name) => name.length >= 2);
}

export function atsMatch(text: string, skills: ProfileSkill[]) {
  const hay = text.toLowerCase();
  const found = (skill: ProfileSkill) => {
    const names = skillNames(skill);
    const hits = names.filter((name) => hay.includes(name.toLowerCase()));

    if (skill.need === "all" && skill.examples.length > 0) {
      return skill.examples.every((example) => example.trim().length >= 2 && hay.includes(example.trim().toLowerCase()));
    }

    return hits.length > 0;
  };
  const must = skills.filter((skill) => skill.requirement === "must");
  const nice = skills.filter((skill) => skill.requirement === "nice");
  const mustFound = must.filter(found);
  const niceFound = nice.filter(found);
  const percent = must.length === 0 ? 100 : Math.round((mustFound.length / must.length) * 100);

  return {
    percent,
    mustFound: mustFound.length,
    mustTotal: must.length,
    niceFound: niceFound.length,
    missing: must.filter((skill) => !found(skill)).map((skill) => skill.capability),
  };
}

export function threeWordPhrases(posting: string) {
  const words = posting.toLowerCase().match(/[a-z0-9][a-z0-9+.#-]*/g) ?? [];
  const phrases = new Set<string>();

  for (let index = 0; index < words.length - 2; index += 1) {
    phrases.add(`${words[index]} ${words[index + 1]} ${words[index + 2]}`);
  }

  return [...phrases];
}

export function newPostingPhrase(source: string, adapted: string, posting: string, skillNamesList: string[]) {
  const skills = skillNamesList.map((name) => name.toLowerCase()).filter((name) => name.length >= 2);
  const sourceText = source.toLowerCase();
  const adaptedText = adapted.toLowerCase();

  for (const phrase of threeWordPhrases(posting)) {
    if (skills.some((skill) => skill.includes(phrase))) {
      continue;
    }

    if (adaptedText.includes(phrase) && !sourceText.includes(phrase)) {
      return phrase;
    }
  }

  return null;
}

export type ProposedStrength = {
  name: string;
  kind: "pattern" | "bullet";
  fit: string;
  shownIn: string;
  evidence: { bulletId: string; quote: string }[];
  skills: string[];
};

export function keepStrengths(proposed: ProposedStrength[], bullets: { id: string; text: string }[]) {
  const byId = new Map(bullets.map((bullet) => [bullet.id, bullet.text]));

  return proposed
    .map((item) => ({
      ...item,
      name: item.name.trim(),
      evidence: item.evidence.filter((piece) => {
        const text = byId.get(piece.bulletId);
        const quote = piece.quote.trim();
        return Boolean(text && quote && text.toLowerCase().includes(quote.toLowerCase()));
      }),
    }))
    .filter((item) => item.name && item.evidence.length > 0);
}

export function chooseThree(strengths: ProposedStrength[]) {
  const ordered = [
    ...strengths.filter((item) => item.kind === "pattern"),
    ...strengths.filter((item) => item.kind === "bullet"),
  ];
  const picked: ProposedStrength[] = [];

  for (const item of ordered) {
    if (picked.length === 3) {
      break;
    }

    const overlap = picked.some((chosen) => {
      const chosenIds = new Set(chosen.evidence.map((piece) => piece.bulletId));
      const shared = item.evidence.filter((piece) => chosenIds.has(piece.bulletId)).length;
      return shared > 0 && shared >= Math.ceil(item.evidence.length / 2);
    });

    if (!overlap) {
      picked.push(item);
    }
  }

  for (const item of ordered) {
    if (picked.length === 3) {
      break;
    }

    if (!picked.includes(item)) {
      picked.push(item);
    }
  }

  return picked;
}

const levelRank: Record<string, number> = {
  executive: 6,
  director: 5,
  lead: 4,
  senior: 3,
  mid: 2,
  entry: 1,
};

export function levelWords(text: string) {
  const hay = text.toLowerCase();

  if (/\b(chief|ceo|cto|cpo|cio|cfo|vp|vice president)\b/.test(hay)) {
    return levelRank.executive;
  }

  if (/\bdirector\b|\bhead of\b/.test(hay)) {
    return levelRank.director;
  }

  if (/\b(lead|manager)\b/.test(hay)) {
    return levelRank.lead;
  }

  if (/\b(senior|principal)\b|\bsr\b/.test(hay)) {
    return levelRank.senior;
  }

  if (/\b(junior|associate|coordinator|intern)\b|\bjr\b/.test(hay)) {
    return levelRank.entry;
  }

  return null;
}

export function guardAdapted(source: string, adapted: string, sources: string[], posting: string, names: string[]) {
  if (verbIsStronger(source, adapted)) {
    return { text: source, removed: [] as string[], reverted: "verb" as const };
  }

  if (newPostingPhrase(source, adapted, posting, names)) {
    return { text: source, removed: [] as string[], reverted: "phrase" as const };
  }

  const stripped = stripUngivenNumbers(adapted, sources);

  if (!stripped.text) {
    return { text: source, removed: stripped.removed, reverted: "numbers" as const };
  }

  return { text: stripped.text, removed: stripped.removed, reverted: null };
}

const summaryBanned = [
  "results-driven",
  "passionate",
  "dynamic",
  "detail-oriented",
  "self-starter",
  "leverage",
  "spearhead",
  "synergize",
  "proven track record",
  "team player",
  "excellent communication skills",
  "wears many hats",
];

export type SummaryExtra = {
  themes?: string[];
  skills?: string[];
  posting?: string;
  sources?: string[];
  targetTitle?: string;
  strengthNames?: string[];
};

export function summarySentences(summary: string) {
  return summary
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

export function summaryProblems(summary: string, companies: string[], identityHints: string[], extra: SummaryExtra = {}) {
  const sentences = summarySentences(summary);
  const problems: string[] = [];
  const words = (sentence: string) => sentence.split(/\s+/).filter(Boolean).length;

  if (sentences.length !== 3) {
    problems.push("Write exactly 3 sentences.");
  }

  if (sentences.some((sentence) => words(sentence) > 28)) {
    problems.push("Keep each sentence under 25 words.");
  }

  if (sentences.length === 3 && sentences.reduce((total, sentence) => total + words(sentence), 0) > 80) {
    problems.push("Keep the summary near 60 words.");
  }

  const hay = summary.toLowerCase();

  for (const company of companies) {
    const needle = company.trim();

    if (needle.length > 2 && hay.includes(needle.toLowerCase())) {
      problems.push(`Do not name the employer ${needle}.`);
    }
  }

  const first = (sentences[0] ?? "").toLowerCase();
  const title = (extra.targetTitle ?? "").trim();
  const hints = [...new Set(identityHints.flatMap((hint) => contentWords(hint)))].slice(0, 4);

  if (title) {
    if (!first.includes(title.toLowerCase())) {
      problems.push(`Sentence 1 repeats the job title "${title}".`);
    }
  } else if (hints.length > 0 && !hints.some((hint) => first.includes(hint))) {
    problems.push(`Sentence 1 names the work they are aiming at, in words such as ${hints.join(", ")}.`);
  }

  if (/^\s*at\b/i.test(summary) || /\bi\b/.test(summary)) {
    problems.push("Do not open with an employer, and do not use I.");
  }

  const second = (sentences[1] ?? "").toLowerCase();
  const missedStrengths = (extra.strengthNames ?? []).map((name) => name.trim()).filter(Boolean).filter((name) => !strengthShown(name, second));

  if (missedStrengths.length > 0) {
    problems.push(`Sentence 2 names these strengths: ${missedStrengths.slice(0, 3).join("; ")}.`);
  }

  if (sentences.length === 3) {
    const metrics = metricCount(sentences[2] ?? "");

    if (metrics < 1) {
      problems.push("Sentence 3 gives one or two results, with numbers copied from the master resume.");
    } else if (metrics > 2) {
      problems.push("Sentence 3 uses at most two results.");
    }
  }

  const named = (extra.skills ?? []).filter((name) => {
    const skill = name.trim();
    return skill.length >= 2 && new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(summary);
  });

  if (named.length > 3) {
    problems.push("Use at most 3 skill names.");
  }

  for (const term of summaryBanned) {
    if (hay.includes(term)) {
      problems.push(`Do not use "${term}". Show the quality instead.`);
    }
  }

  const copied = extra.posting ? newPostingPhrase((extra.sources ?? []).join("\n"), summary, extra.posting, extra.skills ?? []) : null;
  const titleWords = title.toLowerCase();

  if (copied && !titleWords.includes(copied)) {
    problems.push(`Do not copy "${copied}" from the posting.`);
  }

  return [...new Set(problems)];
}

function strengthShown(name: string, sentence: string) {
  const words = contentWords(name);
  const longest = words.sort((left, right) => right.length - left.length)[0];

  if (!longest) {
    const label = name.trim().toLowerCase();
    return label.length > 0 && sentence.includes(label);
  }

  return sentence.includes(longest);
}

function metricCount(sentence: string) {
  return sentence.match(/~?\$?\d[\d,]*(?:\.\d+)?\s?[kKmMbB]?%?/g)?.filter((token) => /\d/.test(token)).length ?? 0;
}

export function keepValidSummary(previous: string, next: string, companies: string[], identityHints: string[], extra: SummaryExtra = {}) {
  if (summaryProblems(next, companies, identityHints, extra).length === 0) {
    return next;
  }

  if (summaryProblems(previous, companies, identityHints, extra).length === 0) {
    return previous;
  }

  return next;
}

export function creditShown<T extends { percent: number; mustFound: number; mustTotal: number; missing: string[] }>(
  match: T,
  shown: { name: string; quote: string }[],
  text: string,
) {
  const hay = text.toLowerCase();
  const extra = match.missing.filter((name) =>
    shown.some((item) => {
      const quote = item.quote.trim().toLowerCase();
      const label = item.name.trim().toLowerCase();
      const target = name.trim().toLowerCase();
      const same = label === target || (label.length >= 8 && (target.includes(label) || label.includes(target)));
      return same && quote.length >= 12 && hay.includes(quote);
    }),
  );
  const missing = match.missing.filter((name) => !extra.includes(name));
  const mustFound = match.mustFound + extra.length;

  return {
    ...match,
    mustFound,
    missing,
    percent: match.mustTotal === 0 ? 100 : Math.round((mustFound / match.mustTotal) * 100),
  };
}

export function careerYears(
  jobs: { startDate: string | null; endDate: string | null; isCurrent: boolean }[],
  today: Date,
) {
  const starts = jobs.map((job) => parseDay(job.startDate)?.getTime()).filter((value): value is number => value !== undefined);

  if (starts.length === 0) {
    return null;
  }

  const ends = jobs.map((job) => (job.isCurrent ? today.getTime() : parseDay(job.endDate)?.getTime())).filter((value): value is number => value !== undefined);

  if (ends.length === 0) {
    return null;
  }

  return (Math.max(...ends) - Math.min(...starts)) / (365.25 * 24 * 60 * 60 * 1000);
}
