const BLOCKED_PATHS = new Set(["/signin", "/signup"]);

export function safeNextPath(value: unknown, fallback = "/") {
  if (typeof value !== "string") {
    return fallback;
  }

  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }

  const path = value.split("?")[0];

  if (BLOCKED_PATHS.has(path) || path.startsWith("/auth/")) {
    return fallback;
  }

  return value;
}

export function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
