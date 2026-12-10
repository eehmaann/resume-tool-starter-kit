const UNSTRUCTURED =
  "No structured answers: this model can't be used. Pick a newer one from the same provider.";
const KEY_REJECTED =
  "Key not accepted: check you copied all of it and picked the right provider.";
const MODEL_MISSING =
  "Model not found: check the spelling against your provider's list.";
const RATE_LIMITED =
  "Out of credit or rate limited: add credit or wait, then test again.";
const TIMED_OUT = "This took too long to read. Try it again.";
const GENERIC =
  "The connection failed. Check the provider, model, and key, then try again.";

export type ProviderFailure = {
  name?: string;
  statusCode?: number;
  message?: string;
};

function scrubbedMessage(failure: ProviderFailure, secret: string) {
  const message = failure.message ?? "";

  if (!secret) {
    return message.toLowerCase();
  }

  return message.split(secret).join("").toLowerCase();
}

export function describeProviderFailure(failure: ProviderFailure, secret: string) {
  const name = failure.name ?? "";

  if (name.includes("NoObjectGenerated") || name.includes("NoOutputGenerated")) {
    return UNSTRUCTURED;
  }

  if (name === "TimeoutError") {
    return TIMED_OUT;
  }

  if (failure.statusCode === 401 || failure.statusCode === 403) {
    return KEY_REJECTED;
  }

  if (failure.statusCode === 404 || name.includes("NoSuchModel")) {
    return MODEL_MISSING;
  }

  if (failure.statusCode === 402 || failure.statusCode === 429) {
    return RATE_LIMITED;
  }

  const message = scrubbedMessage(failure, secret);

  if (message.includes("timeout") || message.includes("timed out")) {
    return TIMED_OUT;
  }

  if (
    message.includes("api key") ||
    message.includes("unauthorized") ||
    message.includes("authentication")
  ) {
    return KEY_REJECTED;
  }

  if (message.includes("model") && message.includes("not found")) {
    return MODEL_MISSING;
  }

  if (
    message.includes("rate limit") ||
    message.includes("credit") ||
    message.includes("quota") ||
    message.includes("billing")
  ) {
    return RATE_LIMITED;
  }

  if (message.includes("json") || message.includes("structured")) {
    return UNSTRUCTURED;
  }

  return GENERIC;
}
