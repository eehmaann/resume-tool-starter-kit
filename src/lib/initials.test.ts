import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("initials", () => {
  it("uses the first and last name", () => {
    expect(initials("Jordan Alvarez")).toBe("JA");
    expect(initials("  ada  lovelace ")).toBe("AL");
  });

  it("uses two letters when there is one name", () => {
    expect(initials("Jordan")).toBe("JO");
    expect(initials("")).toBe("");
  });
});
