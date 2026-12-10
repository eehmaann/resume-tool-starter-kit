import type { DeleteMasterChoice } from "@/lib/master-types";

export function deleteMasterChoice(isDefault: boolean, otherCount: number): DeleteMasterChoice {
  if (!isDefault) {
    return "delete";
  }

  if (otherCount > 0) {
    return "choose-another";
  }

  return "clear-only";
}

export function groupJobsByCompany<T extends { company: string; position: number }>(jobs: T[]) {
  const groups = new Map<string, { label: string; jobs: T[] }>();
  const ordered = [...jobs].sort((a, b) => a.position - b.position);

  for (const job of ordered) {
    const label = job.company.trim() || "Untitled";
    const key = label.toLowerCase();
    const existing = groups.get(key);

    if (existing) {
      existing.jobs.push(job);
    } else {
      groups.set(key, { label, jobs: [job] });
    }
  }

  return [...groups.values()];
}

export function formatMonth(value: string | null) {
  if (!value) {
    return "";
  }

  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatJobDates(start: string | null, end: string | null, isCurrent: boolean) {
  const startLabel = formatMonth(start);
  const endLabel = isCurrent ? "Today" : formatMonth(end);

  if (!startLabel && !endLabel) {
    return "";
  }

  if (!startLabel) {
    return endLabel;
  }

  if (!endLabel) {
    return startLabel;
  }

  return `${startLabel} – ${endLabel}`;
}

export function toMonthInput(value: string | null) {
  if (!value) {
    return "";
  }

  return value.slice(0, 7);
}

export function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}
