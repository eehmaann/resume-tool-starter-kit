import type { MetricIssue } from "@/rules/metrics";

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
