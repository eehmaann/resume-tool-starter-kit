import "server-only";

import { lookup } from "node:dns/promises";
import { generateText, type ToolSet } from "ai";
import type { LanguageModel } from "ai";
import { collectHits, dedupeHits, type SearchHit } from "@/rules/search-hits";
import { htmlToText, isBlockedHost, isPublicPostingUrl } from "@/rules/read-posting";

export type { SearchHit };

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
      return { hits: await fillMissingSnippets(hits), note: null as string | null };
    }
  }

  if (searchKey?.provider === "tavily") {
    return { hits: await fillMissingSnippets(await searchTavily(searchKey.key, query)), note: null as string | null };
  }

  if (searchKey?.provider === "brave") {
    return { hits: await fillMissingSnippets(await searchBrave(searchKey.key, query)), note: null as string | null };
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
    collectHits("sources" in result ? result.sources : [], hits);
    return dedupeHits(hits);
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
  return dedupeHits(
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

  return dedupeHits(
    (body.web?.results ?? []).map((item) => ({
      url: item.url ?? "",
      title: item.title ?? "",
      snippet: item.description ?? "",
      date: item.age ?? "",
    })),
  );
}

async function fillMissingSnippets(hits: SearchHit[]) {
  return Promise.all(
    hits.map(async (hit) => {
      if (hit.snippet.trim()) {
        return hit;
      }

      const snippet = await readPublicPage(hit.url);
      return snippet ? { ...hit, snippet } : hit;
    }),
  );
}

async function readPublicPage(value: string) {
  if (!isPublicPostingUrl(value)) {
    return "";
  }

  let current = new URL(value);

  try {
    for (let hop = 0; hop < 4; hop += 1) {
      if (await resolvesToPrivate(current.hostname)) {
        return "";
      }

      const response = await fetch(current, {
        redirect: "manual",
        headers: { "User-Agent": "ResumeTool/1.0" },
        signal: AbortSignal.timeout(8_000),
      });
      const location = response.headers.get("location");

      if (location && response.status >= 300 && response.status < 400) {
        current = new URL(location, current);
        if (!isPublicPostingUrl(current.toString())) {
          return "";
        }
        continue;
      }

      if (!response.ok) {
        return "";
      }

      return htmlToText(await response.text()).slice(0, 1_200);
    }
  } catch {
    return "";
  }

  return "";
}

async function resolvesToPrivate(hostname: string) {
  if (isBlockedHost(hostname)) {
    return true;
  }

  try {
    const addresses = await lookup(hostname, { all: true });
    return addresses.some((item) => isBlockedHost(item.address));
  } catch {
    return true;
  }
}
