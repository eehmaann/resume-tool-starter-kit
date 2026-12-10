import type { MetricIssue } from "@/rules/metrics";

export function honorIssues(text: string): MetricIssue[] {
  if (/\b(by|from)\s+[A-Za-z]/.test(text)) {
    return [];
  }

  return [
    {
      code: "honor-giver",
      severity: "warning",
      message: "Who gave this honor?",
    },
  ];
}
