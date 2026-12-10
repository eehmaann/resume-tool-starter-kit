export const applicationStatuses = [
  "Not applied yet",
  "Applied",
  "Interviewing",
  "Offer",
  "Rejected",
  "Withdrawn",
  "No response",
] as const;

export type ApplicationStatus = (typeof applicationStatuses)[number];

export const PAGE_SIZE = 25;

export function isApplicationStatus(value: string): value is ApplicationStatus {
  return (applicationStatuses as readonly string[]).includes(value);
}

export function jobsApplied(statuses: string[]) {
  return statuses.filter((status) => status !== "Not applied yet").length;
}

export function pageCount(total: number) {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

export function pageSlice<T>(rows: T[], page: number) {
  const safe = Math.min(Math.max(page, 1), pageCount(rows.length));
  const start = (safe - 1) * PAGE_SIZE;
  return { page: safe, rows: rows.slice(start, start + PAGE_SIZE) };
}

export function dayLabel(iso: string, today: Date) {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const that = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const days = Math.round((start - that) / 86_400_000);

  if (days === 0) {
    return "Today";
  }

  if (days === 1) {
    return "Yesterday";
  }

  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(date);
}

export function createdLabel(iso: string) {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}

export function monthSpan(start: string | null, end: string | null, current: boolean) {
  const left = monthYear(start);
  const right = current ? "Present" : monthYear(end);

  return [left, right].filter(Boolean).join(" – ");
}

function monthYear(iso: string | null) {
  if (!iso) {
    return "";
  }

  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

export type GapCheck = {
  missing: string[];
  company: string;
  at: string;
};

export function homeRecurringGaps(checks: GapCheck[]) {
  const total = checks.length;
  const counts = new Map<string, { label: string; count: number; company: string; at: string }>();

  for (const check of checks) {
    const seen = new Set<string>();

    for (const item of check.missing) {
      const label = item.trim();
      const key = label.toLowerCase();

      if (!key || seen.has(key)) {
        continue;
      }

      seen.add(key);
      const current = counts.get(key);
      const newer = !current || check.at > current.at;
      counts.set(key, {
        label: current && !newer ? current.label : label,
        count: (current?.count ?? 0) + 1,
        company: newer ? check.company : (current?.company ?? check.company),
        at: newer ? check.at : (current?.at ?? check.at),
      });
    }
  }

  return [...counts.values()]
    .filter((item) => item.count >= 2)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map((item) => ({
      label: item.label,
      count: item.count,
      total,
      company: item.company,
    }));
}
