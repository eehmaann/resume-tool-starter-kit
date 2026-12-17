import { describe, expect, it } from "vitest";
import { documentChunks } from "@/rules/document-chunks";

describe("document chunks", () => {
  it("keeps a short document in one part", () => {
    expect(documentChunks("A short case study.", 100)).toEqual(["A short case study."]);
  });

  it("keeps every paragraph of a longer document", () => {
    const paragraphs = Array.from({ length: 20 }, (_, index) => `Paragraph ${index} about journey mapping.`);
    const chunks = documentChunks(paragraphs.join("\n\n"), 180);
    const joined = chunks.join("\n");

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 180)).toBe(true);

    for (const paragraph of paragraphs) {
      expect(joined).toContain(paragraph);
    }
  });
});
