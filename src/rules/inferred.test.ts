import { describe, expect, it } from "vitest";
import { inferredAnswerSchema } from "@/agent/schemas/upload";
import { acceptInferred } from "@/rules/inferred";
import { uniqueNames } from "@/rules/parse-resume";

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

  it("keeps every distinct skill and drops a repeated name", () => {
    const quote = "security product used by enterprise teams";
    const skills: {
      name: string;
      evidence: string;
      strength: "strong" | "moderate";
      kind: "skill";
    }[] = Array.from({ length: 13 }, (_, index) => ({
      name: `Skill ${index}`,
      evidence: quote,
      strength: "strong",
      kind: "skill",
    }));
    skills.push({ name: "skill 1", evidence: quote, strength: "moderate", kind: "skill" });
    skills.push({ name: "Figma", evidence: quote, strength: "strong", kind: "skill" });

    const items = acceptInferred({
      source,
      namedSkills: ["Figma"],
      allowDrafts: true,
      skills,
      bullets: [
        { text: "Designed the workflow for enterprise teams.", evidence: quote },
        { text: "Designed the workflow for enterprise teams.", evidence: quote },
      ],
    });

    expect(items.filter((item) => item.kind === "skill")).toHaveLength(13);
    expect(items.filter((item) => item.kind === "bullet").map((item) => item.content)).toEqual([
      "Designed the workflow for enterprise teams.",
    ]);
    expect(inferredAnswerSchema.safeParse({ skills, bullets: [] }).success).toBe(true);
  });
});

describe("draft bullets", () => {
  const source =
    "Gave dev and PM Viewing permission for the rebrand Figma file immediately, allowing comments and designs to happen asynchronously. Designed the rebrand file so the team could review in one place.";

  it("drops a task and a repeated draft", () => {
    const items = acceptInferred({
      source,
      namedSkills: [],
      allowDrafts: true,
      skills: [],
      bullets: [
        {
          text: "Gave dev and PM Viewing permission for the rebrand Figma file immediately, allowing comments and designs to happen asynchronously.",
          evidence:
            "Gave dev and PM Viewing permission for the rebrand Figma file immediately, allowing comments and designs to happen asynchronously.",
        },
        {
          text: "Designed the rebrand file so the team could review in one place.",
          evidence: "Designed the rebrand file so the team could review in one place.",
        },
        {
          text: "Designed the rebrand file so the team could review it in one place.",
          evidence:
            "Gave dev and PM Viewing permission for the rebrand Figma file immediately, allowing comments and designs to happen asynchronously.",
        },
      ],
    });

    expect(items.map((item) => item.content)).toEqual([
      "Designed the rebrand file so the team could review in one place.",
    ]);
  });
});

describe("unique skill names", () => {
  it("keeps the first spelling of a repeated name", () => {
    expect(uniqueNames(["Figma", " figma ", "Penpot", ""])).toEqual(["Figma", "Penpot"]);
  });
});
