const MONTHS: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sept: 9,
  sep: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const MONTH_WORD =
  "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec";

const MONTH_YEAR = `(?:${MONTH_WORD})\\.?\\s+\\d{4}`;
const CURRENT = "Present|Current|Now|Ongoing";
const RANGE = new RegExp(
  `(${MONTH_YEAR})\\s*[\\u2010-\\u2015-]\\s*((?:${MONTH_YEAR})|${CURRENT})\\s*$`,
  "i",
);
const YEAR_RANGE = new RegExp(
  `\\b((?:19|20)\\d{2})\\s*[\\u2010-\\u2015-]\\s*((?:19|20)\\d{2}|${CURRENT})\\s*$`,
  "i",
);
const START_ONLY = new RegExp(`(${MONTH_YEAR})\\s*[\\u2010-\\u2015-]\\s*$`, "i");

export type ReadMonth = {
  iso: string | null;
  unclear: boolean;
  current: boolean;
};

export function formatMonth(iso: string) {
  const [year, month] = iso.split("-");
  const index = Number(month) - 1;

  if (!year || index < 0 || index > 11) {
    return iso;
  }

  return `${SHORT[index]} ${year}`;
}

export function readMonthYear(raw: string): ReadMonth {
  const text = raw.trim();

  if (!text) {
    return { iso: null, unclear: true, current: false };
  }

  if (new RegExp(`^(${CURRENT})$`, "i").test(text)) {
    return { iso: null, unclear: false, current: true };
  }

  const match = new RegExp(`^(${MONTH_WORD})\\.?\\s+(\\d{4})$`, "i").exec(text);
  const month = match ? MONTHS[match[1].toLowerCase()] : undefined;

  if (!match || !month) {
    return { iso: null, unclear: true, current: false };
  }

  return {
    iso: `${match[2]}-${String(month).padStart(2, "0")}-01`,
    unclear: false,
    current: false,
  };
}

export function splitTitleAndDates(line: string) {
  const tabbed = line.split("\t").map((part) => part.trim()).filter(Boolean);
  const source = tabbed.length > 1 ? tabbed[tabbed.length - 1] : line.trim();
  const titleFromTab = tabbed.length > 1 ? tabbed.slice(0, -1).join(" ").trim() : "";
  const ranged = RANGE.exec(source);
  const yearsOnly = YEAR_RANGE.exec(source);

  if (ranged) {
    const start = readMonthYear(ranged[1]);
    const end = readMonthYear(ranged[2]);
    const title = (titleFromTab || source.slice(0, ranged.index)).trim();

    return {
      title,
      start,
      end,
      found: true,
    };
  }

  if (yearsOnly) {
    const title = (titleFromTab || source.slice(0, yearsOnly.index)).trim();

    return {
      title,
      start: { iso: null, unclear: true, current: false } satisfies ReadMonth,
      end: { iso: null, unclear: true, current: false } satisfies ReadMonth,
      found: true,
    };
  }

  const startOnly = START_ONLY.exec(source);

  if (startOnly) {
    return {
      title: (titleFromTab || source.slice(0, startOnly.index)).trim(),
      start: readMonthYear(startOnly[1]),
      end: { iso: null, unclear: true, current: false } satisfies ReadMonth,
      found: true,
    };
  }

  return {
    title: titleFromTab || line.trim(),
    start: { iso: null, unclear: true, current: false } satisfies ReadMonth,
    end: { iso: null, unclear: true, current: false } satisfies ReadMonth,
    found: false,
  };
}

export function rangesOverlap(
  startA: string | null,
  endA: string | null,
  currentA: boolean,
  startB: string | null,
  endB: string | null,
  currentB: boolean,
) {
  if (!startA || !startB) {
    return false;
  }

  const finishA = currentA ? "9999-12-31" : endA;
  const finishB = currentB ? "9999-12-31" : endB;

  if (!finishA || !finishB) {
    return false;
  }

  return startA <= finishB && startB <= finishA;
}
