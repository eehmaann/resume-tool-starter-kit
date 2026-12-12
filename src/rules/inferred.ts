import { stripUngivenNumbers } from "@/rules/draft-numbers";
import { containsWording, type UploadInferred } from "@/rules/parse-resume";

const LEVEL = /^(junior|senior|lead|principal|staff|expert|advanced|intermediate|beginner|entry|mid)$/i;

export function acceptInferred(input: {
  source: string;
  namedSkills: string[];
  allowDrafts: boolean;
  skills: { name: string; evidence: string; strength: "strong" | "moderate"; kind?: "skill" | "setting" }[];
  bullets: { text: string; evidence: string }[];
}): UploadInferred[] {
  const named = new Set(input.namedSkills.map((skill) => skill.trim().toLowerCase()));
  const items: UploadInferred[] = [];
  let next = 0;

  for (const skill of input.skills) {
    const name = skill.name.trim();
    const evidence = skill.evidence.trim();

    if (!name || name.length > 80 || LEVEL.test(name) || named.has(name.toLowerCase())) {
      continue;
    }

    if (!containsWording(input.source, evidence)) {
      continue;
    }

    const setting = skill.kind === "setting";

    if (setting && containsWording(input.source, name)) {
      continue;
    }

    if (!setting && !name.includes(" ") && !containsWording(input.source, name)) {
      continue;
    }

    named.add(name.toLowerCase());
    next += 1;
    items.push({
      id: `inferred-${next}`,
      kind: "skill",
      content: name,
      evidence,
      strength: skill.strength,
      jobKey: null,
    });
  }

  if (!input.allowDrafts) {
    return items;
  }

  for (const bullet of input.bullets) {
    const evidence = bullet.evidence.trim();
    const stripped = stripUngivenNumbers(bullet.text, [input.source]);

    if (!evidence || !containsWording(input.source, evidence) || stripped.removed.length > 0) {
      continue;
    }

    if (!stripped.text) {
      continue;
    }

    next += 1;
    items.push({
      id: `inferred-${next}`,
      kind: "bullet",
      content: stripped.text,
      evidence,
      strength: null,
      jobKey: null,
    });
  }

  return items;
}
