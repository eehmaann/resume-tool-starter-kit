import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { resumeFileName, type ResumeDocxEducation, type ResumeDocxInput, type ResumeDocxJob } from "@/lib/resume-docx";
import { contactEntries, resumeHeadings } from "@/rules/resume-format";

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = { top: 28.8, right: 23.55, bottom: 43.2, left: 34.2 };
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN.left - MARGIN.right;
const INK = rgb(0, 0, 0);
const MUTED = rgb(0.4, 0.4, 0.4);
const COMPANY = rgb(0.263, 0.263, 0.263);
const LINK = rgb(0.067, 0.333, 0.8);

export { resumeFileName };

export async function buildResumePdf(input: ResumeDocxInput) {
  const pdf = await PDFDocument.create();
  const fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    italic: await pdf.embedFont(StandardFonts.HelveticaOblique),
  };
  const writer = new PdfWriter(pdf, fonts);
  const name = pdfText(input.name);
  const role = pdfText(input.role);
  const summary = pdfText(input.summary);
  const contact = contactEntries(input);

  if (name) {
    writer.centered(name, { font: fonts.bold, size: 18, color: INK, after: 4 });
  }

  if (role) {
    writer.centered(role, { font: fonts.regular, size: 13, color: INK, after: 4 });
  }

  if (summary) {
    writer.centeredWrap(summary, { font: fonts.regular, size: 11, color: MUTED, after: 6, lineHeight: 14 });
  }

  if (contact.length > 0) {
    writer.contact(contact);
  }

  writer.jobs(resumeHeadings.experience, input.experience);
  writer.jobs(resumeHeadings.additional, input.additional);
  writer.skills(input.skills);
  writer.education(input.education);

  if (writer.empty) {
    writer.centered(" ", { font: fonts.regular, size: 11, color: INK, after: 0 });
  }

  return pdf.save();
}

class PdfWriter {
  empty = true;
  private page: PDFPage;
  private y = PAGE_HEIGHT - MARGIN.top;

  constructor(
    private readonly pdf: PDFDocument,
    private readonly fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont },
  ) {
    this.page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  }

  centered(text: string, options: { font: PDFFont; size: number; color: RGB; after: number }) {
    this.empty = false;
    this.ensure(options.size + options.after);
    const width = options.font.widthOfTextAtSize(text, options.size);
    this.page.drawText(text, {
      x: MARGIN.left + Math.max(0, (CONTENT_WIDTH - width) / 2),
      y: this.y - options.size,
      size: options.size,
      font: options.font,
      color: options.color,
    });
    this.y -= options.size + options.after;
  }

  centeredWrap(text: string, options: { font: PDFFont; size: number; color: RGB; after: number; lineHeight: number }) {
    this.empty = false;
    const lines = wrapText(text, options.font, options.size, CONTENT_WIDTH);

    for (const line of lines) {
      this.ensure(options.lineHeight);
      const width = options.font.widthOfTextAtSize(line, options.size);
      this.page.drawText(line, {
        x: MARGIN.left + Math.max(0, (CONTENT_WIDTH - width) / 2),
        y: this.y - options.size,
        size: options.size,
        font: options.font,
        color: options.color,
      });
      this.y -= options.lineHeight;
    }

    this.y -= options.after;
  }

  contact(entries: { label: string; href?: string }[]) {
    this.empty = false;
    const size = 11;
    const parts = entries.map((entry, index) => ({
      text: pdfText(`${index > 0 ? " | " : ""}${entry.label}`),
      href: entry.href,
    }));
    const width = parts.reduce((sum, part) => sum + this.fonts.regular.widthOfTextAtSize(part.text, size), 0);
    this.ensure(size + 10);
    let x = MARGIN.left + Math.max(0, (CONTENT_WIDTH - width) / 2);
    const baseline = this.y - size;

    for (const part of parts) {
      const partWidth = this.fonts.regular.widthOfTextAtSize(part.text, size);
      this.page.drawText(part.text, {
        x,
        y: baseline,
        size,
        font: this.fonts.regular,
        color: part.href ? LINK : MUTED,
      });

      if (part.href) {
        this.link(part.href, x, baseline - 1, partWidth, size + 2);
      }

      x += partWidth;
    }

    this.y -= size + 10;
  }

  jobs(heading: string, jobs: ResumeDocxJob[]) {
    const filled = jobs.filter((job) => job.title.trim() || job.company.trim() || job.bullets.some((bullet) => bullet.trim()));

    if (filled.length === 0) {
      return;
    }

    this.heading(heading);

    for (const job of filled) {
      this.job(job);
    }
  }

  skills(skills: ResumeDocxInput["skills"]) {
    const groups = skills
      .map((group) => ({ category: pdfText(group.category), names: group.names.map((name) => pdfText(name)).filter(Boolean) }))
      .filter((group) => group.names.length > 0);

    if (groups.length === 0) {
      return;
    }

    this.heading(resumeHeadings.skills);

    for (const group of groups) {
      if (group.category) {
        this.line(group.category, { font: this.fonts.bold, size: 11, color: INK, after: 3 });
      }

      this.wrap(group.names.join(", "), { font: this.fonts.regular, size: 11, color: INK, after: 4, lineHeight: 14 });
    }
  }

  education(education: ResumeDocxEducation[]) {
    const rows = education.filter(
      (item) => item.school.trim() || item.degree.trim() || item.field.trim() || item.certifications.trim() || item.bullets.some((bullet) => bullet.trim()),
    );

    if (rows.length === 0) {
      return;
    }

    this.heading(resumeHeadings.education);

    for (const item of rows) {
      const school = pdfText(item.school);
      const detail = pdfText([item.degree.trim(), item.field.trim()].filter(Boolean).join(" "));
      const certifications = pdfText(item.certifications);

      if (school) {
        this.line(school, { font: this.fonts.bold, size: 11, color: INK, after: 1 });
      }

      if (detail) {
        this.line(detail, { font: this.fonts.regular, size: 11, color: INK, after: 1 });
      }

      if (certifications) {
        this.line(certifications, { font: this.fonts.regular, size: 11, color: INK, after: 1 });
      }

      for (const bullet of item.bullets) {
        if (bullet.trim()) {
          this.bullet(bullet);
        }
      }

      this.y -= 6;
    }
  }

  private job(job: ResumeDocxJob) {
    const title = pdfText(job.title);
    const dates = pdfText(job.dates);
    const company = pdfText(job.company);
    const context = pdfText(job.context);
    const dateWidth = dates ? this.fonts.regular.widthOfTextAtSize(dates, 10) : 0;
    const titleWidth = CONTENT_WIDTH - (dates ? dateWidth + 12 : 0);

    this.y -= 8;
    this.ensure(28);

    if (title || dates) {
      const titleLines = title ? wrapText(title, this.fonts.bold, 11, titleWidth) : [""];
      const first = titleLines[0] ?? "";
      this.ensure(14);

      if (first) {
        this.page.drawText(first, {
          x: MARGIN.left,
          y: this.y - 11,
          size: 11,
          font: this.fonts.bold,
          color: INK,
        });
      }

      if (dates) {
        this.page.drawText(dates, {
          x: PAGE_WIDTH - MARGIN.right - dateWidth,
          y: this.y - 10,
          size: 10,
          font: this.fonts.regular,
          color: MUTED,
        });
      }

      this.y -= 14;

      for (const line of titleLines.slice(1)) {
        this.line(line, { font: this.fonts.bold, size: 11, color: INK, after: 1 });
      }
    }

    if (company) {
      this.line(company, { font: this.fonts.italic, size: 10, color: COMPANY, after: 2 });
    }

    if (context) {
      this.wrap(context, { font: this.fonts.regular, size: 9, color: MUTED, after: 3, lineHeight: 12 });
    }

    for (const bullet of job.bullets) {
      if (bullet.trim()) {
        this.bullet(bullet);
      }
    }
  }

  private heading(text: string) {
    this.empty = false;
    this.y -= 10;
    this.ensure(22);
    this.page.drawText(text, {
      x: MARGIN.left,
      y: this.y - 13,
      size: 13,
      font: this.fonts.bold,
      color: INK,
    });
    this.y -= 16;
    this.page.drawLine({
      start: { x: MARGIN.left, y: this.y },
      end: { x: PAGE_WIDTH - MARGIN.right, y: this.y },
      thickness: 0.8,
      color: INK,
    });
    this.y -= 8;
  }

  private bullet(text: string) {
    const value = pdfText(text);
    const size = 11;
    const indent = 14;
    const lines = wrapText(value, this.fonts.regular, size, CONTENT_WIDTH - indent);

    for (const [index, line] of lines.entries()) {
      this.ensure(14);

      if (index === 0) {
        this.page.drawText("•", {
          x: MARGIN.left,
          y: this.y - size,
          size,
          font: this.fonts.regular,
          color: INK,
        });
      }

      this.page.drawText(line, {
        x: MARGIN.left + indent,
        y: this.y - size,
        size,
        font: this.fonts.regular,
        color: INK,
      });
      this.y -= 14;
    }

    this.y -= 2;
  }

  private line(text: string, options: { font: PDFFont; size: number; color: RGB; after: number }) {
    this.empty = false;
    this.ensure(options.size + options.after);
    this.page.drawText(text, {
      x: MARGIN.left,
      y: this.y - options.size,
      size: options.size,
      font: options.font,
      color: options.color,
    });
    this.y -= options.size + options.after;
  }

  private wrap(text: string, options: { font: PDFFont; size: number; color: RGB; after: number; lineHeight: number }) {
    this.empty = false;

    for (const line of wrapText(text, options.font, options.size, CONTENT_WIDTH)) {
      this.ensure(options.lineHeight);
      this.page.drawText(line, {
        x: MARGIN.left,
        y: this.y - options.size,
        size: options.size,
        font: options.font,
        color: options.color,
      });
      this.y -= options.lineHeight;
    }

    this.y -= options.after;
  }

  private ensure(height: number) {
    if (this.y - height >= MARGIN.bottom) {
      return;
    }

    this.page = this.pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.y = PAGE_HEIGHT - MARGIN.top;
  }

  private link(href: string, x: number, y: number, width: number, height: number) {
    const annotation = this.pdf.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [x, y, x + width, y + height],
      Border: [0, 0, 0],
      A: { Type: "Action", S: "URI", URI: href },
    });
    this.page.node.addAnnot(this.pdf.context.register(annotation));
  }
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const next = line ? `${line} ${word}` : word;

    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      line = next;
      continue;
    }

    if (line) {
      lines.push(line);
    }

    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      line = word;
      continue;
    }

    let chunk = "";

    for (const character of word) {
      const trial = `${chunk}${character}`;

      if (font.widthOfTextAtSize(trial, size) <= maxWidth) {
        chunk = trial;
      } else {
        if (chunk) {
          lines.push(chunk);
        }

        chunk = character;
      }
    }

    line = chunk;
  }

  if (line) {
    lines.push(line);
  }

  return lines;
}

function pdfText(value: string) {
  return value
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
