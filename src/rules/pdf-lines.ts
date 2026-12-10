import { blocksFromPlainText, isResumeSection, type DocumentBlock } from "@/rules/parse-resume";
import { splitTitleAndDates } from "@/rules/upload-dates";

export type PdfTextItem = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  font: string;
};

export type PdfShape = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type BulletMarker = "glyph" | "symbol" | "shape";

export type PdfLine = {
  page: number;
  text: string;
  startX: number;
  endX: number;
  textX: number;
  y: number;
  font: string;
  marker: BulletMarker | null;
};

const INDENT_TOLERANCE = 4;
const FULL_TEXT_WIDTH = 160;
// A wrapped line stops at a word, so it can end short of the longest line on the page.
const RAGGED_EDGE = 48;

const GLYPH = /[•●◦∙·▪▫■□►▶‣⁃✓✔]/u;
const PRIVATE_USE = /[\uE000-\uF8FF]/u;
const ONLY_GLYPH = /^(?:[•●◦∙·▪▫■□►▶‣⁃✓✔*-]|\u2013|\u2014|\p{Co})+$/u;
const GLYPH_PREFIX = /^([•●◦∙·▪▫■□►▶‣⁃✓✔]|\p{Co})\s*/u;
const SYMBOL_FONT = /symbol|wingdings|webdings|dingbats/i;

export function linesFromItems(items: PdfTextItem[], shapes: PdfShape[], page: number) {
  const content = items.filter((item) => item.text.trim() || item.text.includes(" "));
  const sorted = [...content].sort((a, b) => b.y - a.y || a.x - b.x);
  const groups: PdfTextItem[][] = [];

  for (const item of sorted) {
    const group = groups[groups.length - 1];
    const baseline = group?.[0];
    const slack = Math.max(2, (item.height || baseline?.height || 11) * 0.45);

    if (!group || !baseline || Math.abs(item.y - baseline.y) > slack) {
      groups.push([item]);
    } else {
      group.push(item);
    }
  }

  return groups
    .map((group) => buildLine(group, shapes, page))
    .filter((line): line is PdfLine => line !== null);
}

export function blocksFromPdfLines(lines: PdfLine[]): DocumentBlock[] {
  if (lines.length === 0) {
    return [];
  }

  const right = new Map<number, number>();
  const indent = new Map<number, number | null>();

  for (const line of lines) {
    right.set(line.page, Math.max(right.get(line.page) ?? 0, line.endX));
  }

  for (const page of right.keys()) {
    indent.set(page, listIndent(lines.filter((line) => line.page === page)));
  }

  const blocks: DocumentBlock[] = [];
  let plain: PdfLine[] = [];
  let open: PdfLine[] | null = null;
  let disagreed = false;

  function flushPlain() {
    if (plain.length === 0) {
      return;
    }

    blocks.push(...blocksFromPlainText(mergePlain(plain, right).join("\n")));
    plain = [];
  }

  function flushOpen() {
    if (!open || open.length === 0) {
      open = null;
      disagreed = false;
      return;
    }

    const text = disagreed ? open.map((line) => line.text).join("\n") : joinBullet(open);

    if (text.trim()) {
      blocks.push({ role: disagreed ? "possible list" : "bullet", text: text.trim() });
    }

    open = null;
    disagreed = false;
  }

  lines.forEach((line, index) => {
    const previous = lines[index - 1] ?? null;
    const decision = classifyLine(
      line,
      previous,
      indent.get(line.page) ?? null,
      previous ? (right.get(previous.page) ?? previous.endX) : 0,
      open !== null,
      open?.[0]?.textX ?? null,
    );

    if (decision === "plain") {
      flushOpen();
      if (line.text.trim()) {
        plain.push(line);
      }
      return;
    }

    flushPlain();

    if (decision === "new" && open && !disagreed) {
      flushOpen();
    }

    open ??= [];

    if (decision === "disagree") {
      disagreed = true;
    }

    open.push(line);
  });

  flushOpen();
  flushPlain();
  return blocks;
}

function buildLine(items: PdfTextItem[], shapes: PdfShape[], page: number): PdfLine | null {
  const content = items.filter((item) => item.text.trim()).sort((a, b) => a.x - b.x);

  if (content.length === 0) {
    return null;
  }

  const first = content[0];
  let marker = markerKind(first);
  let textItems = content;

  if (marker && content.length > 1) {
    textItems = content.slice(1);
  } else if (marker && onlyMarker(first.text)) {
    textItems = [];
  } else {
    const prefix = GLYPH_PREFIX.exec(first.text);

    if (prefix && prefix[0].length < first.text.length) {
      marker = "glyph";
      const used = prefix[0].length / first.text.length;
      textItems = [
        {
          ...first,
          text: first.text.slice(prefix[0].length),
          x: first.x + first.width * used,
          width: first.width * (1 - used),
        },
        ...content.slice(1),
      ];
    } else {
      marker = null;
    }
  }

  const text = joinItems(textItems).trim();

  if (!text) {
    return null;
  }

  const startX = Math.min(...content.map((item) => item.x));
  const textX = textItems[0]?.x ?? startX;
  const endX = Math.max(...textItems.map((item) => item.x + item.width));
  const fontItems = textItems.length > 0 ? textItems : content;
  const font = [...new Set(fontItems.map((item) => item.font).filter(Boolean))].join(", ");
  const height = first.height || 11;

  if (!marker && shapeBeside(textX, first.y, height, shapes)) {
    marker = "shape";
  }

  return {
    page,
    text,
    startX,
    endX,
    textX,
    y: first.y,
    font,
    marker,
  };
}

function classifyLine(
  line: PdfLine,
  previous: PdfLine | null,
  pageIndent: number | null,
  previousRight: number,
  inside: boolean,
  listTextX: number | null,
): "plain" | "new" | "continue" | "disagree" {
  const near = (x: number | null) => x !== null && Math.abs(line.textX - x) <= INDENT_TOLERANCE;
  const atIndent = inside ? near(listTextX) : near(pageIndent);
  const previousFull = previous ? isFull(previous, previousRight) : false;
  const previousShort = previous ? !previousFull : false;
  const layoutContinue = inside && atIndent && previousFull;
  const layoutNew = atIndent && previous !== null && previousShort;
  const markerAtIndent = line.marker !== null && (inside ? listTextX === null || atIndent : pageIndent === null || atIndent);

  if (line.marker && !markerAtIndent) {
    return "disagree";
  }

  // A marker starts a new bullet even when the line above reached the margin.
  // A wrap does not get its own marker, so the marker is the signal to trust.
  if (!line.marker && layoutNew) {
    return "disagree";
  }

  if (!line.marker && layoutContinue) {
    return "continue";
  }

  if (markerAtIndent) {
    return "new";
  }

  return "plain";
}

function mergePlain(lines: PdfLine[], right: Map<number, number>) {
  const merged: PdfLine[] = [];

  for (const line of lines) {
    const previous = merged[merged.length - 1];

    if (previous && continuesPlain(previous, line, right.get(previous.page) ?? previous.endX)) {
      merged[merged.length - 1] = {
        ...previous,
        text: joinPair(previous.text, line.text),
        endX: line.endX,
        page: line.page,
      };
      continue;
    }

    merged.push({ ...line });
  }

  return merged.map((line) => line.text);
}

function continuesPlain(previous: PdfLine, line: PdfLine, right: number) {
  if (!sameFont(previous.font, line.font) || splitTitleAndDates(previous.text).found || splitTitleAndDates(line.text).found) {
    return false;
  }

  const lowercaseWrap = !/[.!?:"”]$/.test(previous.text) && /^[a-z(“"]/.test(line.text);

  if (lowercaseWrap) {
    return true;
  }

  if (isResumeSection(line.text)) {
    return false;
  }

  return isFull(previous, right) && Math.abs(line.startX - previous.startX) <= INDENT_TOLERANCE;
}

function sameFont(left: string, right: string) {
  const fonts = new Set(left.split(",").map((font) => font.trim()).filter(Boolean));
  const other = right.split(",").map((font) => font.trim()).filter(Boolean);

  if (fonts.size === 0 || other.length === 0) {
    return true;
  }

  return other.some((font) => fonts.has(font));
}

function listIndent(lines: PdfLine[]) {
  const marked = lines.filter((line) => line.marker).map((line) => line.textX);

  if (marked.length > 0) {
    return median(marked);
  }

  const left = Math.min(...lines.map((line) => line.textX));
  const indented = lines.map((line) => line.textX).filter((x) => x >= left + 8);
  let best: number[] = [];

  for (const x of indented) {
    const cluster = indented.filter((other) => Math.abs(other - x) <= INDENT_TOLERANCE);

    if (cluster.length >= 2 && cluster.length > best.length) {
      best = cluster;
    }
  }

  return best.length > 0 ? median(best) : null;
}

function isFull(line: PdfLine, right: number) {
  return line.endX - line.textX >= FULL_TEXT_WIDTH && right - line.endX <= RAGGED_EDGE;
}

function joinBullet(lines: PdfLine[]) {
  return lines.reduce((text, line) => joinPair(text, line.text), "");
}

function joinPair(text: string, next: string) {
  if (!text) {
    return next;
  }

  if (text.endsWith("-") && /^[a-z]/.test(next)) {
    return `${text.slice(0, -1)}${next}`;
  }

  return `${text} ${next}`;
}

function joinItems(items: PdfTextItem[]) {
  let text = "";
  let previous: PdfTextItem | null = null;

  for (const item of items) {
    const piece = item.text.replace(/\s+/g, " ").trim();

    if (!piece) {
      continue;
    }

    if (!previous) {
      text = piece;
      previous = item;
      continue;
    }

    const gap = item.x - (previous.x + previous.width);
    const height = previous.height || item.height || 11;

    if (text.endsWith("-") && /^[a-z]/.test(piece) && gap < height * 1.5) {
      text = `${text.slice(0, -1)}${piece}`;
    } else if (gap > Math.max(1.2, height * 0.15) && !text.endsWith(" ")) {
      text = `${text} ${piece}`;
    } else {
      text = `${text}${piece}`;
    }

    previous = item;
  }

  return text;
}

function markerKind(item: PdfTextItem): BulletMarker | null {
  const text = item.text.trim();
  const chars = [...text];

  if (chars.length === 0 || chars.length > 2) {
    return null;
  }

  if (SYMBOL_FONT.test(item.font)) {
    return "symbol";
  }

  if (ONLY_GLYPH.test(text) && (GLYPH.test(text) || PRIVATE_USE.test(text) || chars.length === 1)) {
    return "glyph";
  }

  return null;
}

function onlyMarker(text: string) {
  return ONLY_GLYPH.test(text.trim());
}

function shapeBeside(textX: number, baseline: number, height: number, shapes: PdfShape[]) {
  const band = Math.max(height, 8);

  return shapes.some((shape) => {
    if (shape.width < 1 || shape.height < 1 || shape.width > 14 || shape.height > 14) {
      return false;
    }

    const gap = textX - (shape.x + shape.width);

    if (gap < -1.5 || gap > Math.max(18, band * 1.6)) {
      return false;
    }

    const center = shape.y + shape.height / 2;
    return Math.abs(center - (baseline + band * 0.35)) <= band * 0.9;
  });
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return sorted[middle];
  }

  return (sorted[middle - 1] + sorted[middle]) / 2;
}
