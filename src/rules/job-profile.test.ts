import { describe, expect, it } from "vitest";
import {
  assignWeights,
  combineProfiles,
  covered,
  keepFacts,
  likelyGaps,
  recurringGaps,
  suggestMaster,
  type ProfileLevel,
  type ProfileSkill,
  type ProfileTheme,
} from "@/rules/job-profile";
import { classifyPosting, htmlToText, isBlockedHost, splitPosting } from "@/rules/read-posting";

const level = (name: ProfileLevel["level"], evidence: string[]): ProfileLevel => ({
  level: name,
  evidence,
  mixed: false,
  mixedNote: "",
});

function skill(capability: string, requirement: ProfileSkill["requirement"]): ProfileSkill {
  return {
    capability,
    examples: [],
    need: "all",
    qualifiers: "",
    requirement,
    postingWords: capability,
    generic: false,
    weight: 1,
  };
}

function theme(work: string): ProfileTheme {
  return {
    work,
    accomplishmentTypes: [],
    whoBenefits: "",
    requirement: "nice",
    postingWords: work,
    inBothSections: false,
    weight: 1,
  };
}

describe("reading a posting", () => {
  it("strips tags and ignores a benefits section", () => {
    const text = htmlToText("<h1>Role</h1><p>Design the product.</p><script>secret</script>");
    expect(text).toContain("Role");
    expect(text).toContain("Design the product.");
    expect(text).not.toContain("secret");

    const split = splitPosting("Responsibilities\nDesign the product.\n\nBenefits\nHealth insurance.");
    expect(split.analysis).toContain("Design the product.");
    expect(split.analysis).not.toContain("Health insurance");
  });

  it("reports a full, partial, unreadable, or wrong page", () => {
    expect(classifyPosting("").status).toBe("unreadable");
    expect(classifyPosting("Sign in to see this job. Forgot password.").status).toBe("wrong_page");
    expect(
      classifyPosting(
        ["Senior Product Designer", "Boston, MA · Digital Banking", "", "Product Designer II", "Remote · Payments"].join(
          "\n",
        ),
      ).status,
    ).toBe("wrong_page");
    expect(
      classifyPosting(
        ["Senior Product Designer", "Boston, MA · Digital Banking", "", "Product Designer II", "Remote · Payments"].join(
          "\r\n",
        ),
      ).status,
    ).toBe("wrong_page");

    const partial = classifyPosting(
      "Senior Product Designer at Northgate Bank\n\nResponsibilities\n- Shape the mobile app\n- Run design reviews with engineering partners weekly",
    );
    expect(partial.status).toBe("partial");
    expect(partial.missing).toBe("the qualifications section");
    expect(partial.message).toContain("Senior Product Designer at Northgate Bank");
    expect(partial.message).not.toContain("Bank at Northgate");
    expect(partial.message).toContain("not the qualifications section");

    const full = classifyPosting(
      "Senior Product Designer at Northgate Bank\n\nResponsibilities\n- Shape the mobile app for new customers each quarter\n\nQualifications\n- 6+ years of product design",
    );
    expect(full.status).toBe("full");
    expect(full.company).toBe("Northgate Bank");
  });

  it("rejects local and private hosts", () => {
    expect(isBlockedHost("localhost")).toBe(true);
    expect(isBlockedHost("10.0.0.8")).toBe(true);
    expect(isBlockedHost("127.0.0.1")).toBe(true);
    expect(isBlockedHost("careers.example.com")).toBe(false);
  });
});

describe("job profile weights and targets", () => {
  it("weighs must-haves and earlier items more, and generic phrases less", () => {
    const weighted = assignWeights([
      { requirement: "must" as const, generic: false },
      { requirement: "nice" as const, generic: true },
      { requirement: "nice" as const, generic: false, inBothSections: true },
    ]);

    expect(weighted.map((item) => item.weight)).toEqual([4, 1, 3]);
  });

  it("combines shared skills and finds a likely gap only when two postings require it", () => {
    const profiles = [
      {
        skills: [skill("Figma", "must"), skill("Experimentation", "must")],
        themes: [theme("Clinical workflows")],
        level: level("senior", ["Own the design system in both postings."]),
      },
      {
        skills: [skill("Figma", "must"), skill("Experimentation", "nice")],
        themes: [theme("Clinical workflows"), theme("Mentoring")],
        level: level("senior", ["6+ years."]),
      },
    ];
    const target = combineProfiles(profiles);

    expect(target.level).toBe("senior");
    expect(target.skills.find((item) => item.name === "Figma")).toMatchObject({ count: 2, requirement: "must" });
    expect(target.skills.find((item) => item.name === "Experimentation")?.requirement).toBe("must");
    expect(likelyGaps(target, ["Figma"], [])).toEqual(["Experimentation"]);
    expect(covered("Figma", ["Figma"], [])).toBe(true);
  });

  it("counts a must-have missing from two fit checks", () => {
    expect(recurringGaps([["SQL"], ["SQL", "Research"], ["Research ops"]])).toEqual([{ label: "SQL", count: 2 }]);
  });

  it("suggests the master resume whose target skills appear in the posting", () => {
    const suggestion = suggestMaster("We need Figma and usability testing.", [
      { id: "product", name: "Product design", skills: ["Figma", "Usability testing"] },
      { id: "data", name: "Data", skills: ["SQL"] },
    ]);

    expect(suggestion).toMatchObject({ id: "product", name: "Product design" });
  });

  it("keeps a sourced company fact and uses the retrieved date, or leaves the date empty", () => {
    const facts = keepFacts(
      [
        {
          text: "Northgate Bank serves consumers in the Northeast.",
          source: "https://northgate.example/about",
          sourceTitle: "About",
          date: "a date the model wrote",
        },
        {
          text: "A fact from a page the search did not return.",
          source: "https://other.example/story",
          sourceTitle: "Story",
          date: "2026-11-02",
        },
        {
          text: "A sourced fact with no date.",
          source: "https://northgate.example/careers",
          sourceTitle: "Careers",
          date: "2026-11-02",
        },
      ],
      [
        { url: "https://northgate.example/about", date: "2026-11-02" },
        { url: "https://northgate.example/careers", date: "" },
      ],
    );

    expect(facts).toEqual([
      {
        text: "Northgate Bank serves consumers in the Northeast.",
        source: "https://northgate.example/about",
        sourceTitle: "About",
        date: "2026-11-02",
      },
      {
        text: "A sourced fact with no date.",
        source: "https://northgate.example/careers",
        sourceTitle: "Careers",
        date: "",
      },
    ]);
  });
});
