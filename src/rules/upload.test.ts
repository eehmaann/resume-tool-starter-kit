import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readDocxBlocks } from "@/lib/read-docx";
import { blocksFromPdfLines, type PdfLine } from "@/rules/pdf-lines";
import {
  blocksFromPlainText,
  cleanPlainText,
  confirmCount,
  draftForDocumentKind,
  keptArtifact,
  draftFromBlocks,
  openConfirms,
  roleMeta,
} from "@/rules/parse-resume";
import { findRepeatPairs, jobMatchKey } from "@/rules/repeats";
import { readMonthYear } from "@/rules/upload-dates";

describe("Jordan Alvarez sample resume", () => {
  const bytes = new Uint8Array(
    readFileSync(path.join(process.cwd(), "docs/samples/Sample-Resume-Jordan-Alvarez.docx")),
  );
  const blocks = readDocxBlocks(bytes);
  const draft = draftFromBlocks(blocks, "Sample-Resume-Jordan-Alvarez.docx", blocks.map((block) => block.text).join("\n"));

  it("keeps a resume choice on the job review", () => {
    const chosen = draftForDocumentKind({ ...draft, kind: "artifact" }, "resume");

    expect(chosen.kind).toBe("resume");
    expect(chosen.jobs).toHaveLength(draft.jobs.length);
  });

  it("keeps a portfolio without jobs, skills, or inferred items", () => {
    const chosen = draftForDocumentKind(draft, "artifact");
    const kept = keptArtifact("case-study.pdf", "Onboarded 130+ tools for the security team.");

    expect(chosen.kind).toBe("artifact");
    expect(chosen.jobs).toEqual([]);
    expect(chosen.education).toEqual([]);
    expect(chosen.skills).toEqual([]);
    expect(chosen.honors).toEqual([]);
    expect(chosen.inferred).toEqual([]);
    expect(chosen.summarySkipped).toBe(false);
    expect(kept.kind).toBe("artifact");
    expect(kept.inferred).toEqual([]);
    expect(kept.sourceText).toBe("Onboarded 130+ tools for the security team.");
  });

  it("keeps every bullet word for word", () => {
    const sourceBullets = blocks.filter((block) => block.role === "bullet").map((block) => block.text);

    expect(draft.jobs.flatMap((job) => job.bullets.map((bullet) => bullet.text))).toEqual(sourceBullets);
    expect(sourceBullets[0]).toMatch(/^Redesigned clinic onboarding/);
    expect(sourceBullets).toHaveLength(17);
  });

  it("reads the jobs, dates, education, and skills", () => {
    expect(draft.summarySkipped).toBe(true);
    expect(draft.jobs.map((job) => [job.company, job.title, job.startDate, job.endDate, job.isCurrent, job.kind])).toEqual([
      ["Fernway Health", "Lead Product Designer", "2022-03-01", "2025-01-01", false, "job"],
      ["Independent Consultant", "Senior UX Designer | Design Strategist", "2018-04-01", "2022-02-01", false, "job"],
      ["Parcelpoint", "Front-End Developer", "2019-06-01", "2020-03-01", false, "job"],
      ["Independent Consulting", "Digital Systems Consultant", "2014-09-01", "2018-03-01", false, "job"],
      ["Independent Projects", "UX Designer and Researcher", "2025-02-01", null, true, "project"],
    ]);
    expect(draft.jobs[0].hrTitle).toBe("Principal Product Designer");
    expect(draft.jobs[0].companyContext).toContain("(HR title: Principal Product Designer)");
    expect(draft.jobs.map((job) => job.bullets.length)).toEqual([5, 4, 2, 3, 3]);
    expect(draft.education.map((item) => [item.school, item.degree, item.field])).toEqual([
      ["Lakeshore University School of Professional Studies", "Master of Science (MS)", "Human-Computer Interaction"],
      ["Easton School of Business", "MBA", "Operations Management"],
      ["Hollis College", "BA", "Psychology"],
    ]);
    expect(draft.skills).toHaveLength(40);
    expect(draft.skills.find((skill) => skill.name === "Usability testing")?.shownInBullet).toBe(true);
    expect(draft.skills.find((skill) => skill.name === "Figma")?.shownInBullet).toBe(true);
    expect(draft.skills.find((skill) => skill.name === "Journey mapping")?.shownInBullet).toBe(false);
    expect(draft.skills.find((skill) => skill.name === "HTML/CSS")?.shownInBullet).toBe(false);
    expect(roleMeta(draft.jobs[0])).toBe("5 bullets · 1 to review");
    expect(confirmCount(draft)).toBe(1);
  });
});

describe("education lines", () => {
  it("keeps a degree line with the school above it", () => {
    const text = ["Education", "Harvard University College of Continuing Education", "Master in Liberal Arts (ALM) Digital Media Design"].join("\n");
    const draft = draftFromBlocks(blocksFromPlainText(text), "resume.txt", text);

    expect(draft.education.map((item) => [item.school, item.degree, item.field])).toEqual([
      ["Harvard University College of Continuing Education", "Master in Liberal Arts (ALM)", "Digital Media Design"],
    ]);
  });

  it("groups a college with its degree when a PDF puts them on separate lines", () => {
    const text = [
      "Education",
      "Harvard University College of Continuing Education",
      "Master in Liberal Arts (ALM), Digital Media Design",
      "Suffolk University Sawyer Business School",
      "MBA, Marketing",
      "Shimer College",
      "B.A. in Humanities",
    ].join("\n");
    const draft = draftFromBlocks(blocksFromPlainText(text), "resume.pdf", text);

    expect(draft.education.map((item) => [item.school, item.degree, item.field])).toEqual([
      ["Harvard University College of Continuing Education", "Master in Liberal Arts (ALM)", "Digital Media Design"],
      ["Suffolk University Sawyer Business School", "MBA", "Marketing"],
      ["Shimer College", "B.A.", "Humanities"],
    ]);
  });

  it("still groups them when a full-width PDF line joins the college to the degree", () => {
    const lines: PdfLine[] = [
      placedEducation(1, "Education", 72, 140),
      placedEducation(1, "Suffolk University Sawyer Business School", 72, 560),
      placedEducation(1, "MBA, Marketing", 72, 160),
      placedEducation(1, "Shimer College", 72, 120),
      placedEducation(1, "BA Humanities", 72, 110),
    ];
    const draft = draftFromBlocks(blocksFromPdfLines(lines), "resume.pdf", lines.map((line) => line.text).join("\n"));

    expect(draft.education.map((item) => [item.school, item.degree, item.field])).toEqual([
      ["Suffolk University Sawyer Business School", "MBA", "Marketing"],
      ["Shimer College", "BA", "Humanities"],
    ]);
  });

  it("groups a degree that comes before the college, and ignores a city or dates in between", () => {
    const blocks = [
      { role: "heading" as const, text: "Education" },
      { role: "body" as const, text: "Master of Science (MS) Human-Computer Interaction" },
      { role: "body" as const, text: "Lakeshore University School of Professional Studies 2019 – 2021" },
      { role: "body" as const, text: "Easton School of Business" },
      { role: "body" as const, text: "Boston, MA" },
      { role: "body" as const, text: "MBA Operations Management" },
    ];
    const draft = draftFromBlocks(blocks, "resume.pdf", "");

    expect(draft.education.map((item) => [item.school, item.degree, item.field])).toEqual([
      ["Lakeshore University School of Professional Studies", "Master of Science (MS)", "Human-Computer Interaction"],
      ["Easton School of Business", "MBA", "Operations Management"],
    ]);
  });

  it("groups a college whose name does not say college, and keeps a note between them with the pair", () => {
    const text = [
      "Education",
      "Harvard Continuing Education",
      "Dean's List",
      "ALM Digital Media Design",
      "BA Humanities",
      "Shimer College",
    ].join("\n");
    const draft = draftFromBlocks(blocksFromPlainText(text), "resume.pdf", text);

    expect(draft.education.map((item) => [item.school, item.degree, item.field, item.honors.map((honor) => honor.text)])).toEqual([
      ["Harvard Continuing Education", "ALM", "Digital Media Design", ["Dean's List"]],
      ["Shimer College", "BA", "Humanities", []],
    ]);
  });

  it("does not read the start of a college name as a degree", () => {
    const text = ["Education", "Massachusetts Institute of Technology", "BS Computer Science"].join("\n");
    const draft = draftFromBlocks(blocksFromPlainText(text), "resume.pdf", text);

    expect(draft.education.map((item) => [item.school, item.degree, item.field])).toEqual([
      ["Massachusetts Institute of Technology", "BS", "Computer Science"],
    ]);
  });
});

function placedEducation(page: number, text: string, textX: number, endX: number): PdfLine {
  return { page, text, startX: textX, textX, endX, y: 700, font: "Helvetica", marker: null };
}

describe("upload dates and splits", () => {
  it("flags a missing end date and does not invent one", () => {
    const draft = draftFromBlocks(
      [
        { role: "heading", text: "Experience" },
        { role: "subhead", text: "Front-End Developer\tJune 2019 –" },
        { role: "subhead", text: "Parcelpoint | Boston, MA" },
        { role: "bullet", text: "Cut report load time by 80%." },
      ],
      "notes.txt",
      "",
    );
    const job = draft.jobs[0];

    expect(job.startDate).toBe("2019-06-01");
    expect(job.endDate).toBeNull();
    expect(job.endUnclear).toBe(true);
    expect(job.endNote).toMatch(/didn't guess/);
    expect(openConfirms(job)).toBe(1);
  });

  it("asks before keeping a paragraph that was split into bullets", () => {
    const draft = draftFromBlocks(
      [
        { role: "heading", text: "Experience" },
        { role: "subhead", text: "Designer\tMarch 2022 – January 2025" },
        { role: "subhead", text: "Fernway Health" },
        { role: "body", text: "Focused on clinical scheduling." },
        {
          role: "body",
          text: "Brought together a 6-person design team. Built a tokenized Figma design system.",
        },
      ],
      "notes.txt",
      "",
    );
    const job = draft.jobs[0];

    expect(job.companyContext).toBe("Focused on clinical scheduling.");
    expect(job.bullets.map((bullet) => bullet.text)).toEqual([
      "Brought together a 6-person design team.",
      "Built a tokenized Figma design system.",
    ]);
    expect(job.splitConfirmed).toBeNull();
    expect(roleMeta(job)).toBe("2 bullets · 1 to review");
  });

  it("treats a year with no month as unclear", () => {
    expect(readMonthYear("2019").unclear).toBe(true);
    expect(readMonthYear("March 2022")).toEqual({ iso: "2022-03-01", unclear: false, current: false });
    expect(readMonthYear("Present").current).toBe(true);
  });

  it("joins a hyphen that was only a line wrap", () => {
    expect(cleanPlainText("config-\nuration model")).toBe("configuration model");
    expect(cleanPlainText("role-based permissions")).toBe("role-based permissions");
  });
});

describe("possible repeats", () => {
  it("asks when two bullets share a run of words, and keeps a Different answer", () => {
    const items = [
      {
        id: "old",
        text: "Redesigned clinic onboarding around a shared configuration model, cutting setup time for new clinics by 75%.",
        label: "Fernway Health, bullet 1",
        skip: [] as string[],
      },
      {
        id: "new",
        text: "The redesign cut setup time for new clinics after the shared configuration model shipped.",
        label: "From the upload, bullet 1",
        skip: [] as string[],
      },
      {
        id: "other",
        text: "Designed and shipped an AI-assisted meal-planning app in two weeks.",
        label: "Independent Projects, bullet 1",
        skip: [] as string[],
      },
    ];

    expect(findRepeatPairs(items).map((pair) => pair.bulletId)).toEqual(["new"]);
    expect(findRepeatPairs([{ ...items[1], skip: ["old"] }, items[0], items[2]])).toEqual([]);
  });

  it("matches a job only when the company and title are the same", () => {
    expect(jobMatchKey("Fernway Health", "Lead Product Designer")).toBe(
      jobMatchKey(" fernway health ", "lead product designer"),
    );
    expect(jobMatchKey("Fernway Health", "Lead Product Designer")).not.toBe(
      jobMatchKey("Fernway Health", "Principal Product Designer"),
    );
  });
});

describe("plain text", () => {
  it("reads a pasted role without turning the company line into a bullet", () => {
    const blocks = blocksFromPlainText(`Experience
Lead Product Designer March 2022 – January 2025
Fernway Health | Cambridge, MA
Focused on clinical scheduling.
- Redesigned clinic onboarding.`);
    const draft = draftFromBlocks(blocks, "pasted.txt", "");

    expect(draft.jobs[0].company).toBe("Fernway Health");
    expect(draft.jobs[0].title).toBe("Lead Product Designer");
    expect(draft.jobs[0].bullets.map((bullet) => bullet.text)).toEqual(["Redesigned clinic onboarding."]);
  });
});
