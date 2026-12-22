import { describe, expect, it } from "vitest";
import { keepNamedSkills } from "@/rules/brainstorm";

describe("keepNamedSkills", () => {
  it("keeps a skill only when the person's words quote it", () => {
    const kept = keepNamedSkills(
      [
        { name: "Figma", evidence: "I built the flows in Figma" },
        { name: "SQL", evidence: "I built the flows in Figma" },
        { name: "Research", evidence: "They asked for research" },
      ],
      ["I built the flows in Figma for the care team."],
    );

    expect(kept).toEqual([{ name: "Figma", evidence: "I built the flows in Figma" }]);
  });
});
