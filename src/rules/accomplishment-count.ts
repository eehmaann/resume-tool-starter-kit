import type { MetricIssue } from "@/rules/metrics";

const RESULT_VERBS = new Set([
  "accelerated",
  "automated",
  "avoided",
  "boosted",
  "brought",
  "built",
  "closed",
  "coached",
  "completed",
  "consolidated",
  "contributed",
  "created",
  "cut",
  "decreased",
  "defined",
  "delivered",
  "designed",
  "developed",
  "directed",
  "discovered",
  "doubled",
  "dropped",
  "drove",
  "eliminated",
  "established",
  "finished",
  "grew",
  "halved",
  "headed",
  "helped",
  "improved",
  "increased",
  "introduced",
  "kept",
  "launched",
  "led",
  "lowered",
  "made",
  "managed",
  "mentored",
  "migrated",
  "negotiated",
  "owned",
  "raised",
  "ran",
  "rebuilt",
  "recovered",
  "reduced",
  "reframed",
  "removed",
  "replaced",
  "researched",
  "restored",
  "saved",
  "shipped",
  "shortened",
  "simplified",
  "sped",
  "streamlined",
  "supervised",
  "supported",
  "trained",
  "tripled",
  "turned",
  "uncovered",
  "unified",
  "unlocked",
  "won",
  "wrote",
]);

export function startsWithResultVerb(text: string) {
  const first = text.trim().toLowerCase().match(/[a-z][a-z'-]*/)?.[0] ?? "";
  return RESULT_VERBS.has(first);
}

export function countOutcomes(text: string) {
  const body = withoutDutyClauses(text);
  let count = 0;

  for (const clause of body.split(/(?:,\s+and\s+|,\s+|\s+and\s+)/i)) {
    const first = clause.trim().toLowerCase().match(/[a-z][a-z'-]*/)?.[0] ?? "";

    if (RESULT_VERBS.has(first)) {
      count += 1;
    }
  }

  if (count === 0 && /[a-z]/i.test(body)) {
    return 1;
  }

  return count;
}

function withoutDutyClauses(text: string) {
  const verb = [...RESULT_VERBS].join("|");
  const pattern = new RegExp(
    `\\b(?:by|through|using|with)\\s+(?!~?\\$?\\d)(?:(?!\\s+and\\s+(?:${verb})\\b)[^,.;])+`,
    "gi",
  );

  return text.replace(pattern, " ");
}

export function accomplishmentCountIssues(count: number): MetricIssue[] {
  if (count >= 4) {
    return [
      {
        code: "too-many",
        severity: "rejected",
        message: `This bullet has ${count} accomplishments. Split it so each bullet stays to one or two.`,
      },
    ];
  }

  if (count === 3) {
    return [
      {
        code: "too-many",
        severity: "warning",
        message: "This bullet has 3 accomplishments. Consider splitting it.",
      },
    ];
  }

  return [];
}
