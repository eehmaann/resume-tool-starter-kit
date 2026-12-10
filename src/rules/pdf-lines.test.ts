import { describe, expect, it } from "vitest";
import { blocksFromPdfLines, linesFromItems, type PdfLine, type PdfShape, type PdfTextItem } from "@/rules/pdf-lines";

function item(text: string, x: number, y: number, width: number, font = "Helvetica"): PdfTextItem {
  return { text, x, y, width, height: 11, font };
}

describe("PDF lines", () => {
  it("groups text on the same baseline and keeps x and font", () => {
    const lines = linesFromItems(
      [item("clinic", 150, 700, 40), item("Redesigned", 90, 700.2, 55), item("Fernway", 72, 680, 50)],
      [],
      1,
    );

    expect(lines.map((line) => [line.text, line.startX, line.endX, line.font, line.y])).toEqual([
      ["Redesigned clinic", 90, 190, "Helvetica", 700.2],
      ["Fernway", 72, 122, "Helvetica", 680],
    ]);
  });

  it("reads private-use bullets, symbol fonts, and a filled shape beside the line", () => {
    const shape: PdfShape = { x: 72, y: 661, width: 5, height: 5 };
    const lines = linesFromItems(
      [
        item("\uF0B7", 72, 700, 6),
        item("Private bullet", 90, 700, 70),
        item("\uF0A7", 72, 680, 6, "Wingdings"),
        item("Symbol bullet", 90, 680, 70),
        item("Shape bullet", 90, 660, 70),
        item("No marker", 90, 640, 60),
      ],
      [shape, { x: 20, y: 640, width: 40, height: 20 }],
      1,
    );

    expect(lines.map((line) => [line.text, line.marker, line.textX])).toEqual([
      ["Private bullet", "glyph", 90],
      ["Symbol bullet", "symbol", 90],
      ["Shape bullet", "shape", 90],
      ["No marker", null, 90],
    ]);
  });

  it("starts a bullet after a short line and continues one after a full-width line", () => {
    const lines = linesFromItems(
      [
        item("•", 72, 700, 6),
        item("Short bullet", 90, 700, 80),
        item("•", 72, 680, 6),
        item("Redesigned the clinic onboarding so patients could finish", 90, 680, 330),
        item("intake before the visit", 90, 660, 110),
        item("•", 72, 640, 6),
        item("Built a design system", 90, 640, 120),
      ],
      [],
      1,
    );

    expect(blocksFromPdfLines(lines)).toEqual([
      { role: "bullet", text: "Short bullet" },
      { role: "bullet", text: "Redesigned the clinic onboarding so patients could finish intake before the visit" },
      { role: "bullet", text: "Built a design system" },
    ]);
  });

  it("starts a new bullet at a marker and leaves an unmarked indent as a possible list", () => {
    const marked = linesFromItems(
      [
        item("•", 72, 700, 6),
        item("This bullet fills the whole measure of the page", 90, 700, 330),
        item("•", 72, 680, 6),
        item("Next one", 90, 680, 50),
      ],
      [],
      1,
    );
    const unmarked = linesFromItems(
      [item("Experience", 72, 720, 70), item("Did the work", 90, 700, 70), item("Did more work", 90, 680, 80)],
      [],
      1,
    );

    expect(blocksFromPdfLines(marked)).toEqual([
      { role: "bullet", text: "This bullet fills the whole measure of the page" },
      { role: "bullet", text: "Next one" },
    ]);
    expect(blocksFromPdfLines(unmarked)).toEqual([
      { role: "heading", text: "Experience" },
      { role: "possible list", text: "Did the work\nDid more work" },
    ]);
  });

  it("keeps a wrapped bullet together across a short last word and a page break", () => {
    const lines: PdfLine[] = [
      placed(1, "Designed shipped mobile workflows", 34.2, 48.4, 571, "glyph"),
      placed(2, "ferrous and non-ferrous operations", 48.4, 48.4, 565, null),
      placed(2, "built for field conditions", 48.4, 48.4, 540, null),
      placed(2, "manual work by 8 hours", 48.4, 48.4, 285, null),
      placed(2, "Doubled operational capacity", 34.2, 48.4, 579, "glyph"),
    ];

    expect(blocksFromPdfLines(lines)).toEqual([
      {
        role: "bullet",
        text: "Designed shipped mobile workflows ferrous and non-ferrous operations built for field conditions manual work by 8 hours",
      },
      { role: "bullet", text: "Doubled operational capacity" },
    ]);
  });

  it("joins a wrapped line that starts with a capital or a section word", () => {
    const lines: PdfLine[] = [
      placed(1, "Staff Product Designer July 2022 – February 2025", 34.2, 34.2, 572, null),
      placed(1, "Black Duck | Burlington, MA", 34.2, 34.2, 166, null),
      placed(1, "Formerly Synopsys Business", 34.2, 34.2, 550, null),
      placed(1, "Group. (Hr title: Staff Product Manager)", 34.2, 34.2, 210, null),
      placed(1, "Qualitative research, System analysis, Quantitative", 34.2, 34.2, 534, null),
      placed(1, "research", 34.2, 34.2, 75, null),
      { ...placed(1, "Architecture", 34.2, 34.2, 97, null), font: "Heading" },
    ];

    expect(blocksFromPdfLines(lines).map((block) => [block.role, block.text])).toEqual([
      ["subhead", "Staff Product Designer July 2022 – February 2025"],
      ["subhead", "Black Duck | Burlington, MA"],
      ["body", "Formerly Synopsys Business Group. (Hr title: Staff Product Manager)"],
      ["body", "Qualitative research, System analysis, Quantitative research"],
      ["body", "Architecture"],
    ]);
  });
});

function placed(
  page: number,
  text: string,
  startX: number,
  textX: number,
  endX: number,
  marker: PdfLine["marker"],
): PdfLine {
  return { page, text, startX, textX, endX, y: 700 - page, font: "Helvetica", marker };
}
