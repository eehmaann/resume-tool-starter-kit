import { unzipSync } from "fflate";
import type { DocumentBlock } from "@/rules/parse-resume";

export function readDocxBlocks(bytes: Uint8Array): DocumentBlock[] {
  const files = unzipSync(bytes);
  const xml = files["word/document.xml"];

  if (!xml) {
    throw new Error("This Word file has no document to read.");
  }

  const source = new TextDecoder().decode(xml);
  const blocks: DocumentBlock[] = [];

  for (const match of source.matchAll(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)) {
    const paragraph = match[0];
    const text = paragraphText(paragraph);

    if (!text) {
      continue;
    }

    const style = /<w:pStyle\b[^>]*w:val="([^"]+)"/.exec(paragraph)?.[1]?.toLowerCase() ?? "";
    const listed = /<w:numPr\b/.test(paragraph) || /^[•●◦∙·]\s+/.test(text);

    if (listed) {
      blocks.push({ role: "bullet", text: text.replace(/^[•●◦∙·]\s+/, "").trim() });
    } else if (style === "heading1" || style === "heading 1") {
      blocks.push({ role: "heading", text });
    } else if (style === "heading2" || style === "heading 2") {
      blocks.push({ role: "subhead", text });
    } else {
      blocks.push({ role: "body", text });
    }
  }

  return blocks;
}

function paragraphText(paragraph: string) {
  let text = "";

  for (const match of paragraph.matchAll(/<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>|<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)) {
    if (match[0].startsWith("<w:tab")) {
      text += "\t";
    } else if (match[0].startsWith("<w:br")) {
      text += "\n";
    } else {
      text += unescapeXml(match[1] ?? "");
    }
  }

  return text.replace(/\u00a0/g, " ").trim();
}

function unescapeXml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(Number.parseInt(code, 16)));
}
