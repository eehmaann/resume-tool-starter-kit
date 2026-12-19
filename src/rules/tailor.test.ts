import { describe, expect, it } from "vitest";
import type { ProfileSkill } from "@/rules/job-profile";
import {
  atsMatch,
  bulletLimits,
  careerPatterns,
  chooseThree,
  combinedScore,
  creditShown,
  endedWithinTenYears,
  keepStrengths,
  newPostingPhrase,
  pickAndOrder,
  rankRoleSkills,
  readingAreas,
  reviewDecision,
  scoreOutOf100,
  fallbackSummary,
  limitSummaryResults,
  ensureResultSentence,
  keepValidSummary,
  noteNamesBullet,
  normalizeSummary,
  patternLabel,
  strengthLabel,
  summaryProblems,
  summarySentences,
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

  it("explains the score as five areas worth 20 points each", () => {
    const rows = readingAreas({
      fit: 4,
      strength: { score: 3, fix: "Move the strongest result up." },
      differentiation: 2,
      clarity: 5,
      skim: 3,
    });

    expect(rows.map((row) => row.points)).toEqual([16, 12, 8, 20, 12]);
    expect(rows.reduce((sum, row) => sum + row.points, 0)).toBe(scoreOutOf100([4, 3, 2, 5, 3]));
    expect(rows.find((row) => row.id === "strength")?.fix).toBe("Move the strongest result up.");
    expect(rows.find((row) => row.id === "clarity")?.fix).toBe("");
    expect(readingAreas({ fit: 4 })).toEqual([]);
  });

  it("keeps role-related skills and leaves the rest off the tailored resume", () => {
    const names = rankRoleSkills(
      ["Figma", "PHP", "Embroidery"],
      [skill("Figma", "must"), skill("PHP", "nice")],
      "Built the flow in Figma.",
    );

    expect(names).toEqual(["Figma", "PHP"]);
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

  it("requires the job title and one or two results", () => {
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
    ).toBe(false);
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

  it("does not split a numbered sentence or an initial", () => {
    expect(summarySentences("1. Product Designer with years of practice.")).toEqual(["1. Product Designer with years of practice."]);
    expect(summarySentences("U.S. teams adopted the system.")).toEqual(["U.S. teams adopted the system."]);
  });

  it("keeps a short strength name and shortens a bullet used as a name", () => {
    expect(strengthLabel("Research, systems, and mentoring")).toBe("Research, systems, and mentoring");
    expect(strengthLabel("Presented 3 options for handling import errors and convinced the team.")).toBe(
      "Presented 3 options for handling import errors",
    );
    expect(strengthLabel("Designed and shipped an agentic AI app for creating talks in one week.")).toBe(
      "Designed and shipped an agentic AI app",
    );
  });

  it("folds extra periods into three sentences", () => {
    const summary = normalizeSummary([
      "Product Designer with a record of this work.",
      "Research. Systems. Mentoring.",
      "The work cut setup time by 75%.",
    ]);

    expect(summarySentences(summary)).toHaveLength(3);
  });

  it("builds a three-sentence summary from the career pattern and a copied result", () => {
    const summary = fallbackSummary(
      "Product Designer",
      [
        "Presented 3 options for handling import errors and convinced the team.",
        "Designed the rebrand file so the team could review.",
        "Cut support tickets by 30% after the launch.",
      ],
      ["Cut support tickets by 30% after the launch."],
      ["Read AI"],
      { posting: "Product Designer for the platform", skills: ["Figma"] },
    );

    expect(summary).not.toMatch(/named next|same kind of work|the pattern through the career|through-line|with a record of|keeps coming back/i);
    expect(summarySentences(summary)[0]).toBe("Product Designer whose work centers on 3 options for handling import errors.");
    expect(summarySentences(summary)[1]).toMatch(/show up across the work/i);
    expect(summaryProblems(summary, ["Read AI"], [], {
      targetTitle: "Product Designer",
      strengthNames: [
        "3 options for handling import errors",
        "the rebrand file",
        "support tickets by 30%",
      ],
      posting: "Product Designer for the platform",
      skills: ["Figma"],
      sources: ["Cut support tickets by 30% after the launch."],
    })).toEqual([]);
  });

  it("turns a task into the pattern it shows", () => {
    expect(patternLabel("Research, systems, and mentoring")).toBe("Research, systems, and mentoring");
    expect(patternLabel("Presented 3 options for handling import errors and convinced the team.")).toBe(
      "3 options for handling import errors",
    );
    expect(patternLabel("Designed the rebrand file so the team could review.")).toBe("the rebrand file");
    expect(patternLabel("Designed and shipped an agentic AI app for creating talks in one week.")).toBe("an agentic AI app");
  });

  it("rejects a summary that gives directions", () => {
    const summary = [
      "Product Designer with the strengths named next.",
      "Redesign clinic onboarding, Cut setup time for new clinics, and Built a shared configuration model.",
      "A shared system cut setup time by 75%.",
    ].join(" ");

    expect(summaryProblems(summary, [], [], {
      targetTitle: "Product Designer",
      strengthNames: ["clinic onboarding", "setup time", "configuration model"],
    })).toEqual(expect.arrayContaining([
      "Say what the work is. Do not use a stock opening.",
      "Sentence 2 describes the pattern through the career, not a list of tasks.",
    ]));
  });

  it("keeps the first two results when a sentence has more", () => {
    const summary = [
      "Product Designer whose career keeps returning to the same kind of work.",
      "The pattern through the career is component libraries and mixed methods.",
      "A shared system cut setup time by 75%, support tickets by 30%, and onboarding by 2 weeks.",
    ].join(" ");
    const limited = limitSummaryResults(summary);

    expect(summarySentences(limited)[2]).toBe("A shared system cut setup time by 75%, support tickets by 30%.");
    expect(summaryProblems(limited, [], [], {
      targetTitle: "Product Designer",
      strengthNames: ["component libraries", "mixed methods"],
    })).not.toContain("Sentence 3 uses at most two results.");
  });

  it("accepts a plain form of the pattern in sentence 2", () => {
    const summary = [
      "Product Designer who ships tools other teams adopt.",
      "Framing problems from the root and enabling other people show up across the work.",
      "A shared system cut setup time by 75%.",
    ].join(" ");

    expect(summaryProblems(summary, [], [], {
      targetTitle: "Product Designer",
      strengthNames: ["Root-cause problem framing", "Team enablement"],
    }).filter((problem) => problem.startsWith("Sentence 2"))).toEqual([]);

    const research = [
      "Product Designer who ships tools other teams adopt.",
      "Mixed methods and component libraries show up across the work.",
      "A shared system cut setup time by 75%.",
    ].join(" ");

    expect(summaryProblems(research, [], [], {
      targetTitle: "Product Designer",
      strengthNames: ["Mixed-methods customer research", "component libraries"],
    }).filter((problem) => problem.startsWith("Sentence 2"))).toEqual([]);
  });

  it("does not reject sentence 2 for leaving out a pattern label", () => {
    const summary = [
      "Product Designer who ships tools other teams adopt.",
      "Component libraries show up across the work.",
      "A shared system cut setup time by 75%.",
    ].join(" ");

    expect(summaryProblems(summary, [], [], {
      targetTitle: "Product Designer",
      strengthNames: ["component libraries", "Team enablement"],
    }).some((problem) => problem.startsWith("Sentence 2 shows these patterns"))).toBe(false);
  });

  it("does not reject a summary for the skill names in the title and the patterns", () => {
    const summary = [
      "Product Designer who ships tools other teams adopt.",
      "AI-built products, research, and system building show up across the work.",
      "A shared system cut setup time by 75%.",
    ].join(" ");

    expect(summaryProblems(summary, [], [], {
      targetTitle: "Product Designer",
      skills: ["AI", "Product Design", "design", "research", "systems", "Figma", "fluency", "prototyping"],
      strengthNames: ["AI-built shipped products", "system building", "Root-cause problem framing"],
    }).includes("Use at most 3 skill names.")).toBe(false);
  });

  it("finds the bullet a score note is asking to move", () => {
    expect(noteNamesBullet(
      "Move the bulk tool onboarding bullet up as the lead.",
      "Architected the bulk tool onboarding feature for Software Risk Manager.",
    )).toBe(true);
    expect(noteNamesBullet(
      "Move the bulk tool onboarding bullet up as the lead.",
      "Facilitated cross-functional workshops that used service blueprints.",
    )).toBe(false);
  });

  it("does not require a general word such as fluency in sentence 2", () => {
    const summary = [
      "Product Designer who ships tools other teams adopt.",
      "Component libraries and mixed methods show up across the work.",
      "A shared system cut setup time by 75%.",
    ].join(" ");

    expect(summaryProblems(summary, [], [], {
      targetTitle: "Product Designer",
      strengthNames: ["component libraries", "fluency", "mixed methods"],
    })).toEqual([]);
  });

  it("rejects a summary that opens by describing the resume", () => {
    const summary = [
      "The kind of work this resume shows is hands-on design of AI-assisted products.",
      "Component libraries and mixed methods show up across the work.",
      "A shared system cut setup time by 75%.",
    ].join(" ");

    expect(summaryProblems(summary, [], [], {
      targetTitle: "Product Designer",
      strengthNames: ["component libraries", "mixed methods"],
    })).toContain("Say what the work is. Do not use a stock opening.");
  });

  it("does not cut a result sentence off at a dangling word", () => {
    const summary = [
      "Product Designer who ships tools other teams adopt.",
      "Component libraries and mixed methods show up across the work.",
      "Built a design system of 130 WCAG 2.2-compliant components that 3 products adopted in 12 weeks.",
    ].join(" ");
    const limited = limitSummaryResults(summary);

    expect(summarySentences(limited)[2]).not.toMatch(/\bthat\.$/);
    expect(summaryProblems(limited, [], [], {
      targetTitle: "Product Designer",
      strengthNames: ["component libraries", "mixed methods"],
    })).toContain("Sentence 3 uses at most two results.");
  });

  it("rejects a summary that narrates the career instead of stating the work", () => {
    const summary = [
      "Product Designer whose career runs from research to shipped tools.",
      "The through-line is component libraries and mixed methods.",
      "A shared system cut setup time by 75%.",
    ].join(" ");

    expect(summaryProblems(summary, [], [], {
      targetTitle: "Product Designer",
      strengthNames: ["component libraries", "mixed methods"],
    })).toContain("Say what the work is. Do not use a stock opening.");
  });

  it("keeps a new opening when the last sentence has no number", () => {
    const summary = [
      "Product Designer who ships tools other teams adopt.",
      "Component libraries and mixed methods show up across the work.",
      "The team adopted the system.",
    ].join(" ");
    const next = ensureResultSentence(summary, ["A shared system cut setup time by 75%."], []);

    expect(summarySentences(next)[0]).toBe("Product Designer who ships tools other teams adopt.");
    expect(summarySentences(next)[2]).toBe("A shared system cut setup time by 75%.");
    expect(summaryProblems(next, [], [], {
      targetTitle: "Product Designer",
      strengthNames: ["component libraries", "mixed methods"],
    })).not.toContain("Sentence 3 gives one or two results, with numbers copied from the master resume.");
  });

  it("does not treat a meeting ratio as a result", () => {
    expect(fallbackSummary(
      "Product Designer",
      ["Research, systems, and mentoring", "Clinic workflow design", "Shared configuration"],
      ["Mentored designers through workshops, 1:1s and weekly design reviews."],
      [],
    )).toBe("");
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
  it("drops a single accomplishment and a quote that is not in the bullet", () => {
    const kept = keepStrengths(
      [
        {
          name: "Design systems",
          kind: "pattern",
          fit: "Must-have",
          shownIn: "Fernway",
          evidence: [
            { bulletId: "b1", quote: "component library" },
            { bulletId: "b2", quote: "shared components" },
          ],
          skills: ["Figma"],
        },
        {
          name: "One launch",
          kind: "pattern",
          fit: "One bullet",
          shownIn: "Fernway",
          evidence: [{ bulletId: "b1", quote: "component library" }],
          skills: [],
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
      [
        { id: "b1", text: "Built a component library used by 12 designers." },
        { id: "b2", text: "Extended the shared components for clinic intake." },
      ],
    );

    expect(kept.map((item) => item.name)).toEqual(["Design systems"]);
  });

  it("picks patterns that cover different bullets and skips a single accomplishment", () => {
    const chosen = chooseThree([
      strength("Systems", "pattern", ["a", "b"]),
      strength("Research", "pattern", ["c"]),
      strength("Mentoring", "pattern", ["e", "f"]),
      strength("Same systems", "pattern", ["a", "b"]),
      strength("Revenue", "bullet", ["d"]),
    ]);

    expect(chosen.map((item) => item.name)).toEqual(["Systems", "Mentoring"]);
  });

  it("finds a pattern that shows up in more than one bullet", () => {
    const patterns = careerPatterns([
      { id: "a", company: "Fernway", text: "Built a component library used by 12 designers." },
      { id: "b", company: "Northwind", text: "Extended the component library for clinic intake." },
      { id: "c", company: "Fernway", text: "Cut support tickets by 30% after the launch." },
    ]);

    expect(patterns.every((item) => new Set(item.evidence.map((piece) => piece.bulletId)).size >= 2)).toBe(true);
    expect(patterns.some((item) => item.name.toLowerCase().includes("component"))).toBe(true);
    expect(patterns.some((item) => item.evidence.length === 1)).toBe(false);
  });

  it("does not treat a vague word as a strength", () => {
    const patterns = careerPatterns([
      { id: "a", company: "Fernway", text: "Built design fluency across the clinic team." },
      { id: "b", company: "Northwind", text: "Grew fluency with the research practice." },
    ]);
    const summary = fallbackSummary(
      "Product Designer",
      ["Fluency", "System building", "AI-built products"],
      ["Unified a siloed 7-person design team across 3 products."],
      [],
    );

    expect(patterns.every((item) => !/fluency/i.test(item.name))).toBe(true);
    expect(summary).not.toMatch(/fluency|same kind of work/i);
    expect(summarySentences(summary)[2]).toBe("Unified a siloed 7-person design team across 3 products.");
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
    expect(result.synonymIds).toEqual(["b2"]);
    expect(result.issues.some((issue) => issue.check === "Opening verbs" && issue.action === "fixed")).toBe(true);
  });

  it("does not treat a same-strength verb as a synonym", () => {
    const result = checkWholeResume({
      bullets: ["Designed one.", "Designed two.", "Designed three."].map((text, index) => wholeBullet(text, index)),
      summary: "",
      skillsText: "",
      coveredMustNames: [],
      topMustNames: [],
      skillNames: [],
      focusWords: "",
      mostRecentJobId: null,
      jobs: [],
      today,
    });

    expect(result.bullets.map((item) => item.text)).toEqual(["Designed one.", "Designed two.", "Designed three."]);
    expect(result.issues.some((issue) => issue.message.includes("no same-meaning swap"))).toBe(true);
  });

  it("swaps the third use of an opening verb for a same-meaning word", () => {
    const result = checkWholeResume({
      bullets: ["Cut one.", "Cut two.", "Cut three."].map((text, index) => wholeBullet(text, index)),
      summary: "",
      skillsText: "",
      coveredMustNames: [],
      topMustNames: [],
      skillNames: [],
      focusWords: "",
      mostRecentJobId: null,
      jobs: [],
      today,
    });

    expect(result.bullets.map((item) => item.text)).toEqual(["Cut one.", "Cut two.", "Reduced three."]);
  });

  it("swaps a repeated word and leaves a hyphenated word alone", () => {
    const result = checkWholeResume({
      bullets: [
        "Shipped the created portal for the first group.",
        "Shipped the created portal for the second group.",
        "Shipped the created portal for the third group.",
        "Shipped an AI-assisted coding aid.",
        "Reviewed an AI-assisted coding aid.",
        "Tested an AI-assisted coding aid.",
      ].map((text, index) => wholeBullet(text, index)),
      summary: "",
      skillsText: "",
      coveredMustNames: [],
      topMustNames: [],
      skillNames: [],
      focusWords: "",
      mostRecentJobId: null,
      jobs: [],
      today,
    });

    expect(result.bullets.map((item) => item.text)[2]).toBe("Shipped the built portal for the third group.");
    expect(result.bullets.slice(3).map((item) => item.text).every((text) => text.includes("AI-assisted"))).toBe(true);
    expect(result.issues.some((issue) => issue.message.includes('"assisted"'))).toBe(false);
  });
});

function wholeBullet(text: string, index: number) {
  return {
    id: `b${index}`,
    jobId: "job",
    text,
    isHonor: false,
    isCurrent: true,
    pinned: false,
    score: 10,
    accomplishmentTypes: [] as string[],
  };
}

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
