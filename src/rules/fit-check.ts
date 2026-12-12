import { stripUngivenNumbers } from "@/rules/draft-numbers";
import { covered, seniorityLevels, type ProfileSkill, type ProfileTheme, type SeniorityLevel } from "@/rules/job-profile";
import { verbIsStronger } from "@/rules/verb-strength";

export type FitTier = "great" | "good" | "weaker";

const tierRank: Record<FitTier, number> = { great: 0, good: 1, weaker: 2 };

export function lowerTier(missing: number, coveredPct: number): FitTier {
  const byCount: FitTier = missing <= 2 ? "great" : missing <= 5 ? "good" : "weaker";
  const byPct: FitTier = coveredPct >= 80 ? "great" : coveredPct >= 60 ? "good" : "weaker";

  return tierRank[byCount] >= tierRank[byPct] ? byCount : byPct;
}

export function coveredPercent(coveredCount: number, total: number) {
  if (total <= 0) {
    return 100;
  }

  return (coveredCount / total) * 100;
}

export type EvidenceBullet = {
  company: string;
  title: string;
  text: string;
  number: number;
};

export type EvidenceJob = {
  company: string;
  title: string;
  context: string;
  position: number;
  isCurrent: boolean;
  bullets: { text: string; position: number; isHonor: boolean }[];
};

export type MustHaveRow = {
  name: string;
  weight: number;
  covered: boolean;
  where: string;
  postingWords: string;
  kind: "skill" | "theme";
};

export function resumeBullets(jobs: EvidenceJob[]): EvidenceBullet[] {
  const rows: EvidenceBullet[] = [];

  for (const job of jobs) {
    const regular = job.bullets.filter((bullet) => !bullet.isHonor).sort((a, b) => a.position - b.position);

    regular.forEach((bullet, index) => {
      rows.push({
        company: job.company.trim() || "Untitled",
        title: job.title,
        text: bullet.text,
        number: index + 1,
      });
    });
  }

  return rows;
}

export function recentTitle(jobs: EvidenceJob[]) {
  const ordered = [...jobs].sort((a, b) => a.position - b.position);
  const current = ordered.filter((job) => job.isCurrent);

  return (current[0] ?? ordered[0])?.title ?? "";
}

export function levelFromTitle(title: string): SeniorityLevel | null {
  const text = title.toLowerCase();

  if (/\b(chief|ceo|cto|cpo|cio|cfo|vp|vice president)\b/.test(text)) {
    return "executive";
  }

  if (/\bdirector\b|\bhead of\b/.test(text)) {
    return "director";
  }

  if (/\b(lead|manager)\b/.test(text)) {
    return "lead";
  }

  if (/\b(senior|principal|sr\.?)\b/.test(text)) {
    return "senior";
  }

  if (/\b(junior|jr\.?|associate|coordinator|intern)\b/.test(text)) {
    return "entry";
  }

  return null;
}

export function levelGap(person: SeniorityLevel | null, role: SeniorityLevel | null) {
  if (!person || !role) {
    return null;
  }

  const steps = seniorityLevels.indexOf(role) - seniorityLevels.indexOf(person);

  if (steps < 2) {
    return null;
  }

  return { steps, person, role };
}

export function mustHaveRows(
  skills: ProfileSkill[],
  themes: ProfileTheme[],
  input: { skills: string[]; jobs: EvidenceJob[] },
): MustHaveRow[] {
  const bullets = resumeBullets(input.jobs);
  const rows: MustHaveRow[] = [];

  for (const skill of skills) {
    if (skill.requirement !== "must" || !skill.capability.trim()) {
      continue;
    }

    const names = namesForSkill(skill);
    const matched = (name: string) => placeFor(name, input.skills, input.jobs, bullets) !== "Not in your master resume";
    const found = skill.need === "all" ? names.every(matched) : names.some(matched);
    const where = found ? whereFor(names, input.skills, input.jobs, bullets) : "Not in your master resume";

    rows.push({
      name: skill.capability.trim(),
      weight: skill.weight,
      covered: found,
      where,
      postingWords: skill.postingWords.trim(),
      kind: "skill",
    });
  }

  for (const theme of themes) {
    if (theme.requirement !== "must" || !theme.work.trim()) {
      continue;
    }

    const where = placeFor(theme.work, input.skills, input.jobs, bullets);

    rows.push({
      name: theme.work.trim(),
      weight: theme.weight,
      covered: where !== "Not in your master resume",
      where,
      postingWords: theme.postingWords.trim(),
      kind: "theme",
    });
  }

  return rows.sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name));
}

export function topThemes(themes: ProfileTheme[], count = 3) {
  return [...themes].filter((theme) => theme.work.trim()).sort((a, b) => b.weight - a.weight).slice(0, count);
}

export function keepTranslation(source: string, text: string, evidence: string) {
  const original = source.trim();
  const draft = text.trim();
  const quote = evidence.trim();

  if (!original || !draft || !quote || !original.toLowerCase().includes(quote.toLowerCase())) {
    return null;
  }

  if (verbIsStronger(original, draft)) {
    return null;
  }

  const stripped = stripUngivenNumbers(draft, [original]);

  if (stripped.removed.length > 0 || !stripped.text) {
    return null;
  }

  return stripped.text;
}

function namesForSkill(skill: ProfileSkill) {
  const examples = skill.examples.map((item) => item.trim()).filter(Boolean);

  if (skill.need === "all") {
    return examples.length > 0 ? examples : [skill.capability.trim()];
  }

  return [skill.capability.trim(), ...examples].filter(Boolean);
}

function whereFor(names: string[], skills: string[], jobs: EvidenceJob[], bullets: EvidenceBullet[]) {
  for (const name of names) {
    const where = placeFor(name, skills, jobs, bullets);

    if (where !== "Not in your master resume") {
      return where;
    }
  }

  return "Not in your master resume";
}

const SKIP_WORDS = new Set([
  "with",
  "from",
  "that",
  "this",
  "your",
  "their",
  "into",
  "over",
  "under",
  "about",
  "through",
  "using",
  "work",
  "role",
  "have",
  "been",
  "each",
  "other",
  "such",
  "than",
  "then",
  "them",
  "they",
  "will",
  "would",
  "able",
]);

export function contentWords(value: string) {
  return [
    ...new Set(
      (value.toLowerCase().match(/[a-z][a-z0-9+.#-]{3,}/g) ?? []).filter((word) => word.length >= 4 && !SKIP_WORDS.has(word)),
    ),
  ];
}

const SETTING = /\b(?:on|for|in|with|within|across)\s+(?:an?\s+|the\s+)?(.+)$/i;

export function looselyCovers(name: string, text: string) {
  if (covered(name, [], [text])) {
    return true;
  }

  const words = contentWords(name);

  if (words.length < 2) {
    return false;
  }

  const hay = text.toLowerCase();
  const hits = words.filter((word) => hay.includes(word));

  if (hits.length < 2 || hits.length / words.length < 0.5) {
    return false;
  }

  const setting = name.match(SETTING)?.[1]?.trim() ?? "";

  if (!setting || setting.toLowerCase() === name.trim().toLowerCase()) {
    return true;
  }

  return covered(setting, [], [text]);
}

export function coverFromEvidence(
  rows: MustHaveRow[],
  shown: { name: string; quote: string }[],
  bullets: EvidenceBullet[],
  skills: string[],
  jobs: { company: string; title: string; context: string }[] = [],
) {
  return rows.map((row) => {
    if (row.covered) {
      return row;
    }

    const hit = shown.find((item) => {
      const name = item.name.trim().toLowerCase();
      const rowName = row.name.toLowerCase();
      return name === rowName || (name.length >= 8 && (rowName.includes(name) || name.includes(rowName)));
    });
    const quote = hit?.quote.trim() ?? "";

    if (quote.length < 12) {
      return row;
    }

    const needle = quote.toLowerCase();
    const bullet = bullets.find((item) => item.text.toLowerCase().includes(needle));
    const skill = skills.find((item) => item.toLowerCase().includes(needle));
    const job = jobs.find((item) => [item.title, item.company, item.context].join("\n").toLowerCase().includes(needle));

    if (!bullet && !skill && !job) {
      return row;
    }

    const where = bullet
      ? `${bullet.company}, bullet ${bullet.number}`
      : skill
        ? "Skills"
        : job?.company.trim() || "Untitled";

    return { ...row, covered: true, where };
  });
}

function placeFor(name: string, skills: string[], jobs: EvidenceJob[], bullets: EvidenceBullet[]) {
  const hits = bullets.filter((bullet) => looselyCovers(name, bullet.text));

  if (hits.length > 0) {
    return hits
      .slice(0, 2)
      .map((bullet) => `${bullet.company}, bullet ${bullet.number}`)
      .join(" · ");
  }

  const titled = jobs.filter((job) => looselyCovers(name, [job.title, job.context, job.company].join(" ")));

  if (titled.length > 0) {
    return [...new Set(titled.map((job) => job.company.trim() || "Untitled"))].slice(0, 2).join(", ");
  }

  if (skills.some((skill) => looselyCovers(name, skill))) {
    return "Skills";
  }

  return "Not in your master resume";
}
