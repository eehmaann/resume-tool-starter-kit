import { describe, expect, it } from "vitest";
import { keyHint } from "./key-hint";

describe("keyHint", () => {
  it("keeps only the last four characters of a long key", () => {
    expect(keyHint("sk-test-secret-4f2a")).toBe("4f2a");
  });

  it("hides a key that is too short to hint", () => {
    expect(keyHint("short")).toBeNull();
  });
});
