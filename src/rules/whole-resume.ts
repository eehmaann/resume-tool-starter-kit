import { openingVerb, verbIsStronger } from "@/rules/verb-strength";
import { careerYears, levelWords } from "@/rules/tailor";

const synonymGroups = [
  ["helped", "assisted", "supported", "aided"],
  ["led", "managed", "directed", "supervised", "headed"],
  ["cut", "reduced", "decreased", "lowered"],
  ["increased", "grew", "raised"],
  ["built", "created", "developed", "made"],
];

const pastOf: Record<string, string> = {
  design: "designed",
  build: "built",
  lead: "led",
  help: "helped",
  support: "supported",
  manage: "managed",
  create: "created",
  research: "researched",
  own: "owned",
  run: "ran",
  write: "wrote",
  improve: "improved",
  make: "made",
  develop: "developed",
  assist: "assisted",
  collaborate: "collaborated",
  direct: "directed",
  establish: "established",
  define: "defined",
};

const banned = [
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

const stopWords = new Set([
  "about",
  "after",
  "again",
  "their",
  "there",
  "these",
  "those",
  "which",
  "while",
  "where",
  "would",
  "could",
  "should",
  "using",
  "across",
  "through",
  "before",
  "other",
  "every",
  "being",
]);

export type ResumeIssue = {
  check: string;
  action: "fixed" | "warning";
  message: string;
};

export type CheckedBullet = {
  id: string;
  jobId: string;
  text: string;
  isHonor: boolean;
  isCurrent: boolean;
  pinned: boolean;
  score: number;
  accomplishmentTypes: string[];
};

function replaceOpening(text: string, next: string) {
  return text.replace(/^[A-Za-z]+/, (word) => (word[0] === word[0].toUpperCase() ? next[0].toUpperCase() + next.slice(1) : next));
}

function sameMeaning(word: string) {
  return synonymGroups.find((group) => group.includes(word));
}

function nextSynonym(word: string, seen: Map<string, number>) {
  const group = sameMeaning(word);

  if (!group) {
    return undefined;
  }

  return group
    .filter((item) => item !== word && (seen.get(item) ?? 0) < 2 && !verbIsStronger(word, item))
    .sort((a, b) => (seen.get(a) ?? 0) - (seen.get(b) ?? 0) || group.indexOf(a) - group.indexOf(b))[0];
}

function replaceWord(text: string, from: string, to: string) {
  const pattern = new RegExp(`(?<![A-Za-z-])${from}(?![A-Za-z-])`, "i");
  return text.replace(pattern, (word) => (word[0] === word[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to));
}

function balanceVerbs(bullets: CheckedBullet[], issues: ResumeIssue[]) {
  const counts = new Map<string, number>();

  for (const bullet of bullets) {
    if (bullet.isHonor) {
      continue;
    }

    const verb = openingVerb(bullet.text);
    counts.set(verb, (counts.get(verb) ?? 0) + 1);
  }

  const seen = new Map<string, number>();
  const warned = new Set<string>();

  return bullets.map((bullet) => {
    if (bullet.isHonor) {
      return bullet;
    }

    const verb = openingVerb(bullet.text);
    const used = (seen.get(verb) ?? 0) + 1;

    if ((counts.get(verb) ?? 0) <= 2 || used <= 2) {
      seen.set(verb, used);
      return bullet;
    }

    const replacement = nextSynonym(verb, seen);

    if (!replacement) {
      seen.set(verb, used);
      if (!warned.has(verb)) {
        warned.add(verb);
        issues.push({
          check: "Opening verbs",
          action: "warning",
          message: `"${verb}" opens more than two bullets, and there is no same-meaning swap.`,
        });
      }
      return bullet;
    }

    seen.set(replacement, (seen.get(replacement) ?? 0) + 1);
    issues.push({
      check: "Opening verbs",
      action: "fixed",
      message: `Changed "${verb}" to "${replacement}" so the same opening verb is not used more than twice.`,
    });
    return { ...bullet, text: replaceOpening(bullet.text, replacement) };
  });
}

function fixTense(bullets: CheckedBullet[], issues: ResumeIssue[]) {
  return bullets.map((bullet) => {
    if (bullet.isCurrent || bullet.isHonor) {
      return bullet;
    }

    const verb = openingVerb(bullet.text);
    const past = pastOf[verb];

    if (!past) {
      return bullet;
    }

    issues.push({
      check: "Tense",
      action: "fixed",
      message: `Changed "${verb}" to "${past}" because this job is in the past.`,
    });
    return { ...bullet, text: replaceOpening(bullet.text, past) };
  });
}

function fixNumberStyle(text: string) {
  return text.replace(/(\d+(?:\.\d+)?)\s+percent\b/gi, "$1%");
}

function notableWords(text: string) {
  const words = new Set<string>();

  for (const token of text.match(/[A-Za-z]+(?:-[A-Za-z]+)*/g) ?? []) {
    if (token.includes("-")) {
      continue;
    }

    const word = token.toLowerCase();

    if (word.length >= 6 && !stopWords.has(word)) {
      words.add(word);
    }
  }

  return words;
}

function repeatedWords(bullets: CheckedBullet[], skillNames: string[], issues: ResumeIssue[]) {
  const counts = new Map<string, number>();
  const skills = new Set(skillNames.map((name) => name.toLowerCase()));

  for (const bullet of bullets) {
    for (const word of notableWords(bullet.text)) {
      if (skills.has(word)) {
        continue;
      }

      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }

  const seen = new Map<string, number>();
  const warned = new Set<string>();

  return bullets.map((bullet) => {
    let text = bullet.text;

    for (const word of notableWords(bullet.text)) {
      if (skills.has(word)) {
        continue;
      }

      const used = (seen.get(word) ?? 0) + 1;

      if ((counts.get(word) ?? 0) <= 2 || used <= 2) {
        seen.set(word, used);
        continue;
      }

      const replacement = nextSynonym(word, seen);
      const next = replacement ? replaceWord(text, word, replacement) : text;

      if (!replacement || next === text) {
        seen.set(word, used);
        if (!warned.has(word)) {
          warned.add(word);
          issues.push({
            check: "Repeated words",
            action: "warning",
            message: `"${word}" appears in ${counts.get(word)} bullets, and there is no same-meaning swap.`,
          });
        }
        continue;
      }

      seen.set(replacement, (seen.get(replacement) ?? 0) + 1);
      issues.push({
        check: "Repeated words",
        action: "fixed",
        message: `Changed "${word}" to "${replacement}" so the same word is not used more than twice.`,
      });
      text = next;
    }

    return text === bullet.text ? bullet : { ...bullet, text };
  });
}

function sameResult(bullets: CheckedBullet[], issues: ResumeIssue[]) {
  const seen = new Map<string, string>();

  for (const bullet of bullets) {
    if (bullet.isHonor) {
      continue;
    }

    const numbers = bullet.text.match(/~?\$?\d[\d,]*(?:\.\d+)?\s?[kKmMbB]?%?/g) ?? [];
    const outcome = bullet.text.toLowerCase().match(/\b(reduced|cut|increased|grew|saved|raised|decreased)\b/)?.[0] ?? "";

    for (const number of numbers) {
      const key = `${number.toLowerCase().replace(/[\s,]/g, "")}|${outcome}`;
      const previous = seen.get(key);

      if (previous && previous !== bullet.id && outcome) {
        issues.push({
          check: "Same result twice",
          action: "warning",
          message: `${number} with "${outcome}" appears in two bullets. If they are the same accomplishment, keep the higher-scoring one.`,
        });
      }

      seen.set(key, bullet.id);
    }
  }
}

function keywordBalance(text: string, names: string[], issues: ResumeIssue[]) {
  const hay = text.toLowerCase();

  for (const name of names) {
    const needle = name.trim().toLowerCase();

    if (needle.length < 2) {
      continue;
    }

    let count = 0;
    let from = 0;

    while (from < hay.length) {
      const at = hay.indexOf(needle, from);

      if (at < 0) {
        break;
      }

      count += 1;
      from = at + needle.length;
    }

    if (count >= 4) {
      issues.push({
        check: "Keyword balance",
        action: "warning",
        message: `"${name}" appears ${count} times. Each top must-have should appear 1–3 times.`,
      });
    }
  }
}

function mustHavesVisible(input: {
  summary: string;
  bullets: CheckedBullet[];
  skillsText: string;
  coveredMustNames: string[];
  softSkillNames: string[];
  issues: ResumeIssue[];
}) {
  const shown = `${input.summary}\n${input.bullets.map((bullet) => bullet.text).join("\n")}`.toLowerCase();
  const skills = input.skillsText.toLowerCase();
  const soft = new Set(input.softSkillNames.map((name) => name.trim().toLowerCase()));

  for (const name of input.coveredMustNames) {
    const needle = name.trim().toLowerCase();

    if (needle.length < 2 || soft.has(needle)) {
      continue;
    }

    if (!shown.includes(needle) && skills.includes(needle)) {
      input.issues.push({
        check: "Must-haves visible",
        action: "warning",
        message: `${name}: Listed, but not shown in a bullet.`,
      });
    }
  }
}

function variety(bullets: CheckedBullet[], issues: ResumeIssue[]) {
  const counts = new Map<string, number>();
  const counted = bullets.filter((bullet) => !bullet.isHonor && bullet.accomplishmentTypes[0]);

  for (const bullet of counted) {
    const type = bullet.accomplishmentTypes[0];
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }

  for (const [type, count] of counts) {
    if (counted.length > 0 && count > counted.length / 2) {
      issues.push({
        check: "Variety",
        action: "warning",
        message: `${type} is in more than half the bullets. A close-scoring bullet of another type would vary the resume.`,
      });
    }
  }
}

function problemEarly(bullets: CheckedBullet[], jobId: string, words: string, issues: ResumeIssue[]) {
  const group = bullets.filter((bullet) => bullet.jobId === jobId);
  const needles = words.toLowerCase().match(/[a-z][a-z0-9+.#-]{4,}/g) ?? [];

  if (group.length < 2 || needles.length === 0) {
    return bullets;
  }

  const matches = (text: string) => needles.some((word) => text.toLowerCase().includes(word));

  if (group.slice(0, 2).some((bullet) => matches(bullet.text))) {
    return bullets;
  }

  const candidate = group.find((bullet, index) => index >= 2 && !bullet.pinned && matches(bullet.text));

  if (!candidate) {
    issues.push({
      check: "Likely problem early",
      action: "warning",
      message: "None of the most recent job's top bullets match the top theme or the likely problem.",
    });
    return bullets;
  }

  const next = bullets.filter((bullet) => bullet.id !== candidate.id);
  const insertAt = next.findIndex((bullet) => bullet.jobId === jobId) + 1;
  next.splice(Math.max(insertAt, 0), 0, candidate);
  issues.push({
    check: "Likely problem early",
    action: "fixed",
    message: "Moved a bullet up so the most recent job answers the likely problem early. Pinned bullets stayed put.",
  });
  return next;
}

function yearsAndLevel(summary: string, jobs: { title: string; startDate: string | null; endDate: string | null; isCurrent: boolean }[], today: Date, issues: ResumeIssue[]) {
  const claimed = summary.match(/(\d+)\s*\+?\s+years/i);
  const span = careerYears(jobs, today);

  if (claimed && span !== null && Number(claimed[1]) > span + 0.5) {
    issues.push({
      check: "Claims backed by dates",
      action: "warning",
      message: `The summary says ${claimed[1]} years. The dates support about ${Math.floor(span)} years.`,
    });
  }

  const claimedLevel = levelWords(summary);
  const shown = jobs.map((job) => levelWords(job.title)).filter((level): level is number => level !== null);
  const highest = shown.length > 0 ? Math.max(...shown) : null;

  if (claimedLevel !== null && highest !== null && claimedLevel > highest) {
    issues.push({
      check: "Claims backed by dates",
      action: "warning",
      message: "The summary's level is above the highest level in the job titles.",
    });
  }
}

function bannedTerms(text: string, issues: ResumeIssue[]) {
  const hay = text.toLowerCase();

  for (const term of banned) {
    if (hay.includes(term)) {
      issues.push({
        check: "Banned terms",
        action: "warning",
        message: `"${term}" is on the banned list. It is flagged, not replaced.`,
      });
    }
  }
}

export function checkWholeResume(input: {
  bullets: CheckedBullet[];
  summary: string;
  skillsText: string;
  coveredMustNames: string[];
  topMustNames: string[];
  skillNames: string[];
  softSkillNames?: string[];
  focusWords: string;
  mostRecentJobId: string | null;
  jobs: { title: string; startDate: string | null; endDate: string | null; isCurrent: boolean }[];
  today: Date;
}) {
  const issues: ResumeIssue[] = [];
  let bullets = input.bullets.map((bullet) => ({ ...bullet, text: fixNumberStyle(bullet.text) }));
  const summary = fixNumberStyle(input.summary);

  if (summary !== input.summary || bullets.some((bullet, index) => bullet.text !== input.bullets[index]?.text)) {
    issues.push({
      check: "Number style",
      action: "fixed",
      message: "Wrote percents as 20% and left existing numbers unchanged.",
    });
  }

  bullets = fixTense(bullets, issues);
  const beforeSynonyms = new Map(bullets.map((bullet) => [bullet.id, bullet.text]));
  bullets = balanceVerbs(bullets, issues);
  bullets = repeatedWords(bullets, input.skillNames, issues);
  const synonymIds = bullets.filter((bullet) => bullet.text !== beforeSynonyms.get(bullet.id)).map((bullet) => bullet.id);

  if (input.mostRecentJobId) {
    bullets = problemEarly(bullets, input.mostRecentJobId, input.focusWords, issues);
  }

  sameResult(bullets, issues);
  keywordBalance(`${summary}\n${bullets.map((bullet) => bullet.text).join("\n")}\n${input.skillsText}`, input.topMustNames, issues);
  mustHavesVisible({
    summary,
    bullets,
    skillsText: input.skillsText,
    coveredMustNames: input.coveredMustNames,
    softSkillNames: input.softSkillNames ?? [],
    issues,
  });
  variety(bullets, issues);
  yearsAndLevel(summary, input.jobs, input.today, issues);
  bannedTerms(`${summary}\n${bullets.map((bullet) => bullet.text).join("\n")}`, issues);

  return { bullets, summary, issues, synonymIds };
}
