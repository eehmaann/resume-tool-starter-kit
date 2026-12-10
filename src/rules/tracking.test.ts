import { describe, expect, it } from "vitest";
import { homeRecurringGaps, jobsApplied, pageSlice } from "@/rules/tracking";
import { editWarnings } from "@/rules/resume-edit";
import { standoutSuggestions } from "@/rules/standout";

describe("application counts", () => {
  it("counts every status except Not applied yet", () => {
    expect(jobsApplied(["Not applied yet", "Applied", "Interviewing", "Not applied yet"])).toBe(2);
  });

  it("pages 25 resumes, newest page first", () => {
    const rows = Array.from({ length: 30 }, (_, index) => index);
    expect(pageSlice(rows, 1).rows).toHaveLength(25);
    expect(pageSlice(rows, 2).rows).toEqual([25, 26, 27, 28, 29]);
  });
});

describe("recurring gaps on Home", () => {
  it("counts must-haves missing in at least two fit checks and names the latest company", () => {
    const gaps = homeRecurringGaps([
      { missing: ["SQL"], company: "Northgate Bank", at: "2026-12-01" },
      { missing: ["SQL", "HIPAA"], company: "Lakeshore Health", at: "2026-11-01" },
      { missing: ["Figma"], company: "Fernway Health", at: "2026-12-02" },
    ]);

    expect(gaps).toEqual([{ label: "SQL", count: 2, total: 3, company: "Northgate Bank" }]);
  });
});

describe("editing a tailored resume", () => {
  it("warns and keeps a number or a stronger verb the person typed", () => {
    const notes = editWarnings({
      summary: "Designer who cut time by 40%.",
      bullets: [{ source: "Helped the launch.", text: "Led the launch for 12 people." }],
      sources: ["Helped the launch."],
      issues: [],
    });

    expect(notes.some((note) => note.message.includes("40%"))).toBe(true);
    expect(notes.some((note) => note.message.includes("12"))).toBe(true);
    expect(notes.some((note) => note.message.includes("stronger"))).toBe(true);
    expect(notes.every((note) => note.message.includes("kept"))).toBe(true);
  });
});

describe("make it stand out", () => {
  const picks = [
    { bulletId: "a", resumeId: "1", masterText: "Helped the launch.", adapted: false, label: "Fernway, bullet 1" },
    { bulletId: "a", resumeId: "2", masterText: "Helped the launch.", adapted: true, label: "Fernway, bullet 1" },
    { bulletId: "a", resumeId: "3", masterText: "Helped the launch.", adapted: true, label: "Fernway, bullet 1" },
    { bulletId: "b", resumeId: "1", masterText: "Cut time by 20%.", adapted: false, label: "Fernway, bullet 2" },
    { bulletId: "b", resumeId: "2", masterText: "Cut time by 20%.", adapted: false, label: "Fernway, bullet 2" },
  ];

  it("ranks a widely picked bullet above one picked less often", () => {
    const suggestions = standoutSuggestions({ picks, themes: [], resumeCount: 3, declined: [] });
    expect(suggestions[0]?.bulletId).toBe("a");
    expect(suggestions[0]?.affected).toBe(3);
    expect(suggestions.some((item) => item.kind === "reworded" && item.bulletId === "a")).toBe(true);
    expect(suggestions.some((item) => item.bulletId === "b" && item.kind === "no-result")).toBe(false);
  });

  it("hides a declined suggestion until the bullet text changes", () => {
    const first = standoutSuggestions({ picks, themes: [], resumeCount: 3, declined: [] });
    const hidden = standoutSuggestions({ picks, themes: [], resumeCount: 3, declined: [first[0]?.id ?? ""] });
    expect(hidden.some((item) => item.id === first[0]?.id)).toBe(false);

    const edited = standoutSuggestions({
      picks: picks.map((pick) => (pick.bulletId === "a" ? { ...pick, masterText: "Helped the launch in a new way." } : pick)),
      themes: [],
      resumeCount: 3,
      declined: [first[0]?.id ?? ""],
    });
    expect(edited.some((item) => item.bulletId === "a")).toBe(true);
  });

  it("suggests a theme the bullet was picked for but does not say", () => {
    const suggestions = standoutSuggestions({
      picks,
      themes: [{ theme: "stakeholder alignment", resumeIds: ["1", "2", "3"] }],
      resumeCount: 3,
      declined: [],
    });

    expect(suggestions.some((item) => item.kind === "unstated" && item.message.includes("stakeholder alignment"))).toBe(true);
  });
});
