import { describe, expect, it } from "vitest";
import { collectHits, dedupeHits, type SearchHit } from "@/rules/search-hits";

describe("search hits", () => {
  it("reads Anthropic pageAge from a search result and from source metadata", () => {
    const hits: SearchHit[] = [];

    collectHits(
      [
        {
          url: "https://socure.example/about",
          title: "About Socure",
          pageAge: "April 2, 2026",
          encryptedContent: "not readable",
        },
        {
          type: "source",
          url: "https://socure.example/news",
          title: "Socure news",
          providerMetadata: { anthropic: { pageAge: "March 18, 2026" } },
        },
      ],
      hits,
    );

    expect(dedupeHits(hits)).toEqual([
      {
        url: "https://socure.example/about",
        title: "About Socure",
        snippet: "",
        date: "April 2, 2026",
      },
      {
        url: "https://socure.example/news",
        title: "Socure news",
        snippet: "",
        date: "March 18, 2026",
      },
    ]);
  });

  it("keeps a later date when the first copy of a URL had none", () => {
    expect(
      dedupeHits([
        { url: "https://socure.example/about", title: "About", snippet: "", date: "" },
        { url: "https://socure.example/about", title: "About Socure", snippet: "Identity checks.", date: "April 2, 2026" },
      ]),
    ).toEqual([
      {
        url: "https://socure.example/about",
        title: "About",
        snippet: "Identity checks.",
        date: "April 2, 2026",
      },
    ]);
  });
});
