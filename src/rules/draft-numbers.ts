const TOKEN = /~?\$?\d[\d,]*(?:\.\d+)?\s?[kKmMbB]?%?/g;

function canonical(raw: string) {
  return raw.replace(/~/g, "").replace(/[$,%\s]/g, "").toLowerCase();
}

function sourceNumbers(sources: string[]) {
  return [...sources.join("\n").matchAll(TOKEN)].map((match) => canonical(match[0]));
}

export function stripUngivenNumbers(draft: string, sources: string[]) {
  const allowed = new Set(sourceNumbers(sources));
  const removed: string[] = [];
  const text = draft.replace(TOKEN, (token) => {
    const trimmed = token.trim();

    if (!/\d/.test(trimmed)) {
      return token;
    }

    if (allowed.has(canonical(trimmed))) {
      return token;
    }

    removed.push(trimmed);
    return "";
  });

  return {
    text: text.replace(/\s{2,}/g, " ").replace(/\s+([,.;])/g, "$1").trim(),
    removed,
  };
}
