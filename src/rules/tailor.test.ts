import { describe, expect, it } from "vitest";
import type { ProfileSkill } from "@/rules/job-profile";
import {
  atsMatch,
  bulletLimits,
  chooseThree,
  combinedScore,
  creditShown,
  endedWithinTenYears,
  keepStrengths,
  newPostingPhrase,
  pickAndOrder,
  reviewDecision,
  scoreOutOf100,
  keepValidSummary,
  summaryProblems,
  type SourceBullet,
  type SourceJob,
} from "@/rules/tailor";
import { checkWholeResume } from "@/rules/whole-resume";

const today = new Date(Date.UTC(2026, 11, 10));

function job(partial: Partial<SourceJob> & Pick<SourceJob, "id">): SourceJob {
  return {
    company: "Northgate",
    title: "Designer",
    startDate: "2020-01-01",
    endDate: "2024-01-01",
    isCurrent: false,
    kind: "job",
    hasExternalClient: false,
    ...partial,
  };
}

function bullet(partial: Partial<SourceBullet> & Pick<SourceBullet, "id" | "jobId" | "text">): SourceBullet {
  return {
    isHonor: false,
    status: "ready",
    accomplishmentTypes: [],
    estimated: false,
    ...partial,
  };
}

function skill(capability: string, requirement: "must" | "nice", examples: string[] = []): ProfileSkill {
  return {
    capability,
    examples,
    need: "any",
    qualifiers: "",
    requirement,
    postingWords: "",
    generic: false,
    weight: 1,
  };
}

describe("10-year window", () => {
  it("includes a job that ended on the cutoff day and drops one that ended the day before", () => {
    expect(endedWithinTenYears({ endDate: "2016-12-10", isCurrent: false }, today)).toBe(true);
    expect(endedWithinTenYears({ endDate: "2016-12-09", isCurrent: false }, today)).toBe(false);
    expect(endedWithinTenYears({ endDate: "2001-01-01", isCurrent: true }, today)).toBe(true);
    expect(endedWithinTenYears({ endDate: null, isCurrent: false }, today)).toBe(false);
  });

  it("never picks a job that ended more than 10 years ago", () => {
    const jobs = [
      job({ id: "old", endDate: "2010-01-01", startDate: "2008-01-01" }),
      job({ id: "recent", endDate: null, isCurrent: true, startDate: "2022-01-01" }),
    ];
    const bullets = [
      bullet({ id: "a", jobId: "old", text: "Shipped a design system used by 12 designers." }),
      bullet({ id: "b", jobId: "recent", text: "Cut review time by 20%." }),
    ];
    const picked = pickAndOrder({
      jobs,
      bullets,
      relevance: new Map([
        ["a", { relevance: 100, reason: "Old match" }],
        ["b", { relevance: 40, reason: "Recent match" }],
      ]),
      today,
    });

    expect(picked.map((item) => item.id)).toEqual(["recent"]);
    expect(picked[0]?.bullets.map((item) => item.text)).toEqual(["Cut review time by 20%."]);
  });
});

describe("bullet limits and score", () => {
  it("gives 5 bullets to the more relevant overlapping job and 3 to the other", () => {
    const jobs = [
      job({ id: "design", isCurrent: true, endDate: null, startDate: "2024-01-01" }),
      job({ id: "research", isCurrent: true, endDate: null, startDate: "2023-01-01" }),
    ];
    const limits = bulletLimits(jobs, new Map([["design", 40], ["research", 200]]), today);

    expect(limits.get("research")).toBe(5);
    expect(limits.get("design")).toBe(3);
  });

  it("weights relevance at 60 percent and strength at 40 percent", () => {
    expect(combinedScore(100, 50)).toBe(80);
    expect(combinedScore(0, 100)).toBe(40);
  });

  it("keeps at most 5 bullets on the lead job, highest score first", () => {
    const jobs = [job({ id: "one", isCurrent: true, endDate: null })];
    const bullets = Array.from({ length: 6 }, (_, index) =>
      bullet({
        id: `b${index}`,
        jobId: "one",
        text: `Improved the flow by ${index + 1}%.`,
        accomplishmentTypes: [`Type ${index}`],
      }),
    );
    const relevance = new Map(bullets.map((item, index) => [item.id, { relevance: index * 10, reason: "Ranked" }]));
    const picked = pickAndOrder({ jobs, bullets, relevance, today });

    expect(picked[0]?.bullets).toHaveLength(5);
    expect(picked[0]?.bullets[0]?.id).toBe("b5");
    expect(picked[0]?.bullets.some((item) => item.id === "b0")).toBe(false);
  });
});

describe("review loop", () => {
  it("stops at 3 rounds, when every area passes, or when a round does not improve", () => {
    expect(reviewDecision({ round: 1, areas: [4, 4, 4, 4, 4], previousTotal: null, total: 80 })).toBe("stop");
    expect(reviewDecision({ round: 1, areas: [3, 4, 4, 4, 4], previousTotal: null, total: 76 })).toBe("revise");
    expect(reviewDecision({ round: 2, areas: [3, 4, 4, 4, 4], previousTotal: 76, total: 76 })).toBe("stop");
    expect(reviewDecision({ round: 2, areas: [3, 4, 4, 4, 5], previousTotal: 76, total: 80 })).toBe("revise");
    expect(reviewDecision({ round: 3, areas: [3, 4, 4, 4, 5], previousTotal: 76, total: 90 })).toBe("stop");
    expect(scoreOutOf100([5, 5, 5, 5, 5])).toBe(100);
    expect(scoreOutOf100([3, 4, 4, 4, 4])).toBe(76);
  });
});

describe("ats and posting phrases", () => {
  it("counts exact must-have names and lists the ones that are missing", () => {
    const match = atsMatch("Figma and usability testing", [
      skill("Figma", "must"),
      skill("SQL", "must"),
      skill("Prototyping", "nice"),
    ]);

    expect(match.percent).toBe(50);
    expect(match.mustFound).toBe(1);
    expect(match.niceFound).toBe(0);
    expect(match.missing).toEqual(["SQL"]);
  });

  it("rejects a 3-word posting phrase that was not already in the bullet", () => {
    const posting = "Own the design system for growth";
    expect(newPostingPhrase("Built a component library.", "Own the design system for the team.", posting, ["Figma"])).toBe(
      "own the design",
    );
    expect(newPostingPhrase("Own the design system already.", "Own the design system already.", posting, [])).toBeNull();
  });
});

describe("summary rules", () => {
  it("rejects one sentence that names an employer and misses the identity", () => {
    const problems = summaryProblems(
      "At Black Duck, architected bulk tool onboarding that unlocked $3M in new revenue.",
      ["Black Duck"],
      ["Product designer"],
    );

    expect(problems.some((problem) => problem.includes("3 sentences"))).toBe(true);
    expect(problems.some((problem) => problem.includes("Black Duck"))).toBe(true);
  });

  it("accepts three sentences that lead with the work and skip the employer", () => {
    const summary = [
      "Product designer who turns complex workflows into tools teams can use.",
      "Research with sales teams and customers changed what shipped next.",
      "A design system cut build time for 12 designers.",
    ].join(" ");

    expect(summaryProblems(summary, ["Black Duck"], ["Product designer"])).toEqual([]);
  });

  it("rejects three sentences that miss the job title", () => {
    const summary = [
      "Architected bulk tool onboarding that unlocked $3M in new revenue.",
      "Research with sales teams changed the roadmap.",
      "A design system cut build time for 12 designers.",
    ].join(" ");

    expect(summaryProblems(summary, [], ["Product designer"]).some((problem) => problem.includes("aiming at"))).toBe(true);
  });

  it("requires the job title, the three strengths, and one or two results", () => {
    const summary = [
      "Product Designer with 10+ years designing enterprise tools.",
      "Research, systems, and mentoring are the strengths that fit this role.",
      "The work cut setup time by 75% and unlocked $2.1M.",
    ].join(" ");
    const extra = {
      targetTitle: "Product Designer",
      strengthNames: ["Research", "systems", "mentoring"],
      posting: "Product Designer for the platform team",
      sources: ["Designed clinic tools."],
    };

    expect(summaryProblems(summary, ["Black Duck"], [], extra)).toEqual([]);
    expect(
      summaryProblems(summary.replace("Product Designer", "Designer"), ["Black Duck"], [], extra).some((problem) => problem.includes("Product Designer")),
    ).toBe(true);
    expect(
      summaryProblems(summary.replace("mentoring", "coaching"), ["Black Duck"], [], extra).some((problem) => problem.includes("mentoring")),
    ).toBe(true);
    expect(
      summaryProblems(
        summary.replace("The work cut setup time by 75% and unlocked $2.1M.", "The work made the tools easier to use."),
        ["Black Duck"],
        [],
        extra,
      ).some((problem) => problem.includes("one or two")),
    ).toBe(true);
    expect(
      summaryProblems(
        summary.replace("unlocked $2.1M.", "unlocked $2.1M and saved 6 weeks."),
        ["Black Duck"],
        [],
        extra,
      ).some((problem) => problem.includes("at most two")),
    ).toBe(true);
  });

  it("does not treat the job title as a phrase copied from the posting", () => {
    const summary = [
      "Senior Product Designer with 10+ years designing enterprise tools.",
      "Research, systems, and mentoring are the strengths that fit this role.",
      "The work cut setup time by 75%.",
    ].join(" ");

    expect(
      summaryProblems(summary, [], [], {
        targetTitle: "Senior Product Designer",
        strengthNames: ["Research", "systems", "mentoring"],
        posting: "Senior Product Designer to own the research practice",
        sources: ["Designed clinic tools."],
      }),
    ).toEqual([]);
  });

  it("keeps the earlier summary when a revision breaks the rules", () => {
    const valid = [
      "Product designer who turns complex workflows into tools teams can use.",
      "Research with sales teams and customers changed what shipped next.",
      "A design system cut build time for 12 designers.",
    ].join(" ");

    expect(keepValidSummary(valid, "At Black Duck, architected onboarding that unlocked $3M.", ["Black Duck"], ["Product designer"])).toBe(valid);
  });
});

describe("shown skills", () => {
  it("counts a must-have when the resume quotes the work, not only the posting phrase", () => {
    const match = creditShown(atsMatch("Designed enterprise workflows.", [skill("Product/UX design on a B2B product", "must")]), [
      { name: "Product/UX design on a B2B product", quote: "Designed enterprise workflows" },
    ], "Designed enterprise workflows.");

    expect(match.percent).toBe(100);
    expect(match.missing).toEqual([]);
  });
});

describe("strengths", () => {
  it("drops a strength whose evidence is not a quote from the bullet", () => {
    const kept = keepStrengths(
      [
        {
          name: "Design systems",
          kind: "pattern",
          fit: "Must-have",
          shownIn: "Fernway",
          evidence: [{ bulletId: "b1", quote: "component library" }],
          skills: ["Figma"],
        },
        {
          name: "Invented",
          kind: "bullet",
          fit: "Missing",
          shownIn: "Nowhere",
          evidence: [{ bulletId: "b1", quote: "managed a team of 40" }],
          skills: [],
        },
      ],
      [{ id: "b1", text: "Built a component library used by 12 designers." }],
    );

    expect(kept.map((item) => item.name)).toEqual(["Design systems"]);
  });

  it("picks 3 strengths and prefers patterns that cover different bullets", () => {
    const chosen = chooseThree([
      strength("Systems", "pattern", ["a", "b"]),
      strength("Research", "pattern", ["c"]),
      strength("Same systems", "pattern", ["a", "b"]),
      strength("Revenue", "bullet", ["d"]),
    ]);

    expect(chosen.map((item) => item.name)).toEqual(["Systems", "Research", "Revenue"]);
  });
});

describe("whole resume", () => {
  it("swaps the third use of an opening verb for a same-rank synonym", () => {
    const result = checkWholeResume({
      bullets: ["Led one.", "Led two.", "Led three."].map((text, index) => ({
        id: `b${index}`,
        jobId: "job",
        text,
        isHonor: false,
        isCurrent: true,
        pinned: false,
        score: 10,
        accomplishmentTypes: [],
      })),
      summary: "Designer who leads product work.",
      skillsText: "",
      coveredMustNames: [],
      topMustNames: [],
      skillNames: [],
      focusWords: "",
      mostRecentJobId: null,
      jobs: [],
      today,
    });

    expect(result.bullets.map((item) => item.text)[2]).toBe("Managed three.");
    expect(result.issues.some((issue) => issue.check === "Opening verbs" && issue.action === "fixed")).toBe(true);
  });
});

function strength(name: string, kind: "pattern" | "bullet", ids: string[]) {
  return {
    name,
    kind,
    fit: "Fits",
    shownIn: "Work",
    evidence: ids.map((bulletId) => ({ bulletId, quote: "quote" })),
    skills: [],
  };
}
