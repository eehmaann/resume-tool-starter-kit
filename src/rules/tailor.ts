import { startsWithResultVerb } from "@/rules/accomplishment-count";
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
  companyContext?: string;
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
  atsPercent?: number;
  reachable?: boolean;
}) {
  if (input.round >= 3) {
    return "stop" as const;
  }

  const passed = input.areas.length > 0 && input.areas.every((score) => score >= 4);
  const stalled = input.previousTotal !== null && input.total <= input.previousTotal;

  if (!passed && !stalled) {
    return "revise" as const;
  }

  if ((input.atsPercent ?? 100) < 80 && input.reachable) {
    return "revise" as const;
  }

  return "stop" as const;
}

export function scoreOutOf100(areas: number[]) {
  return areas.reduce((sum, score) => sum + score, 0) * 4;
}

const readingAreaCopy = [
  ["fit", "Fit", "Must-haves and top themes, especially early."],
  ["strength", "Strength", "Bullets show results, with numbers where it makes sense."],
  ["differentiation", "Differentiation", "The three strengths set this person apart."],
  ["clarity", "Clarity", "Bullets follow the rules, and the resume is consistent."],
  ["skim", "Skim test", "Seven seconds on the top third shows the fit."],
] as const;

export type ReadingArea = {
  id: (typeof readingAreaCopy)[number][0];
  label: string;
  asks: string;
  points: number;
  passed: boolean;
  fix: string;
};

function readAreaScore(value: unknown) {
  if (typeof value === "number" && value >= 1 && value <= 5) {
    return { score: value, fix: "" };
  }

  if (!value || typeof value !== "object" || !("score" in value)) {
    return null;
  }

  const score = value.score;
  const fix = "fix" in value ? value.fix : "";

  if (typeof score !== "number" || score < 1 || score > 5) {
    return null;
  }

  return { score, fix: typeof fix === "string" ? fix.trim() : "" };
}

export function readingAreas(areas: unknown): ReadingArea[] {
  if (!areas || typeof areas !== "object") {
    return [];
  }

  const record = areas as Record<string, unknown>;
  const rows = readingAreaCopy.flatMap(([id, label, asks]) => {
    const read = readAreaScore(record[id]);

    if (!read) {
      return [];
    }

    return [
      {
        id,
        label,
        asks,
        points: scoreOutOf100([read.score]),
        passed: read.score >= 4,
        fix: read.score >= 4 ? "" : read.fix,
      },
    ];
  });

  return rows.length === readingAreaCopy.length ? rows : [];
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

export function isPatternStrength(item: { evidence?: { bulletId?: string }[] | null }) {
  const ids = (item.evidence ?? []).map((piece) => piece.bulletId).filter((id): id is string => Boolean(id));
  return new Set(ids).size >= 2;
}

const BROAD_WORDS = new Set([
  "able",
  "about",
  "across",
  "after",
  "also",
  "been",
  "before",
  "build",
  "built",
  "client",
  "clients",
  "create",
  "created",
  "customer",
  "customers",
  "data",
  "design",
  "designer",
  "designers",
  "designed",
  "designing",
  "each",
  "experience",
  "experiences",
  "feature",
  "features",
  "from",
  "have",
  "helped",
  "into",
  "just",
  "launched",
  "made",
  "make",
  "more",
  "most",
  "only",
  "other",
  "over",
  "people",
  "process",
  "processes",
  "product",
  "products",
  "project",
  "projects",
  "role",
  "roles",
  "shipped",
  "solution",
  "solutions",
  "some",
  "stakeholder",
  "stakeholders",
  "such",
  "team",
  "teams",
  "than",
  "that",
  "them",
  "then",
  "they",
  "this",
  "through",
  "time",
  "tool",
  "tools",
  "under",
  "used",
  "user",
  "users",
  "using",
  "with",
  "work",
  "worked",
  "working",
  "year",
  "years",
]);

const VAGUE_WORDS = new Set([
  "ability",
  "abilities",
  "alignment",
  "collaboration",
  "communication",
  "craft",
  "excellence",
  "expertise",
  "fluency",
  "growth",
  "impact",
  "influence",
  "innovation",
  "leadership",
  "mindset",
  "ownership",
  "quality",
  "skill",
  "skills",
  "strategy",
  "thinking",
]);

export function isVaguePatternName(name: string) {
  const words = contentWords(name).filter((word) => !BROAD_WORDS.has(word));
  return words.length === 0 || words.every((word) => VAGUE_WORDS.has(word));
}

function phraseInQuote(seed: string, shared: string[], quotes: string[]) {
  const words = [...new Set([seed, ...shared])].filter((word) => !VAGUE_WORDS.has(word) && !BROAD_WORDS.has(word));

  if (words.length === 0) {
    return "";
  }

  const chosen = words.slice(0, 3);
  let best = "";
  let bestHits = -1;

  for (const quote of quotes) {
    const hay = quote.toLowerCase();
    const hits = chosen.filter((word) => hay.includes(word)).length;

    if (hits > bestHits) {
      best = hay;
      bestHits = hits;
    }
  }

  const ordered = [...chosen].sort((left, right) => {
    const leftAt = best.indexOf(left);
    const rightAt = best.indexOf(right);

    if (leftAt === -1) return 1;
    if (rightAt === -1) return -1;
    return leftAt - rightAt;
  });
  const name = ordered.slice(0, 2).join(" ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function careerPatterns(bullets: { id: string; text: string; company: string }[]) {
  const rows = bullets
    .map((bullet) => ({
      ...bullet,
      words: contentWords(bullet.text).filter((word) => !BROAD_WORDS.has(word)),
    }))
    .filter((bullet) => bullet.words.length > 0);
  const byWord = new Map<string, typeof rows>();

  for (const row of rows) {
    for (const word of row.words) {
      const list = byWord.get(word) ?? [];

      if (!list.some((item) => item.id === row.id)) {
        list.push(row);
      }

      byWord.set(word, list);
    }
  }

  const themes = [...byWord.entries()]
    .map(([word, list]) => ({
      word,
      list,
      companies: new Set(list.map((item) => item.company.trim().toLowerCase()).filter(Boolean)).size,
    }))
    .filter((theme) => theme.list.length >= 2)
    .sort((left, right) => right.companies - left.companies || right.list.length - left.list.length || right.word.length - left.word.length);
  const picked: ProposedStrength[] = [];
  const used = new Set<string>();

  for (const theme of themes) {
    if (picked.length >= 6) {
      break;
    }

    const fresh = theme.list.filter((item) => !used.has(item.id));

    if (fresh.length === 0) {
      continue;
    }

    const companies = [...new Set(theme.list.map((item) => item.company.trim()).filter(Boolean))];
    const words = new Map<string, number>();

    for (const item of theme.list) {
      for (const word of item.words) {
        words.set(word, (words.get(word) ?? 0) + 1);
      }
    }

    const shared = [...words.entries()]
      .filter(([, count]) => count >= 2)
      .sort((left, right) => right[1] - left[1] || right[0].length - left[0].length)
      .map(([word]) => word);
    const name = phraseInQuote(theme.word, shared, theme.list.map((item) => item.text));

    if (!name || isVaguePatternName(name)) {
      continue;
    }

    picked.push({
      name,
      kind: "pattern",
      fit: "This shows up in more than one place in the work.",
      shownIn: companies.slice(0, 3).join(", "),
      evidence: theme.list.slice(0, 4).map((item) => ({ bulletId: item.id, quote: item.text })),
      skills: [],
    });

    for (const item of theme.list) {
      used.add(item.id);
    }
  }

  return picked;
}

export function resumePatterns(jobs: { company: string; bullets: { id: string; text: string; sourceText?: string }[] }[]) {
  const bullets = jobs.flatMap((job) =>
    job.bullets.map((bullet) => ({
      id: bullet.id,
      text: bullet.sourceText?.trim() || bullet.text,
      company: job.company,
    })),
  );

  return careerPatterns(bullets).map((item, index) => ({
    ...item,
    id: `career-${item.evidence.map((piece) => piece.bulletId).sort().join("-")}`,
    chosen: index < 3,
  }));
}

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
    .filter((item) => item.name && isPatternStrength(item));
}

export function chooseThree(strengths: ProposedStrength[]) {
  const ordered = strengths.filter((item) => isPatternStrength(item));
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
  const parts = summary.split(/(?<=[.!?])\s+/);
  const sentences: string[] = [];

  for (const part of parts) {
    const trimmed = part.trim();

    if (!trimmed) {
      continue;
    }

    const previous = sentences[sentences.length - 1];

    // "1." and "U.S." are not sentence breaks.
    if (previous && /(?:^|[\s.])(?:[A-Za-z]|[0-9]{1,2})\.$/.test(previous)) {
      sentences[sentences.length - 1] = `${previous} ${trimmed}`;
      continue;
    }

    sentences.push(trimmed);
  }

  return sentences;
}

const LEADING_STOP = new Set(["a", "an", "the", "and", "or", "of", "for", "to", "with", "in", "on", "by"]);

export function strengthLabel(name: string) {
  const trimmed = name.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);

  if (!/[.!?]/.test(trimmed) && words.length <= 8) {
    return trimmed.replace(/[,:;]+$/g, "");
  }

  let clause = trimmed.split(/[.!?]/)[0]?.trim() ?? "";
  const andParts = clause.split(/\s+and\s+/i);

  if ((andParts[0]?.split(/\s+/).length ?? 0) >= 4) {
    clause = andParts[0] ?? clause;
  } else {
    const lead = clause.split(/\s+(?:by|that|which|after|through|for)\b/i)[0];

    if ((lead?.split(/\s+/).length ?? 0) >= 3) {
      clause = lead ?? clause;
    }
  }

  const kept = clause.trim().split(/\s+/).filter(Boolean).slice(0, 8);

  while (kept.length > 2 && LEADING_STOP.has(kept[kept.length - 1]?.toLowerCase().replace(/[^a-z]/g, "") ?? "")) {
    kept.pop();
  }

  return kept.join(" ").replace(/[,:;]+$/g, "");
}

const TASK_VERBS = new Set([
  "design",
  "build",
  "ship",
  "lead",
  "prototype",
  "prototyped",
  "present",
  "presented",
  "scope",
  "scoped",
  "create",
  "make",
  "run",
  "mentor",
  "launch",
  "own",
  "redesign",
  "redesigned",
]);

function startsWithTaskVerb(text: string) {
  const word = text.trim().match(/[A-Za-z]+/)?.[0]?.toLowerCase() ?? "";

  if (!word || word.endsWith("ing")) {
    return false;
  }

  return startsWithResultVerb(text) || TASK_VERBS.has(word);
}

export function patternLabel(name: string) {
  const trimmed = name.trim();
  const words = trimmed.split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return "";
  }

  if (!startsWithTaskVerb(trimmed) && !/[.!?]/.test(trimmed) && words.length <= 8) {
    return trimmed.replace(/[,:;]+$/g, "");
  }

  let index = 0;

  while (index < words.length) {
    const word = words[index] ?? "";
    const bare = word.toLowerCase().replace(/[^a-z]/g, "");

    if (bare === "and" || startsWithTaskVerb(word)) {
      index += 1;
      continue;
    }

    break;
  }

  let rest = (words.slice(index).join(" ").split(/[.!?]/)[0] ?? "").trim();
  const beforeAnd = rest.split(/\s+and\s+/i)[0] ?? rest;

  if ((beforeAnd.trim().split(/\s+/).filter(Boolean).length) >= 4) {
    rest = beforeAnd.trim();
  }

  const softer = rest.split(/\s+(?:so|that|which|after)\b/i)[0] ?? rest;

  if ((softer.trim().split(/\s+/).filter(Boolean).length) >= 3) {
    rest = softer.trim();
  }

  const setting = rest.split(/\s+(?:around|through|for)\b/i)[0] ?? rest;

  if ((setting.trim().split(/\s+/).filter(Boolean).length) >= 4) {
    rest = setting.trim();
  }

  const kept = rest.split(/\s+/).filter(Boolean).slice(0, 6);

  while (kept.length > 2 && LEADING_STOP.has(kept[kept.length - 1]?.toLowerCase().replace(/[^a-z]/g, "") ?? "")) {
    kept.pop();
  }

  const phrase = kept.join(" ").replace(/[,:;]+$/g, "");
  return phrase || strengthLabel(name);
}

function directiveList(sentence: string) {
  const clauses = sentence
    .split(/\s*,\s*(?:and\s+)?|\s+and\s+/i)
    .map((clause) => clause.trim())
    .filter((clause) => clause.split(/\s+/).filter(Boolean).length >= 3);
  const led = clauses.filter((clause) => startsWithTaskVerb(clause));

  return clauses.length >= 2 && led.length >= 2;
}

export function rankRoleSkills(masterNames: string[], skills: ProfileSkill[], text: string) {
  const hay = text.toLowerCase();
  const ranked = masterNames
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => {
      const needle = name.toLowerCase();
      let role = 0;

      for (const skill of skills) {
        const hit = skillNames(skill).some((item) => {
          const label = item.trim().toLowerCase();
          return label === needle || looselyCovers(item, name) || looselyCovers(name, item);
        });

        if (hit) {
          role = Math.max(role, skill.requirement === "must" ? 100 : skill.requirement === "nice" ? 60 : 30);
        }
      }

      const shown = needle.length >= 2 && hay.includes(needle);
      return { name, score: role + (shown ? 20 : 0), related: role > 0 || shown };
    })
    .filter((item) => item.related)
    .sort((left, right) => right.score - left.score || left.name.localeCompare(right.name));
  const seen = new Set<string>();
  const names: string[] = [];

  for (const item of ranked) {
    const key = item.name.toLowerCase();

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    names.push(item.name);

    if (names.length >= 25) {
      break;
    }
  }

  return names;
}

function stripSentenceLead(sentence: string) {
  return sentence.replace(/^\s*(?:sentence\s*)?\d+[\).\]]\s+/i, "").trim();
}

export function normalizeSummary(parts: string[]) {
  const pieces = parts
    .flatMap((part) => summarySentences(stripSentenceLead(part)).map(stripSentenceLead))
    .map((sentence) => sentence.replace(/[.!?]+$/g, "").trim())
    .filter(Boolean);

  if (pieces.length === 0) {
    return "";
  }

  const three = pieces.length <= 3 ? pieces : [pieces[0], pieces[1], pieces.slice(2).join(", and ")];

  return three.map((sentence) => `${sentence}.`).join(" ");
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

  if (/\b(?:named next|strengths named|as follows|same kind of work|the pattern through the career|through-line|whose career|keeps coming back|with a record of|career runs|this resume shows|kind of work)\b/i.test(summary)) {
    problems.push("Say what the work is. Do not use a stock opening.");
  }

  if (sentences[1] && directiveList(sentences[1])) {
    problems.push("Sentence 2 describes the pattern through the career, not a list of tasks.");
  }

  if (sentences.length === 3) {
    const metrics = metricCount(sentences[2] ?? "");

    if (metrics < 1) {
      problems.push("Sentence 3 gives one or two results, with numbers copied from the master resume.");
    } else if (metrics > 2) {
      problems.push("Sentence 3 uses at most two results.");
    }

    if (/\b(?:that|which|who|whose|and|or|with|for|to|of)\.$/i.test(sentences[2] ?? "")) {
      problems.push("Sentence 3 is a complete result, not a cut-off line.");
    }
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

function metricCount(sentence: string) {
  return metricSpans(sentence).length;
}

function metricSpans(sentence: string) {
  const spans: { start: number; end: number }[] = [];
  const pattern = /~?\$?\d[\d,]*(?:\.\d+)?\s?[kKmMbB]?%?/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(sentence))) {
    const start = match.index;
    const end = start + match[0].length;
    const before = sentence.slice(Math.max(0, start - 3), start);
    const after = sentence.slice(end, end + 3);

    if (/\d\s*:$/.test(before) || /^\s*:/.test(after)) {
      continue;
    }

    spans.push({ start, end });
  }

  return spans;
}

export function limitResultSentence(sentence: string) {
  const spans = metricSpans(sentence);

  if (spans.length <= 2) {
    return sentence;
  }

  const secondEnd = spans[1]?.end ?? sentence.length;
  const thirdStart = spans[2]?.start ?? sentence.length;
  const between = sentence.slice(secondEnd, thirdStart);
  const boundary = Math.max(between.lastIndexOf(","), between.search(/\s+and\s+/i));
  if (boundary < 0) {
    return sentence;
  }

  let kept = sentence.slice(0, secondEnd + boundary);

  kept = kept.replace(/[\s,;:]+$/, "").replace(/\s+\b(?:and|or|with|for|across|over|including|by)\s*$/i, "").trim();

  if (!/[.!?]$/.test(kept)) {
    kept = `${kept}.`;
  }

  if (/\b(?:that|which|who|whose|and|or|with|for|to|of)\.$/i.test(kept)) {
    return sentence;
  }

  return metricCount(kept) >= 1 && metricCount(kept) <= 2 ? kept : sentence;
}

export function ensureResultSentence(summary: string, sources: string[], companies: string[]) {
  const sentences = summarySentences(summary);

  if (sentences.length < 3) {
    return summary;
  }

  const count = metricCount(sentences[2] ?? "");

  if (count >= 1 && count <= 2) {
    return summary;
  }

  const result = copiedResult(sources, companies);

  if (!result) {
    return summary;
  }

  const ended = /[.!?]$/.test(result) ? result : `${result}.`;
  return [sentences[0], sentences[1], ended].join(" ");
}

export function limitSummaryResults(summary: string) {
  const sentences = summarySentences(summary);

  if (sentences.length < 3) {
    return summary;
  }

  return [sentences[0], sentences[1], limitResultSentence(sentences[2] ?? "")].filter(Boolean).join(" ");
}

function copiedResult(sources: string[], companies: string[]) {
  const usable = sources.flatMap((source) => summarySentences(source)).filter((sentence) => {
    const metrics = metricCount(sentence);
    const count = sentence.split(/\s+/).filter(Boolean).length;
    const hay = sentence.toLowerCase();

    if (metrics < 1 || metrics > 2 || count > 28 || /\bi\b/.test(sentence)) {
      return false;
    }

    if (companies.some((company) => company.trim().length > 2 && hay.includes(company.trim().toLowerCase()))) {
      return false;
    }

    return !summaryBanned.some((term) => hay.includes(term));
  });

  usable.sort((left, right) => left.split(/\s+/).length - right.split(/\s+/).length);
  return usable[0] ?? "";
}

function summaryPhrase(name: string) {
  if (/^[A-Z]{2,}/.test(name) || /^\d/.test(name)) {
    return name;
  }

  return name.charAt(0).toLowerCase() + name.slice(1);
}

export function fallbackSummary(title: string, labels: string[], sources: string[], companies: string[], extra: SummaryExtra = {}) {
  const names = labels.map(patternLabel).map(summaryPhrase).filter((name) => name && !isVaguePatternName(name)).slice(0, 3);
  const result = copiedResult(sources, companies);
  const identity = title.trim();

  if (!identity || names.length < 1 || !result) {
    return "";
  }

  const listed = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names[0]}, ${names[1]}, and ${names[2]}`;
  const opening = listed.charAt(0).toUpperCase() + listed.slice(1);
  const summary = [
    `${identity} whose work centers on ${names[0]}.`,
    names.length === 1 ? `${opening} shows up across the work.` : `${opening} show up across the work.`,
    result.endsWith(".") ? result : `${result}.`,
  ].join(" ");
  const problems = summaryProblems(summary, companies, [], {
    ...extra,
    targetTitle: identity,
    strengthNames: names,
  });

  return problems.length === 0 ? summary : "";
}

export function noteNamesBullet(note: string, bullet: string) {
  const words = bullet.toLowerCase().match(/[a-z0-9$%+]{2,}/g) ?? [];
  const hay = note.toLowerCase();

  for (let index = 0; index <= words.length - 3; index += 1) {
    const phrase = words.slice(index, index + 3).join(" ");

    if (phrase.length >= 12 && hay.includes(phrase)) {
      return true;
    }
  }

  return false;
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
