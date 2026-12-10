import { readDocxBlocks } from "@/lib/read-docx";
import { readPdf } from "@/lib/read-pdf";
import { blocksFromPlainText, type DocumentBlock } from "@/rules/parse-resume";

export async function readDocumentFile(name: string, bytes: Uint8Array): Promise<{
  blocks: DocumentBlock[];
  text: string;
}> {
  const lower = name.toLowerCase();

  if (lower.endsWith(".docx")) {
    const blocks = readDocxBlocks(bytes);
    return { blocks, text: blocks.map((block) => block.text).join("\n") };
  }

  if (lower.endsWith(".pdf")) {
    const read = await readPdf(bytes);
    return { blocks: read.blocks, text: read.text };
  }

  const text = new TextDecoder().decode(bytes);
  return { blocks: blocksFromPlainText(text), text };
}
