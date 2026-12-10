export const seniorityLevels = ["entry", "mid", "senior", "lead", "director", "executive"] as const;

export type SeniorityLevel = (typeof seniorityLevels)[number];
export type Requirement = "must" | "nice";

export type ProfileSkill = {
  capability: string;
  examples: string[];
  need: "any" | "all" | "preferred";
  qualifiers: string;
  requirement: Requirement;
  postingWords: string;
  generic: boolean;
  weight: number;
};

export type ProfileTheme = {
  work: string;
  accomplishmentTypes: string[];
  whoBenefits: string;
  requirement: Requirement;
  postingWords: string;
  inBothSections: boolean;
  weight: number;
};

export type ProfileLevel = {
  level: SeniorityLevel;
  evidence: string[];
  mixed: boolean;
  mixedNote: string;
};

export type LikelyProblem = {
  problem: string;
  types: string[];
  wording: string;
};

export type CompanyFact = {
  text: string;
  source: string;
  sourceTitle: string;
  date: string;
};

export type CompanyCandidate = {
  name: string;
  place: string;
  description: string;
};

export type SharedItem = {
  name: string;
  count: number;
  total: number;
  requirement: Requirement;
};

export type TargetProfile = {
  skills: SharedItem[];
  themes: SharedItem[];
  level: SeniorityLevel | "";
  levelNote: string;
  lessToGoOn: boolean;
};

type Weightable = {
  requirement: Requirement;
  generic?: boolean;
  inBothSections?: boolean;
};

export function assignWeights<T extends Weightable>(items: T[]) {
  return items.map((item, index) => {
    let weight = index === 0 ? 3 : index < 3 ? 2 : 1;

    if (item.requirement === "must") {
      weight += 1;
    }

    if (item.inBothSections) {
      weight += 1;
    }

    if (item.generic) {
      weight = 1;
    }

    return { ...item, weight };
  });
}

export function combineProfiles(
  profiles: { skills: ProfileSkill[]; themes: ProfileTheme[]; level: ProfileLevel | null }[],
): TargetProfile {
  return {
    skills: share(
      profiles.map((profile) =>
        profile.skills.map((skill) => ({ name: skill.capability, requirement: skill.requirement })),
      ),
    ),
    themes: share(profiles.map((profile) => profile.themes.map((theme) => ({ name: theme.work, requirement: theme.requirement })))),
    ...sharedLevel(profiles.flatMap((profile) => (profile.level ? [profile.level] : []))),
    lessToGoOn: false,
  };
}

export function likelyGaps(target: TargetProfile, resumeSkills: string[], bullets: string[]) {
  return target.skills
    .filter((skill) => skill.requirement === "must" && skill.count >= 2)
    .filter((skill) => !covered(skill.name, resumeSkills, bullets))
    .map((skill) => skill.name);
}

export function recurringGaps(missingLists: string[][]) {
  const counts = new Map<string, { label: string; count: number }>();

  for (const list of missingLists) {
    const seen = new Set<string>();

    for (const item of list) {
      const label = item.trim();
      const key = label.toLowerCase();

      if (!key || seen.has(key)) {
        continue;
      }

      seen.add(key);
      const current = counts.get(key);
      counts.set(key, { label, count: (current?.count ?? 0) + 1 });
    }
  }

  return [...counts.values()].filter((item) => item.count >= 2);
}

export function suggestMaster(
  postingText: string,
  masters: { id: string; name: string; skills: string[] }[],
) {
  const haystack = postingText.toLowerCase();
  let best: { id: string; name: string; score: number } | null = null;

  for (const master of masters) {
    const score = master.skills.filter((skill) => skill.trim() && haystack.includes(skill.trim().toLowerCase())).length;

    if (score > 0 && (!best || score > best.score)) {
      best = { id: master.id, name: master.name, score };
    }
  }

  return best;
}

export function covered(name: string, resumeSkills: string[], bullets: string[]) {
  const needle = name.trim().toLowerCase();

  if (needle.length < 2) {
    return false;
  }

  return [...resumeSkills, ...bullets].some((item) => item.toLowerCase().includes(needle));
}

export function keepFacts(facts: CompanyFact[], sources: { url: string; date: string }[]) {
  return facts.filter((fact) => {
    const source = sources.find((item) => normalizeUrl(item.url) === normalizeUrl(fact.source));
    const date = fact.date.trim();

    if (!fact.text.trim() || !source || !date) {
      return false;
    }

    const found = source.date.trim();
    return found === date || found.includes(date);
  });
}

function share(groups: { name: string; requirement: Requirement }[][]) {
  const total = groups.length;
  const items = new Map<string, SharedItem>();

  for (const group of groups) {
    const seen = new Set<string>();

    for (const item of group) {
      const name = item.name.trim();
      const key = name.toLowerCase();

      if (!key || seen.has(key)) {
        continue;
      }

      seen.add(key);
      const current = items.get(key);

      if (!current) {
        items.set(key, { name, count: 1, total, requirement: item.requirement });
      } else {
        current.count += 1;
        if (item.requirement === "must") {
          current.requirement = "must";
        }
      }
    }
  }

  return [...items.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function sharedLevel(levels: ProfileLevel[]) {
  const counts = new Map<SeniorityLevel, number>();

  for (const level of levels) {
    counts.set(level.level, (counts.get(level.level) ?? 0) + 1);
  }

  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const top = ranked[0];

  if (!top) {
    return { level: "" as const, levelNote: "The postings don't show a level." };
  }

  const mixed = ranked.filter((entry) => entry[1] === top[1]).length > 1;
  const evidence = levels.flatMap((level) => level.evidence).filter(Boolean).slice(0, 4);
  const note = mixed
    ? `The postings disagree on level. ${evidence.join(" ")}`
    : evidence.join(" ");

  return { level: mixed ? ("" as const) : top[0], levelNote: note.trim() };
}

function normalizeUrl(value: string) {
  try {
    const url = new URL(value.trim());
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return "";
  }
}
