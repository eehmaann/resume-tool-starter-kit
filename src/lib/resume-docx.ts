import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  LevelFormat,
  LineRuleType,
  Packer,
  Paragraph,
  Tab,
  TabStopType,
  TextRun,
  UnderlineType,
  type ParagraphChild,
} from "docx";
import { contactEntries, resumeHeadings } from "@/rules/resume-format";

const FONT = "Open Sans";
const BULLETS = "resume-bullets";
const RIGHT_TAB = 10800;

export type ResumeDocxJob = {
  title: string;
  company: string;
  context: string;
  dates: string;
  bullets: string[];
};

export type ResumeDocxEducation = {
  school: string;
  degree: string;
  field: string;
  certifications: string;
  bullets: string[];
};

export type ResumeDocxInput = {
  name: string;
  role: string;
  summary: string;
  email: string;
  linkedinUrl: string;
  portfolioUrl: string;
  location: string;
  experience: ResumeDocxJob[];
  additional: ResumeDocxJob[];
  skills: { category: string; names: string[] }[];
  education: ResumeDocxEducation[];
};

export function resumeFileName(name: string, role: string, extension = "docx") {
  const base = [name.trim(), role.trim()].filter(Boolean).join(" - ") || "Tailored resume";
  const safe = base.replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").trim().slice(0, 80);

  return `${safe || "Tailored resume"}.${extension}`;
}

export async function buildResumeDocx(input: ResumeDocxInput) {
  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: FONT, color: "666666" },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: BULLETS,
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "●",
              alignment: AlignmentType.LEFT,
              style: {
                paragraph: { indent: { left: 285, hanging: 285 } },
                run: { font: FONT, size: 13, color: "000000" },
              },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: { top: 576, right: 471, bottom: 864, left: 684, header: 0, footer: 720 },
          },
        },
        children: resumeParagraphs(input),
      },
    ],
  });
  const buffer = await Packer.toBuffer(doc);

  return new Uint8Array(buffer);
}

function resumeParagraphs(input: ResumeDocxInput) {
  const paragraphs: Paragraph[] = [];
  const name = input.name.trim();
  const role = input.role.trim();
  const summary = input.summary.trim();
  const contact = contactChildren(input);

  if (name) {
    paragraphs.push(centered(name, { bold: true, size: 36, color: "000000", after: 80 }));
  }

  if (role) {
    paragraphs.push(centered(role, { size: 26, color: "000000", after: 80 }));
  }

  if (summary) {
    paragraphs.push(centered(summary, { size: 22, color: "666666", after: 100, line: 288 }));
  }

  if (contact.length > 0) {
    paragraphs.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, line: 240, lineRule: LineRuleType.AUTO },
        children: contact,
      }),
    );
  }

  pushJobs(paragraphs, resumeHeadings.experience, input.experience);
  pushJobs(paragraphs, resumeHeadings.additional, input.additional);
  pushSkills(paragraphs, input.skills);
  pushEducation(paragraphs, input.education);

  if (paragraphs.length === 0) {
    paragraphs.push(new Paragraph({ children: [run(" ")] }));
  }

  return paragraphs;
}

function pushJobs(paragraphs: Paragraph[], title: string, jobs: ResumeDocxJob[]) {
  const filled = jobs.filter((job) => job.title.trim() || job.company.trim() || job.bullets.some((bullet) => bullet.trim()));

  if (filled.length === 0) {
    return;
  }

  paragraphs.push(sectionHeading(title));

  for (const job of filled) {
    const dates = job.dates.trim();
    const titleRuns: ParagraphChild[] = [];

    if (job.title.trim()) {
      titleRuns.push(run(job.title.trim(), { bold: true, size: 22, color: "000000" }));
    }

    if (dates) {
      titleRuns.push(new TextRun({ children: [new Tab()], font: FONT, size: 22 }));
      titleRuns.push(run(dates, { bold: false, size: 20, color: "666666" }));
    }

    if (titleRuns.length > 0) {
      paragraphs.push(
        new Paragraph({
          tabStops: [{ type: TabStopType.RIGHT, position: RIGHT_TAB }],
          spacing: { before: 200, line: 276, lineRule: LineRuleType.AUTO },
          children: titleRuns,
        }),
      );
    }

    if (job.company.trim()) {
      paragraphs.push(
        new Paragraph({
          spacing: { before: 0, line: 276, lineRule: LineRuleType.AUTO },
          children: [run(job.company.trim(), { italics: true, bold: false, size: 20, color: "434343" })],
        }),
      );
    }

    if (job.context.trim()) {
      paragraphs.push(
        new Paragraph({
          spacing: { before: 40, line: 240, lineRule: LineRuleType.AUTO },
          children: [run(job.context.trim(), { italics: false, bold: false, size: 18, color: "666666" })],
        }),
      );
    }

    for (const bullet of job.bullets) {
      if (bullet.trim()) {
        paragraphs.push(bulletParagraph(bullet.trim()));
      }
    }
  }
}

function pushSkills(paragraphs: Paragraph[], skills: ResumeDocxInput["skills"]) {
  const groups = skills
    .map((group) => ({ category: group.category.trim(), names: group.names.map((name) => name.trim()).filter(Boolean) }))
    .filter((group) => group.names.length > 0);

  if (groups.length === 0) {
    return;
  }

  paragraphs.push(sectionHeading(resumeHeadings.skills));

  for (const group of groups) {
    if (group.category) {
      paragraphs.push(
        new Paragraph({
          spacing: { before: 0, after: 60, lineRule: LineRuleType.AUTO },
          children: [run(group.category, { bold: true, color: "000000" })],
        }),
      );
    }

    paragraphs.push(
      new Paragraph({
        spacing: { before: 0, after: 60, lineRule: LineRuleType.AUTO },
        indent: { right: 288 },
        children: [run(group.names.join(", "), { color: "000000" })],
      }),
    );
  }
}

function pushEducation(paragraphs: Paragraph[], education: ResumeDocxEducation[]) {
  const rows = education.filter((item) => item.school.trim() || item.degree.trim() || item.field.trim() || item.certifications.trim() || item.bullets.some((bullet) => bullet.trim()));

  if (rows.length === 0) {
    return;
  }

  paragraphs.push(sectionHeading(resumeHeadings.education));

  for (const item of rows) {
    const detail = [item.degree.trim(), item.field.trim()].filter(Boolean).join(" ");
    const children: ParagraphChild[] = [];

    if (item.school.trim()) {
      children.push(run(item.school.trim(), { bold: true, color: "000000" }));
    }

    if (detail) {
      if (children.length > 0) {
        children.push(new TextRun({ break: 1 }));
      }

      children.push(run(detail, { color: "000000" }));
    }

    if (children.length > 0) {
      paragraphs.push(
        new Paragraph({
          spacing: { before: 0, line: 276, lineRule: LineRuleType.AUTO },
          children,
        }),
      );
    }

    if (item.certifications.trim()) {
      paragraphs.push(
        new Paragraph({
          spacing: { before: 0, line: 276, lineRule: LineRuleType.AUTO },
          children: [run(item.certifications.trim(), { color: "000000" })],
        }),
      );
    }

    for (const bullet of item.bullets) {
      if (bullet.trim()) {
        paragraphs.push(bulletParagraph(bullet.trim()));
      }
    }
  }
}

function sectionHeading(text: string) {
  return new Paragraph({
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, space: 4, color: "000000" } },
    spacing: { before: 0, after: 120, line: 240, lineRule: LineRuleType.AUTO },
    indent: { right: 0 },
    children: [run(text, { bold: true, size: 26, color: "000000" })],
  });
}

function bulletParagraph(text: string) {
  return new Paragraph({
    numbering: { reference: BULLETS, level: 0, custom: true },
    spacing: { before: 0, after: 100, lineRule: LineRuleType.AUTO },
    indent: { left: 285, hanging: 285, right: 144 },
    children: [run(text, { color: "000000" })],
  });
}

function centered(
  text: string,
  options: { bold?: boolean; font?: string; size: number; color: string; after: number; line?: number },
) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: options.after, line: options.line ?? 240, lineRule: LineRuleType.AUTO },
    children: [run(text, options)],
  });
}

function contactChildren(input: ResumeDocxInput) {
  const children: ParagraphChild[] = [];

  for (const entry of contactEntries(input)) {
    if (children.length > 0) {
      children.push(run(" | "));
    }

    children.push(entry.href ? link(entry.label, entry.href) : run(entry.label));
  }

  return children;
}

function link(text: string, href: string) {
  return new ExternalHyperlink({
    link: href,
    children: [
      new TextRun({
        text,
        font: FONT,
        color: "1155CC",
        underline: { type: UnderlineType.SINGLE },
      }),
    ],
  });
}

function run(
  text: string,
  options: { bold?: boolean; italics?: boolean; font?: string; size?: number; color?: string } = {},
) {
  return new TextRun({
    text,
    bold: options.bold,
    italics: options.italics,
    font: options.font ?? FONT,
    size: options.size,
    color: options.color ?? "666666",
  });
}
