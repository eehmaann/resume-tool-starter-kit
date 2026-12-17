import { describe, expect, it } from "vitest";
import { applyAtsWording, isSoftSkill, reachableMustHaves } from "@/rules/ats-terms";
import type { ProfileSkill } from "@/rules/job-profile";
import { reviewDecision } from "@/rules/tailor";
import { checkWholeResume } from "@/rules/whole-resume";

describe("ats wording", () => {
  it("uses the posting's phrase when the master resume shows the other name", () => {
    const result = applyAtsWording({
      skills: [skill("user research", "must", ["UX research"])],
      summary: "",
      bullets: [{ id: "b1", text: "Led UX research with 5 customers." }],
      skillGroups: [{ category: "Skills", names: ["Figma"] }],
      educationText: "",
      masterText: "Led UX research with 5 customers.",
    });

    expect(result.bullets[0]?.text).toBe("Led user research with 5 customers.");
  });

  it("does not rename a tool the master resume does not name", () => {
    const result = applyAtsWording({
      skills: [skill("Figma", "must", ["Penpot"])],
      summary: "",
      bullets: [{ id: "b1", text: "Prototyped in Penpot." }],
      skillGroups: [],
      educationText: "",
      masterText: "Prototyped in Penpot.",
    });

    expect(result.bullets[0]?.text).toBe("Prototyped in Penpot.");
    expect(result.skillGroups.flatMap((group) => group.names)).not.toContain("Figma");
  });

  it("puts an evidenced soft skill in the skills list", () => {
    const result = applyAtsWording({
      skills: [skill("Customer empathy", "must", [], true)],
      summary: "",
      bullets: [{ id: "b1", text: "Interviewed customers about the workflow." }],
      skillGroups: [{ category: "Skills", names: ["Figma"] }],
      educationText: "",
      masterText: "Skills: Customer empathy",
    });

    expect(result.bullets[0]?.text).toBe("Interviewed customers about the workflow.");
    expect(result.skillGroups.flatMap((group) => group.names)).toContain("Customer empathy");
  });

  it("leaves out a soft skill the master resume does not show", () => {
    const result = applyAtsWording({
      skills: [skill("Self-motivation", "must", [], true)],
      summary: "",
      bullets: [],
      skillGroups: [],
      educationText: "",
      masterText: "Designed the workflow.",
    });

    expect(result.skillGroups.flatMap((group) => group.names)).not.toContain("Self-motivation");
  });

  it("spells an acronym and its full name once", () => {
    const result = applyAtsWording({
      skills: [skill("Search engine optimization", "must", ["SEO"])],
      summary: "",
      bullets: [],
      skillGroups: [{ category: "Skills", names: ["SEO"] }],
      educationText: "",
      masterText: "SEO",
    });

    expect(result.skillGroups[0]?.names).toEqual(["Search engine optimization (SEO)"]);
  });

  it("treats a spoken language as a soft skill", () => {
    expect(isSoftSkill(skill("Spanish", "nice"))).toBe(true);
    expect(isSoftSkill(skill("Figma", "must"))).toBe(false);
  });
});

describe("ats review", () => {
  it("keeps reviewing while a must-have from the master resume is still missing", () => {
    expect(reviewDecision({ round: 1, areas: [4, 4, 4, 4, 4], previousTotal: null, total: 80, atsPercent: 40, reachable: true })).toBe("revise");
    expect(reviewDecision({ round: 3, areas: [4, 4, 4, 4, 4], previousTotal: 80, total: 80, atsPercent: 40, reachable: true })).toBe("stop");
    expect(reachableMustHaves([skill("SQL", "must")], "Used SQL.", "No database work.").map((item) => item.capability)).toEqual(["SQL"]);
    expect(reachableMustHaves([skill("SQL", "must")], "No database work.", "No database work.")).toHaveLength(0);
  });
});

describe("soft skills in the whole-resume check", () => {
  it("does not ask for a bullet when a soft skill is only in the skills list", () => {
    const result = checkWholeResume({
      bullets: [wholeBullet("Designed the workflow.")],
      summary: "",
      skillsText: "Customer empathy, Figma",
      coveredMustNames: ["Customer empathy", "Figma"],
      softSkillNames: ["Customer empathy"],
      topMustNames: [],
      skillNames: [],
      focusWords: "",
      mostRecentJobId: null,
      jobs: [],
      today: new Date("2026-12-13T00:00:00Z"),
    });

    expect(result.issues.map((issue) => issue.message)).toEqual(["Figma: Listed, but not shown in a bullet."]);
  });
});

function skill(capability: string, requirement: "must" | "nice", examples: string[] = [], generic = false): ProfileSkill {
  return {
    capability,
    examples,
    need: "any",
    qualifiers: "",
    requirement,
    postingWords: capability,
    generic,
    weight: 1,
  };
}

function wholeBullet(text: string) {
  return {
    id: "b1",
    jobId: "job",
    text,
    isHonor: false,
    isCurrent: true,
    pinned: false,
    score: 1,
    accomplishmentTypes: [] as string[],
  };
}
