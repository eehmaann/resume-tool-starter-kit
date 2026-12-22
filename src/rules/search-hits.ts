export type SearchHit = {
  url: string;
  title: string;
  snippet: string;
  date: string;
};

export function collectHits(value: unknown, hits: SearchHit[]) {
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
      date: hitDate(record),
    });
  }

  for (const child of Object.values(record)) {
    collectHits(child, hits);
  }
}

export function dedupeHits(hits: SearchHit[]) {
  const kept: SearchHit[] = [];
  const index = new Map<string, number>();

  for (const hit of hits) {
    if (!hit.url.startsWith("http")) {
      continue;
    }

    const at = index.get(hit.url);

    if (at === undefined) {
      index.set(hit.url, kept.length);
      kept.push({ ...hit });
      continue;
    }

    const current = kept[at];
    kept[at] = {
      url: current.url,
      title: current.title !== current.url ? current.title : hit.title,
      snippet: current.snippet || hit.snippet,
      date: current.date || hit.date,
    };
  }

  return kept;
}

function hitDate(record: Record<string, unknown>) {
  const direct =
    stringField(record, "date") ||
    stringField(record, "published_date") ||
    stringField(record, "age") ||
    stringField(record, "pageAge") ||
    stringField(record, "page_age");

  if (direct) {
    return direct;
  }

  const metadata = record.providerMetadata;

  if (!metadata || typeof metadata !== "object") {
    return "";
  }

  for (const value of Object.values(metadata as Record<string, unknown>)) {
    if (!value || typeof value !== "object") {
      continue;
    }

    const nested = value as Record<string, unknown>;
    const date =
      stringField(nested, "pageAge") ||
      stringField(nested, "page_age") ||
      stringField(nested, "date") ||
      stringField(nested, "published_date");

    if (date) {
      return date;
    }
  }

  return "";
}

function stringField(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === "string" ? value : "";
}
