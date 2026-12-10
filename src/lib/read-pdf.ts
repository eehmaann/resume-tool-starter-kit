import { getDocumentProxy, getResolvedPDFJS } from "unpdf";
import { blocksFromPdfLines, linesFromItems, type PdfLine, type PdfShape, type PdfTextItem } from "@/rules/pdf-lines";
import type { DocumentBlock } from "@/rules/parse-resume";

type Matrix = { a: number; b: number; c: number; d: number; e: number; f: number };

const FILL = new Set(["fill", "eoFill", "fillStroke", "eoFillStroke", "closeFillStroke", "closeEOFillStroke", "rawFillPath"]);

export async function readPdfText(bytes: Uint8Array) {
  const read = await readPdf(bytes);
  return read.text;
}

export async function readPdf(bytes: Uint8Array): Promise<{ text: string; blocks: DocumentBlock[]; lines: PdfLine[] }> {
  // PDF.js can take ownership of the buffer it is given. Hand it a copy so the
  // original can still be stored, and skip the wasm decoder, which detaches
  // that buffer and then tries to read it again.
  const owned = new Uint8Array(bytes);
  const pdf = await getDocumentProxy(owned, { useWasm: false });

  try {
    const pdfjs = await getResolvedPDFJS();
    const lines: PdfLine[] = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const operators = await page.getOperatorList();
      const fonts = await fontNames(page, content);
      lines.push(...linesFromItems(textItems(content, fonts), filledShapes(operators, pdfjs.OPS), pageNumber));
    }

    const blocks = blocksFromPdfLines(lines);
    return { text: blocks.map((block) => block.text).join("\n"), blocks, lines };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

async function fontNames(
  page: { commonObjs?: { get: (id: string) => Promise<{ loadedName?: string }> } },
  content: { items: unknown[]; styles: Record<string, { fontFamily?: string }> },
) {
  const names = new Map<string, string>();

  for (const item of content.items) {
    if (!isTextItem(item) || names.has(item.fontName)) {
      continue;
    }

    let loaded = "";

    try {
      loaded = (await page.commonObjs?.get(item.fontName))?.loadedName ?? "";
    } catch {
      loaded = "";
    }

    names.set(item.fontName, loaded || content.styles[item.fontName]?.fontFamily || "");
  }

  return names;
}

function textItems(
  content: { items: unknown[] },
  fonts: Map<string, string>,
): PdfTextItem[] {
  const items: PdfTextItem[] = [];

  for (const item of content.items) {
    if (!isTextItem(item) || !item.str) {
      continue;
    }

    const [a, b, c, d, x, y] = item.transform;
    items.push({
      text: item.str,
      x,
      y,
      width: item.width,
      height: item.height || Math.hypot(c, d) || Math.hypot(a, b) || 11,
      font: fonts.get(item.fontName) ?? "",
    });
  }

  return items;
}

function filledShapes(operators: { fnArray: number[]; argsArray: unknown[] }, ops: Record<string, number>) {
  const shapes: PdfShape[] = [];
  const stack: Matrix[] = [];
  let current = identity();
  const fillOps = new Set(
    [...FILL].map((name) => ops[name]).filter((code): code is number => typeof code === "number"),
  );

  operators.fnArray.forEach((fn, index) => {
    const args = operators.argsArray[index];

    if (fn === ops.save) {
      stack.push(current);
      return;
    }

    if (fn === ops.restore) {
      current = stack.pop() ?? identity();
      return;
    }

    if (fn === ops.transform) {
      const matrix = numbers(args);

      if (matrix && matrix.length >= 6) {
        current = multiply(current, {
          a: matrix[0],
          b: matrix[1],
          c: matrix[2],
          d: matrix[3],
          e: matrix[4],
          f: matrix[5],
        });
      }

      return;
    }

    if (fn === ops.constructPath) {
      const list = arrayOf(args);
      const paint = list[0];
      const box = numbers(list[2]);

      if (typeof paint === "number" && fillOps.has(paint) && box && box.length >= 4) {
        pushShape(shapes, boxOf(box[0], box[1], box[2], box[3], current));
      }

      return;
    }

    if (fn === ops.rectangle) {
      const box = numbers(args);

      if (!box || box.length < 4) {
        return;
      }

      const next = operators.fnArray[index + 1];

      if (typeof next === "number" && fillOps.has(next)) {
        pushShape(shapes, boxOf(box[0], box[1], box[0] + box[2], box[1] + box[3], current));
      }
    }
  });

  return shapes;
}

function pushShape(shapes: PdfShape[], shape: PdfShape) {
  if (shape.width >= 1 && shape.height >= 1 && shape.width <= 14 && shape.height <= 14) {
    shapes.push(shape);
  }
}

function boxOf(x0: number, y0: number, x1: number, y1: number, matrix: Matrix): PdfShape {
  const corners = [apply(matrix, x0, y0), apply(matrix, x1, y0), apply(matrix, x0, y1), apply(matrix, x1, y1)];
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  const left = Math.min(...xs);
  const bottom = Math.min(...ys);

  return {
    x: left,
    y: bottom,
    width: Math.max(...xs) - left,
    height: Math.max(...ys) - bottom,
  };
}

function identity(): Matrix {
  return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
}

function multiply(left: Matrix, right: Matrix): Matrix {
  return {
    a: left.a * right.a + left.c * right.b,
    b: left.b * right.a + left.d * right.b,
    c: left.a * right.c + left.c * right.d,
    d: left.b * right.c + left.d * right.d,
    e: left.a * right.e + left.c * right.f + left.e,
    f: left.b * right.e + left.d * right.f + left.f,
  };
}

function apply(matrix: Matrix, x: number, y: number) {
  return { x: matrix.a * x + matrix.c * y + matrix.e, y: matrix.b * x + matrix.d * y + matrix.f };
}

function numbers(value: unknown) {
  if (!value || typeof value !== "object" || !("length" in value)) {
    return null;
  }

  const list = value as ArrayLike<unknown>;
  const result: number[] = [];

  for (let index = 0; index < list.length; index += 1) {
    if (typeof list[index] !== "number") {
      return null;
    }

    result.push(list[index] as number);
  }

  return result;
}

function arrayOf(value: unknown) {
  if (!value || typeof value !== "object" || !("length" in value)) {
    return [];
  }

  return Array.from(value as ArrayLike<unknown>);
}

function isTextItem(item: unknown): item is {
  str: string;
  width: number;
  height: number;
  transform: [number, number, number, number, number, number];
  fontName: string;
} {
  return typeof item === "object" && item !== null && "str" in item && "transform" in item;
}
