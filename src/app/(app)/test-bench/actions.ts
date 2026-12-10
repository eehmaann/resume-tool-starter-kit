"use server";

import { readPdf } from "@/lib/read-pdf";
import type { PdfLine } from "@/rules/pdf-lines";
import type { DocumentBlock } from "@/rules/parse-resume";

const MAX_BYTES = 8 * 1024 * 1024;

export type BenchState = {
  error?: string;
  fileName?: string;
  lines: PdfLine[];
  blocks: DocumentBlock[];
};

export async function inspectPdf(_state: BenchState, formData: FormData): Promise<BenchState> {
  const file = formData.get("file");

  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a PDF.", lines: [], blocks: [] };
  }

  if (!file.name.toLowerCase().endsWith(".pdf")) {
    return { error: "Choose a PDF.", lines: [], blocks: [] };
  }

  if (file.size > MAX_BYTES) {
    return { error: "That PDF is larger than 8 MB.", lines: [], blocks: [] };
  }

  try {
    const read = await readPdf(new Uint8Array(await file.arrayBuffer()));
    return { fileName: file.name, lines: read.lines, blocks: read.blocks };
  } catch {
    return { error: "This PDF could not be read.", lines: [], blocks: [] };
  }
}
