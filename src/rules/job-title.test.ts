import { describe, expect, it } from "vitest";
import { resolveJobTitle } from "@/rules/job-title";

describe("job title", () => {
  it("keeps the posting title when the posting has one", () => {
    expect(resolveJobTitle("Product Designer", "AI Product Designer")).toBe("Product Designer");
  });

  it("uses the master resume target title when the posting has none", () => {
    expect(resolveJobTitle("  ", "AI Product Designer")).toBe("AI Product Designer");
  });

  it("asks when neither title exists", () => {
    expect(resolveJobTitle("", "  ")).toBe("");
  });
});
