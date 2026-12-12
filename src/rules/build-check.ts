import { accomplishmentCountIssues, countOutcomes } from "@/rules/accomplishment-count";
import { honorIssues } from "@/rules/honor";
import { checkMetrics, type MetricIssue, type NumberDecision } from "@/rules/metrics";

export type BulletStatus = "ready" | "review" | "kept as is";

export type BulletDecisions = {
  keptAsIs?: boolean;
  numbers?: NumberDecision[];
  outOfScaleAccepted?: boolean;
  repeat?: { otherId: string; choice: "different" };
};

export type BulletJudgment = {
  accomplishmentTypes: string[];
  duty: "stated" | "implied" | "missing";
  unclearTerm: string | null;
  sharedWorkUnclear: boolean;
  generic: boolean;
  genericNote: string | null;
  noNumberKind: "quantitative" | "qualitative" | "borderline" | "has-number";
  outOfScale: boolean;
  missingAccomplishment: boolean;
};

export type StoredCheck = {
  issues: MetricIssue[];
  status: BulletStatus;
  accomplishmentTypes: string[];
};

const KEPT: MetricIssue = {
  code: "kept",
  severity: "pass",
  message: "Kept as is.",
};

export function buildBulletCheck(input: {
  text: string;
  isHonor: boolean;
  confidential: boolean;
  judgment: BulletJudgment | null;
  decisions: BulletDecisions;
  modelNote: string | null;
}): StoredCheck {
  if (input.decisions.keptAsIs) {
    return { issues: [KEPT], status: "kept as is", accomplishmentTypes: [] };
  }

  if (input.isHonor) {
    const issues = honorIssues(input.text);
    return {
      issues,
      status: issues.some((issue) => issue.severity === "warning" || issue.severity === "rejected")
        ? "review"
        : "ready",
      accomplishmentTypes: issues.length === 0 ? ["Recognition"] : [],
    };
  }

  const issues: MetricIssue[] = [];
  const judgment = input.judgment;

  if (judgment?.missingAccomplishment) {
    issues.push({
      code: "missing-accomplishment",
      severity: "warning",
      message: "What would be different if you hadn't been there?",
    });
  }

  if (judgment?.duty === "missing") {
    issues.push({
      code: "missing-duty",
      severity: "warning",
      message: "What did you do to achieve this?",
    });
  }

  if (judgment?.sharedWorkUnclear) {
    issues.push({
      code: "unclear-part",
      severity: "warning",
      message: "What part did you do?",
    });
  }

  if (judgment?.unclearTerm) {
    issues.push({
      code: "unclear-term",
      severity: "warning",
      message: `What is ${judgment.unclearTerm}?`,
    });
  }

  if (judgment?.generic) {
    issues.push({
      code: "generic",
      severity: "warning",
      message: judgment.genericNote?.trim() || "What was this about, specifically?",
    });
  }

  const types = judgment?.accomplishmentTypes ?? [];
  issues.push(...accomplishmentCountIssues(countOutcomes(input.text)));
  issues.push(
    ...checkMetrics(input.text, {
      confidential: input.confidential,
      types,
      decisions: input.decisions.numbers,
      noNumberKind: judgment?.noNumberKind,
    }),
  );

  if (judgment?.outOfScale && !input.decisions.outOfScaleAccepted) {
    issues.push({
      code: "out-of-scale",
      severity: "warning",
      message: "That figure looks large for this role. Is it right?",
    });
  }

  if (!judgment && input.modelNote) {
    issues.push({
      code: "model",
      severity: "suggestion",
      message: input.modelNote,
    });
  }

  const status: BulletStatus = issues.some(
    (issue) => issue.severity === "warning" || issue.severity === "rejected",
  )
    ? "review"
    : "ready";

  return { issues, status, accomplishmentTypes: types };
}
