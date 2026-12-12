import { describe, expect, it } from "vitest";
import type { ProfileSkill } from "@/rules/job-profile";
import { coverFromEvidence, coveredPercent, keepTranslation, levelFromTitle, levelGap, lowerTier, mustHaveRows } from "@/rules/fit-check";

function skill(partial: Partial<ProfileSkill> & Pick<ProfileSkill, "capability" | "need" | "requirement">): ProfileSkill {
  return {
    examples: [],
    qualifiers: "",
    postingWords: "",
    generic: false,
    weight: 1,
    ...partial,
  };
}

describe("fit tier", () => {
  it("uses the lower of the missing count and the covered percentage", () => {
    expect(lowerTier(2, 80)).toBe("great");
    expect(lowerTier(3, 80)).toBe("good");
    expect(lowerTier(2, 79)).toBe("good");
    expect(lowerTier(2, 80)).toBe("great");
    expect(lowerTier(2, 59)).toBe("weaker");
    expect(lowerTier(2, 60)).toBe("good");
    expect(lowerTier(5, 60)).toBe("good");
    expect(lowerTier(6, 80)).toBe("weaker");
    expect(lowerTier(5, 50)).toBe("weaker");
    expect(coveredPercent(7, 10)).toBe(70);
    expect(coveredPercent(0, 0)).toBe(100);
  });
});

describe("level gap", () => {
  it("asks only when the role is two or more levels above recent work", () => {
    expect(levelFromTitle("Senior Product Designer")).toBe("senior");
    expect(levelFromTitle("Director of Design")).toBe("director");
    expect(levelFromTitle("Product Designer")).toBeNull();
    expect(levelGap("senior", "director")?.steps).toBe(2);
    expect(levelGap("senior", "lead")).toBeNull();
    expect(levelGap("director", "senior")).toBeNull();
    expect(levelGap("senior", "executive")?.steps).toBe(3);
    expect(levelGap(null, "director")).toBeNull();
  });
});

describe("must-haves", () => {
  it("covers any one example, and requires every example when all are needed", () => {
    const jobs = [
      {
        company: "Fernway Health",
        title: "Product Designer",
        context: "",
        position: 0,
        isCurrent: true,
        bullets: [{ text: "Built the Figma library for the care team.", position: 0, isHonor: false }],
      },
    ];
    const rows = mustHaveRows(
      [
        skill({ capability: "Design tool", need: "any", requirement: "must", examples: ["Sketch", "Figma"], weight: 3 }),
        skill({ capability: "SQL and Python", need: "all", requirement: "must", examples: ["SQL", "Python"], weight: 2 }),
      ],
      [],
      { skills: [], jobs },
    );

    expect(rows.find((row) => row.name === "Design tool")?.covered).toBe(true);
    expect(rows.find((row) => row.name === "Design tool")?.where).toBe("Fernway Health, bullet 1");
    expect(rows.find((row) => row.name === "SQL and Python")?.covered).toBe(false);
  });

  it("does not treat a job title's ordinary words as the audience the requirement names", () => {
    const rows = mustHaveRows(
      [
        skill({ capability: "Product/UX design on a B2B product", need: "any", requirement: "must" }),
        skill({ capability: "Self-motivation and enthusiasm for construction accounting", need: "any", requirement: "must" }),
      ],
      [],
      {
        skills: [],
        jobs: [
          {
            company: "Parcelpoint",
            title: "Staff Product Designer",
            context: "Security products sold to other companies.",
            position: 0,
            isCurrent: true,
            bullets: [{ text: "Designed the workflow for a security product used by enterprise teams.", position: 0, isHonor: false }],
          },
        ],
      },
    );

    expect(rows.find((row) => row.name.startsWith("Product"))?.covered).toBe(false);
    expect(rows.find((row) => row.name.startsWith("Self-motivation"))?.covered).toBe(false);
  });

  it("counts a setting when the quote shows that audience, even in different words", () => {
    const rows = coverFromEvidence(
      [{ name: "Product/UX design on a B2B product", weight: 1, covered: false, where: "Not in your master resume", postingWords: "", kind: "skill" }],
      [{ name: "Product/UX design on a B2B product", quote: "Security products sold to other companies" }],
      [{ company: "Parcelpoint", title: "Staff Product Designer", number: 1, text: "Designed the workflow for a security product used by enterprise teams." }],
      [],
      [{ company: "Parcelpoint", title: "Staff Product Designer", context: "Security products sold to other companies." }],
    );

    expect(rows[0]?.covered).toBe(true);
    expect(rows[0]?.where).toBe("Parcelpoint");
  });

  it("accepts a shown match only when the quote is in the resume", () => {
    const rows = coverFromEvidence(
      [{ name: "Customer empathy", weight: 1, covered: false, where: "Not in your master resume", postingWords: "", kind: "skill" }],
      [{ name: "Customer empathy", quote: "interviews with 5 sales teams" }],
      [{ company: "Black Duck", title: "Designer", number: 1, text: "Ran interviews with 5 sales teams." }],
      [],
    );

    expect(rows[0]?.covered).toBe(true);
    expect(rows[0]?.where).toBe("Black Duck, bullet 1");
    expect(
      coverFromEvidence(
        [{ name: "Customer empathy", weight: 1, covered: false, where: "Not in your master resume", postingWords: "", kind: "skill" }],
        [{ name: "Customer empathy", quote: "managed a team of 40" }],
        [{ company: "Black Duck", title: "Designer", number: 1, text: "Ran interviews with 5 sales teams." }],
        [],
      )[0]?.covered,
    ).toBe(false);
  });
});

describe("transferable wording", () => {
  it("keeps a translation that copies the number and does not strengthen the verb", () => {
    const source = "Helped the team ship a design system used by 12 designers.";

    expect(keepTranslation(source, "Helped coordinate a design system used by 12 designers.", "ship a design system used by 12 designers")).toBe(
      "Helped coordinate a design system used by 12 designers.",
    );
    expect(keepTranslation(source, "Led a design system used by 12 designers.", "ship a design system used by 12 designers")).toBeNull();
    expect(keepTranslation(source, "Helped coordinate a design system used by 20 designers.", "ship a design system used by 12 designers")).toBeNull();
    expect(keepTranslation(source, "Helped coordinate a design system.", "a sentence that is not in the bullet")).toBeNull();
  });
});
