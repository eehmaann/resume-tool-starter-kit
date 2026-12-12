import { describe, expect, it } from "vitest";
import { acceptInferred } from "@/rules/inferred";

const source = "Designed the workflow for a security product used by enterprise teams.";

describe("inferred settings", () => {
  it("keeps a setting the quote shows, even when the posting's word is not in the text", () => {
    const items = acceptInferred({
      source,
      namedSkills: [],
      allowDrafts: false,
      skills: [
        {
          name: "B2B",
          evidence: "security product used by enterprise teams",
          strength: "strong",
          kind: "setting",
        },
      ],
      bullets: [],
    });

    expect(items.map((item) => item.content)).toEqual(["B2B"]);
  });

  it("drops a tool the quote does not name", () => {
    const items = acceptInferred({
      source,
      namedSkills: [],
      allowDrafts: false,
      skills: [{ name: "Figma", evidence: "security product used by enterprise teams", strength: "strong", kind: "skill" }],
      bullets: [],
    });

    expect(items).toEqual([]);
  });
});
