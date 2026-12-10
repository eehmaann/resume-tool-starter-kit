import { describe, expect, it } from "vitest";
import { safeNextPath } from "./paths";

describe("safeNextPath", () => {
  it("keeps a path inside the app", () => {
    expect(safeNextPath("/master")).toBe("/master");
    expect(safeNextPath("/account/ai?x=1")).toBe("/account/ai?x=1");
  });

  it("rejects addresses that leave the app", () => {
    expect(safeNextPath("https://example.com")).toBe("/");
    expect(safeNextPath("//example.com")).toBe("/");
    expect(safeNextPath("/signin")).toBe("/");
    expect(safeNextPath("/auth/callback")).toBe("/");
  });
});
