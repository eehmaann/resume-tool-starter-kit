import type { ProfileSkill } from "@/rules/job-profile";
import { skillNames } from "@/rules/tailor";

const languages = new Set([
  "english",
  "spanish",
  "french",
  "german",
  "mandarin",
  "chinese",
  "cantonese",
  "japanese",
  "korean",
  "portuguese",
  "italian",
  "arabic",
  "hindi",
  "russian",
  "vietnamese",
  "tagalog",
  "polish",
  "dutch",
  "greek",
  "hebrew",
  "turkish",
  "swedish",
  "norwegian",
  "danish",
  "finnish",
  "ukrainian",
  "american sign language",
  "asl",
]);

const softPhrases = new Set([
  "communication",
  "verbal communication",
  "written communication",
  "empathy",
  "customer empathy",
  "motivation",
  "self motivation",
  "collaboration",
  "teamwork",
  "team player",
  "leadership",
  "team leadership",
  "adaptability",
  "interpersonal",
  "active listening",
  "mentoring",
  "coaching",
  "work ethic",
  "time management",
  "conflict resolution",
]);

export function isSoftSkill(skill: { generic?: boolean; capability: string; examples?: string[] }) {
  if (skill.generic) {
    return true;
  }

  const name = normalizeSoft(skill.capability);

  if (!name) {
    return false;
  }

  if (languages.has(name) || softPhrases.has(name)) {
    return true;
  }

  return false;
}

export function applyAtsWording(input: {
  skills: ProfileSkill[];
  summary: string;
  bullets: { id: string; text: string }[];
  skillGroups: { category: string; names: string[] }[];
  educationText: string;
  masterText: string;
}) {
  let summary = input.summary;
  let bullets = input.bullets.map((bullet) => ({ ...bullet }));
  let skillGroups = input.skillGroups.map((group) => ({ ...group, names: [...group.names] }));

  for (const skill of input.skills) {
    if (isSoftSkill(skill)) {
      continue;
    }

    const capability = skill.capability.trim();

    if (capability.length < 2 || includesTerm(documentOf(summary, bullets, skillGroups, input.educationText), capability)) {
      continue;
    }

    for (const example of skill.examples) {
      const alternate = example.trim();

      if (!alternate.includes(" ") || !includesTerm(input.masterText, alternate)) {
        continue;
      }

      const placed = placeTermOnce(summary, bullets, alternate, capability);

      if (placed.summary !== summary || placed.bullets.some((bullet, index) => bullet.text !== bullets[index]?.text)) {
        summary = placed.summary;
        bullets = placed.bullets;
        break;
      }
    }
  }

  for (const skill of input.skills) {
    const pair = acronymPair(skill);

    if (!pair) {
      continue;
    }

    const text = documentOf(summary, bullets, skillGroups, input.educationText);
    const hasShort = includesTerm(text, pair.short);
    const hasLong = includesTerm(text, pair.long);

    if (hasShort === hasLong || (!includesTerm(input.masterText, pair.short) && !includesTerm(input.masterText, pair.long))) {
      continue;
    }

    const found = hasShort ? pair.short : pair.long;
    const combined = `${pair.long} (${pair.short})`;
    const inSkills = skillGroups.some((group) => group.names.some((name) => name.toLowerCase() === found.toLowerCase()));

    if (inSkills) {
      skillGroups = skillGroups.map((group) => ({
        ...group,
        names: group.names.map((name) => (name.toLowerCase() === found.toLowerCase() ? combined : name)),
      }));
      continue;
    }

    const placed = placeTermOnce(summary, bullets, found, combined);
    summary = placed.summary;
    bullets = placed.bullets;
  }

  for (const skill of evidencedSkills(input.skills)) {
    const name = termToPlace(skill, input.masterText);

    if (!name || includesTerm(documentOf(summary, bullets, skillGroups, input.educationText), name)) {
      continue;
    }

    if (skillGroups.reduce((sum, group) => sum + group.names.length, 0) >= 30) {
      break;
    }

    skillGroups = addSkill(skillGroups, name);
  }

  return { summary, bullets, skillGroups };
}

export function reachableMustHaves(skills: ProfileSkill[], masterText: string, tailoredText: string) {
  return skills.filter((skill) => {
    if (skill.requirement !== "must" || isSoftSkill(skill)) {
      return false;
    }

    const names = skillNames(skill).filter((name) => name.length >= 2);

    if (names.some((name) => includesTerm(tailoredText, name))) {
      return false;
    }

    return names.some((name) => includesTerm(masterText, name));
  });
}

function placeTermOnce(summary: string, bullets: { id: string; text: string }[], from: string, to: string) {
  const nextSummary = replaceFirstTerm(summary, from, to);

  if (nextSummary !== summary) {
    return { summary: nextSummary, bullets };
  }

  let placed = false;
  const nextBullets = bullets.map((bullet) => {
    if (placed) {
      return bullet;
    }

    const text = replaceFirstTerm(bullet.text, from, to);

    if (text === bullet.text) {
      return bullet;
    }

    placed = true;
    return { ...bullet, text };
  });

  return { summary, bullets: nextBullets };
}

function evidencedSkills(skills: ProfileSkill[]) {
  const musts = skills.filter((skill) => skill.requirement === "must");
  const soft = skills.filter((skill) => skill.requirement !== "must" && isSoftSkill(skill));
  return [...musts, ...soft];
}

function termToPlace(skill: ProfileSkill, masterText: string) {
  const capability = skill.capability.trim();
  const examples = skill.examples.map((example) => example.trim()).filter((example) => example.length >= 2);
  const capabilityKnown = capability.length >= 2 && includesTerm(masterText, capability);
  const knownExample = examples.find((example) => includesTerm(masterText, example));

  if (isSoftSkill(skill)) {
    return capabilityKnown || knownExample ? capability : null;
  }

  if (capabilityKnown) {
    return capability;
  }

  if (!knownExample) {
    return null;
  }

  if (knownExample.includes(" ") || isAcronym(knownExample) || isAcronym(capability)) {
    return capability;
  }

  return knownExample;
}

function acronymPair(skill: ProfileSkill) {
  const names = skillNames(skill);
  const short = names.find((name) => isAcronym(name));
  const long = names.filter((name) => name.includes(" ")).sort((a, b) => b.length - a.length)[0];

  if (!short || !long) {
    return null;
  }

  return { short, long };
}

function isAcronym(name: string) {
  return /^[A-Z]{2,6}$/.test(name.trim());
}

function addSkill(groups: { category: string; names: string[] }[], name: string) {
  if (groups.some((group) => group.names.some((item) => item.toLowerCase() === name.toLowerCase()))) {
    return groups;
  }

  if (groups.length === 0) {
    return [{ category: "Skills", names: [name] }];
  }

  return groups.map((group, index) => (index === groups.length - 1 ? { ...group, names: [...group.names, name] } : group));
}

function documentOf(
  summary: string,
  bullets: { text: string }[],
  groups: { names: string[] }[],
  educationText: string,
) {
  return [summary, ...bullets.map((bullet) => bullet.text), ...groups.flatMap((group) => group.names), educationText].join("\n");
}

function includesTerm(text: string, term: string) {
  return findTerm(text, term) >= 0;
}

function findTerm(text: string, term: string) {
  const needle = term.trim().toLowerCase();

  if (needle.length < 2) {
    return -1;
  }

  const hay = text.toLowerCase();
  let from = 0;

  while (from < hay.length) {
    const at = hay.indexOf(needle, from);

    if (at < 0) {
      return -1;
    }

    const before = at === 0 || !/[a-z0-9]/i.test(text[at - 1] ?? "");
    const afterAt = at + needle.length;
    const after = afterAt >= text.length || !/[a-z0-9]/i.test(text[afterAt] ?? "");

    if (before && after) {
      return at;
    }

    from = at + needle.length;
  }

  return -1;
}

function replaceFirstTerm(text: string, from: string, to: string) {
  const at = findTerm(text, from);

  if (at < 0) {
    return text;
  }

  return `${text.slice(0, at)}${to}${text.slice(at + from.trim().length)}`;
}

function normalizeSoft(name: string) {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\b(strong|excellent|proven|good|solid|skills|skill)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
