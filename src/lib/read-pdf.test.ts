import { describe, expect, it } from "vitest";
import { readPdf, readPdfText } from "@/lib/read-pdf";

function samplePdf(text: string, raw = false) {
  const stream = raw ? text : `BT /F1 24 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n",
    "2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n",
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n",
    `4 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream\nendobj\n`,
    "5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n",
  ];
  let body = "%PDF-1.4\n";
  const offsets = [0];

  for (const object of objects) {
    offsets.push(Buffer.byteLength(body));
    body += object;
  }

  const xrefAt = Buffer.byteLength(body);
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;

  for (let index = 1; index < offsets.length; index += 1) {
    xref += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }

  body += `${xref}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xrefAt}\n%%EOF`;
  return Buffer.from(body);
}

describe("readPdfText", () => {
  it("reads the text and leaves the original file bytes usable", async () => {
    const bytes = new Uint8Array(samplePdf("Hello from the upload"));
    const text = await readPdfText(bytes);

    expect(text).toContain("Hello from the upload");
    expect(bytes.byteLength).toBeGreaterThan(0);
    expect(bytes.buffer.detached).toBe(false);
    expect(() => new Blob([Buffer.from(bytes)])).not.toThrow();
  });

  it("reads a filled square beside a line as a bullet marker", async () => {
    const stream = "72 702 5 5 re f\nBT /F1 11 Tf 90 700 Td (Redesigned clinic onboarding) Tj ET\n";
    const bytes = new Uint8Array(samplePdf(stream, true));
    const read = await readPdf(bytes);

    expect(read.lines.map((line) => [line.text, line.marker, line.font])).toEqual([
      ["Redesigned clinic onboarding", "shape", "Helvetica"],
    ]);
    expect(read.blocks).toEqual([{ role: "bullet", text: "Redesigned clinic onboarding" }]);
    expect(bytes.buffer.detached).toBe(false);
  });
});
