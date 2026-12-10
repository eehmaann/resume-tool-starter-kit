import "server-only";

import { generateText, type ToolSet } from "ai";
import type { LanguageModel } from "ai";

export type SearchHit = {
  url: string;
  title: string;
  snippet: string;
  date: string;
};

const skippedNote =
  "Company research was skipped. This model can't search, and no search service is saved in AI settings. The fit check will say so.";

export async function searchCompany(
  model: LanguageModel,
  tools: ToolSet | null,
  searchKey: { provider: "tavily" | "brave"; key: string } | null,
  query: string,
) {
  if (tools) {
    const hits = await searchWithProvider(model, tools, query);

    if (hits.length > 0) {
      return { hits, note: null as string | null };
    }
  }

  if (searchKey?.provider === "tavily") {
    return { hits: await searchTavily(searchKey.key, query), note: null as string | null };
  }

  if (searchKey?.provider === "brave") {
    return { hits: await searchBrave(searchKey.key, query), note: null as string | null };
  }

  return { hits: [] as SearchHit[], note: skippedNote };
}

async function searchWithProvider(model: LanguageModel, tools: ToolSet, query: string) {
  try {
    const result = await generateText({
      model,
      tools,
      prompt: `Search for this company and the clues below. Use the web search tool. ${query}`,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(25_000),
    });
    const hits: SearchHit[] = [];
    collectHits(result.steps, hits);
    collectHits(result.content, hits);
    return dedupe(hits);
  } catch {
    return [];
  }
}

async function searchTavily(key: string, query: string) {
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: key, query, max_results: 5 }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    return [];
  }

  const body = (await response.json()) as { results?: { url?: string; title?: string; content?: string; published_date?: string }[] };
  return dedupe(
    (body.results ?? []).map((item) => ({
      url: item.url ?? "",
      title: item.title ?? "",
      snippet: item.content ?? "",
      date: item.published_date ?? "",
    })),
  );
}

async function searchBrave(key: string, query: string) {
  const response = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`, {
    headers: { Accept: "application/json", "X-Subscription-Token": key },
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    return [];
  }

  const body = (await response.json()) as {
    web?: { results?: { url?: string; title?: string; description?: string; age?: string }[] };
  };

  return dedupe(
    (body.web?.results ?? []).map((item) => ({
      url: item.url ?? "",
      title: item.title ?? "",
      snippet: item.description ?? "",
      date: item.age ?? "",
    })),
  );
}

function collectHits(value: unknown, hits: SearchHit[]) {
  if (!value || typeof value !== "object") {
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectHits(item, hits);
    }
    return;
  }

  const record = value as Record<string, unknown>;
  const url = stringField(record, "url") || stringField(record, "link");

  if (url.startsWith("http")) {
    hits.push({
      url,
      title: stringField(record, "title") || url,
      snippet: stringField(record, "snippet") || stringField(record, "content") || stringField(record, "description"),
      date: stringField(record, "date") || stringField(record, "published_date") || stringField(record, "age"),
    });
  }

  for (const child of Object.values(record)) {
    collectHits(child, hits);
  }
}

function stringField(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === "string" ? value : "";
}

function dedupe(hits: SearchHit[]) {
  const seen = new Set<string>();
  return hits.filter((hit) => {
    if (!hit.url.startsWith("http") || seen.has(hit.url)) {
      return false;
    }

    seen.add(hit.url);
    return true;
  });
}
