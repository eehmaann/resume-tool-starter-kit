import { startsWithResultVerb } from "@/rules/accomplishment-count";
import { stripUngivenNumbers } from "@/rules/draft-numbers";
import { containsWording, type UploadInferred } from "@/rules/parse-resume";
import { wordingRepeats } from "@/rules/repeats";

const PURPOSE = /(?:,)?\s+(?:allowing|enabling|letting|so that|in order to)\b[\s\S]*$/i;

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

  const seenBullets: string[] = [];
  const seenEvidence = new Set<string>();

  for (const bullet of input.bullets) {
    const evidence = bullet.evidence.trim();
    const stripped = stripUngivenNumbers(bullet.text, [input.source]);

    if (!evidence || !containsWording(input.source, evidence) || stripped.removed.length > 0) {
      continue;
    }

    const text = stripped.text.trim();
    const key = text.toLowerCase();
    const evidenceKey = evidence.toLowerCase().replace(/\s+/g, " ");

    if (!text || seenEvidence.has(evidenceKey) || isTaskOnlyDraft(text) || seenBullets.some((kept) => wordingRepeats(kept, text) > 0)) {
      continue;
    }

    seenEvidence.add(evidenceKey);
    seenBullets.push(key);
    next += 1;
    items.push({
      id: `inferred-${next}`,
      kind: "bullet",
      content: text,
      evidence,
      strength: null,
      jobKey: null,
    });
  }

  return items;
}

function isTaskOnlyDraft(text: string) {
  const trimmed = text.trim();
  const body = trimmed.replace(PURPOSE, "").trim();

  if (startsWithResultVerb(body)) {
    return false;
  }

  if (body.length < trimmed.length) {
    return true;
  }

  const first = body.toLowerCase().match(/^[a-z][a-z'-]*/)?.[0] ?? "";
  return (first === "gave" || first === "granted") && /\b(permission|access|viewing)\b/i.test(trimmed);
}
