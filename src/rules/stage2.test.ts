import { describe, expect, it } from "vitest";
import { buildBulletCheck, type BulletJudgment } from "./build-check";
import { accomplishmentCountIssues, countOutcomes } from "./accomplishment-count";
import { stripUngivenNumbers } from "./draft-numbers";
import { honorIssues } from "./honor";
import { applyTilde, checkMetrics } from "./metrics";

const savedMoney: BulletJudgment = {
  accomplishmentTypes: ["Decreasing"],
  duty: "missing",
  unclearTerm: null,
  sharedWorkUnclear: false,
  generic: false,
  genericNote: null,
  noNumberKind: "has-number",
  outOfScale: false,
  missingAccomplishment: false,
};

describe("Stage 2 examples", () => {
  it("asks what you did for a result with no duty", () => {
    const result = buildBulletCheck({
      text: "Saved $80K annually.",
      isHonor: false,
      confidential: false,
      judgment: savedMoney,
      decisions: {},
      modelNote: null,
    });

    expect(result.issues.some((issue) => issue.message === "What did you do to achieve this?")).toBe(
      true,
    );
  });

  it("rejects a reduction over 100%", () => {
    const issues = checkMetrics("Reduced costs by 150%");
    expect(issues.some((issue) => issue.code === "impossible" && issue.severity === "rejected")).toBe(
      true,
    );
    expect(issues.some((issue) => issue.code === "round")).toBe(false);
  });

  it("asks for a number when the accomplishment is quantitative and has none", () => {
    const issues = checkMetrics("Reduced support tickets");
    expect(issues.some((issue) => issue.code === "missing-number")).toBe(true);
  });

  it("passes a qualitative bullet with no number", () => {
    const issues = checkMetrics("Created an onboarding guide adopted by all new hires", {
      noNumberKind: "qualitative",
    });
    expect(issues.some((issue) => issue.code === "missing-number" || issue.code === "borderline-number")).toBe(
      false,
    );
  });

  it("warns when a count might help a borderline bullet", () => {
    const issues = checkMetrics("Improved the handoff between design and engineering", {
      noNumberKind: "borderline",
    });
    expect(issues.some((issue) => issue.code === "borderline-number")).toBe(true);
  });

  it("flags a time unit on the wrong verb", () => {
    const issues = checkMetrics("Improved design operations by 6 weeks");
    expect(issues.some((issue) => issue.code === "unit" && issue.message.includes("6 weeks"))).toBe(
      true,
    );
  });

  it("flags a decreasing type whose number went up", () => {
    const issues = checkMetrics("Raised costs from $90K to $100K", { types: ["Decreasing"] });
    expect(issues.some((issue) => issue.code === "direction")).toBe(true);
  });

  it("flags a percent that disagrees with the from-to figures", () => {
    const issues = checkMetrics("Cut costs 50%, from $100K to $90K");
    expect(issues.some((issue) => issue.code === "contradiction")).toBe(true);
  });

  it("asks once about a figure that is out of scale, then accepts the answer", () => {
    const first = buildBulletCheck({
      text: "Saved $10M in the first internship.",
      isHonor: false,
      confidential: false,
      judgment: { ...savedMoney, duty: "stated", outOfScale: true, accomplishmentTypes: ["Decreasing"] },
      decisions: {},
      modelNote: null,
    });
    expect(first.issues.some((issue) => issue.code === "out-of-scale")).toBe(true);

    const accepted = buildBulletCheck({
      text: "Saved $10M in the first internship.",
      isHonor: false,
      confidential: false,
      judgment: { ...savedMoney, duty: "stated", outOfScale: true },
      decisions: { outOfScaleAccepted: true },
      modelNote: null,
    });
    expect(accepted.issues.some((issue) => issue.code === "out-of-scale")).toBe(false);
  });

  it("treats a budget and a headcount as scope, so they skip the round-number question", () => {
    expect(checkMetrics("Managed a $2M budget").some((issue) => issue.code === "round")).toBe(false);
    expect(checkMetrics("Led 500 engineers").some((issue) => issue.code === "round")).toBe(false);
  });

  it("keeps a scope number from blocking a result in the same bullet", () => {
    const issues = checkMetrics("Led 500 engineers to migrate every product to one cloud platform");
    expect(issues.some((issue) => issue.code === "round")).toBe(false);
  });

  it("treats a ranking as a result, not scope", () => {
    const issues = checkMetrics("Top 3 of 40 agents for customer satisfaction");
    expect(issues.some((issue) => issue.code === "round" && issue.numberRaw?.includes("40"))).toBe(true);
  });

  it("asks how a volume compares with the team", () => {
    const issues = checkMetrics("Resolved 60 tickets a day");
    expect(issues.some((issue) => issue.code === "volume")).toBe(true);
  });

  it("does not ask about precise numbers", () => {
    expect(checkMetrics("Improved accuracy to 19.9%").some((issue) => issue.code === "round")).toBe(false);
    expect(checkMetrics("Coached 47 clients").some((issue) => issue.code === "round")).toBe(false);
    expect(checkMetrics("Saved $83,400").some((issue) => issue.code === "round")).toBe(false);
  });

  it("asks whether a round result is exact or an estimate", () => {
    const issues = checkMetrics("Reduced support costs by 20% across the EMEA team.");
    expect(issues.some((issue) => issue.code === "round" && issue.numberRaw === "20%")).toBe(true);
  });

  it("does not ask again about a number marked as an estimate", () => {
    expect(checkMetrics("Reduced support costs by ~20%.").some((issue) => issue.code === "round")).toBe(
      false,
    );
  });

  it("does not ask again after the person says a round number is exact", () => {
    const issues = checkMetrics("Reduced support costs by 20%.", {
      decisions: [{ raw: "20%", choice: "exact" }],
    });
    expect(issues.some((issue) => issue.code === "round")).toBe(false);
  });

  it("suggests a timeframe when a change has no period, and never blocks on it", () => {
    const issues = checkMetrics("Increased revenue 40%");
    const timeframe = issues.find((issue) => issue.code === "timeframe");
    expect(timeframe?.severity).toBe("suggestion");
  });

  it("skips the baseline suggestion when the job is confidential and offers a ratio instead", () => {
    const issues = checkMetrics("Saved $80K annually", { confidential: true });
    expect(issues.some((issue) => issue.code === "baseline")).toBe(false);
    expect(issues.some((issue) => issue.code === "confidential-figure")).toBe(true);
  });

  it("marks ~ on the number the person called an estimate", () => {
    expect(applyTilde("Reduced support costs by 20%.", "20%")).toBe("Reduced support costs by ~20%.");
  });
});

describe("accomplishment counts", () => {
  it("passes one or two, warns at three, and rejects four or more", () => {
    expect(accomplishmentCountIssues(2)).toEqual([]);
    expect(accomplishmentCountIssues(3)[0]?.severity).toBe("warning");
    expect(accomplishmentCountIssues(4)[0]?.severity).toBe("rejected");
  });

  it("counts stated results and treats a method clause as the duty", () => {
    expect(countOutcomes("Simplified a deal-blocking, manual, legacy workflow by architecting bulk tool onboarding.")).toBe(1);
    expect(countOutcomes("Cut setup time by 75% by building a shared configuration model.")).toBe(1);
    expect(countOutcomes("Cut setup time by 75% by building a shared model and launching a pilot.")).toBe(1);
    expect(countOutcomes("Created a WCAG-compliant design system, cutting design operations time by 6 weeks.")).toBe(1);
    expect(countOutcomes("Redesigned intake using a shared configuration model.")).toBe(1);
    expect(countOutcomes("Built the portal, adopted by 40 teams, and cut setup time by 75%.")).toBe(2);
    expect(countOutcomes("Cut support tickets by 30%, saved $80K, and reduced churn by 10%.")).toBe(3);
  });
});

describe("honors", () => {
  it("only asks who gave an honor when the giver is missing", () => {
    expect(honorIssues("Named Employee of the Year by the directors")).toEqual([]);
    expect(honorIssues("Employee of the Year")[0]?.code).toBe("honor-giver");
  });
});

describe("draft numbers", () => {
  it("keeps a number the person gave and drops one they did not", () => {
    const result = stripUngivenNumbers(
      "Designed visit summaries, cutting note-writing time by ~10 minutes and raising satisfaction 25%.",
      ["I heard about 10 minutes a visit, roughly."],
    );

    expect(result.text).toContain("~10");
    expect(result.text).not.toContain("25");
    expect(result.removed).toContain("25%");
  });
});

describe("kept decisions", () => {
  it("does not repeat questions after the person keeps the bullet", () => {
    const result = buildBulletCheck({
      text: "Saved $80K annually.",
      isHonor: false,
      confidential: false,
      judgment: savedMoney,
      decisions: { keptAsIs: true },
      modelNote: null,
    });

    expect(result.status).toBe("kept as is");
    expect(result.issues.map((issue) => issue.message)).toEqual(["Kept as is."]);
  });
});
