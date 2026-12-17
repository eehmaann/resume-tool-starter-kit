import { stripUngivenNumbers } from "@/rules/draft-numbers";
import { verbIsStronger } from "@/rules/verb-strength";
import type { ResumeIssue } from "@/rules/whole-resume";

export function editWarnings(input: {
  summary: string;
  bullets: { source: string; text: string }[];
  sources: string[];
  issues: ResumeIssue[];
}) {
  const notes: { message: string; fix: string }[] = [];

  for (const number of stripUngivenNumbers(input.summary, input.sources).removed) {
    notes.push({ message: `${number} is not in the master resume. Your wording was kept.`, fix: "Summary" });
  }

  for (const bullet of input.bullets) {
    if (verbIsStronger(bullet.source, bullet.text)) {
      notes.push({
        message: `The opening verb is stronger than "${opening(bullet.source)}". Your wording was kept.`,
        fix: "Bullet",
      });
    }

    for (const number of stripUngivenNumbers(bullet.text, input.sources).removed) {
      notes.push({ message: `${number} is not in the master resume. Your wording was kept.`, fix: "Bullet" });
    }
  }

  const applied = new Set(["Opening verbs", "Repeated words"]);

  for (const issue of input.issues) {
    const kept = issue.action === "fixed" && !applied.has(issue.check);
    notes.push({
      message: kept ? `${issue.message} Your wording was kept.` : issue.message,
      fix: issue.check,
    });
  }

  return notes;
}

function opening(text: string) {
  return text.trim().split(/\s+/)[0] ?? "the original";
}
