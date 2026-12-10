import { describe, expect, it } from "vitest";
import { describeProviderFailure } from "./errors";

const secret = "sk-test-secret-value";

describe("describeProviderFailure", () => {
  it("refuses a model that cannot return structured answers", () => {
    expect(
      describeProviderFailure(
        { name: "AI_NoObjectGeneratedError", message: secret },
        secret,
      ),
    ).toMatch(/No structured answers/);
  });

  it("names a rejected key, a missing model, and a rate limit", () => {
    expect(describeProviderFailure({ statusCode: 401, message: secret }, secret)).toMatch(
      /Key not accepted/,
    );
    expect(
      describeProviderFailure({ statusCode: 404, message: `missing ${secret}` }, secret),
    ).toMatch(/Model not found/);
    expect(describeProviderFailure({ statusCode: 429 }, secret)).toMatch(/rate limited/i);
  });

  it("says a timeout is a slow read, not a bad key", () => {
    expect(describeProviderFailure({ name: "TimeoutError", message: "The operation was aborted due to timeout" }, secret)).toMatch(
      /took too long/,
    );
    expect(
      describeProviderFailure({ name: "TimeoutError", message: `aborted ${secret}` }, secret),
    ).not.toContain(secret);
  });

  it("does not echo the key", () => {
    const message = describeProviderFailure(
      { message: `invalid api key ${secret}` },
      secret,
    );

    expect(message).not.toContain(secret);
  });
});
