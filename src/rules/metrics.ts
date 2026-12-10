export type MetricSeverity = "pass" | "warning" | "rejected" | "suggestion";

export type MetricIssue = {
  code: string;
  severity: MetricSeverity;
  message: string;
  numberRaw?: string;
};

export type NumberDecision = {
  raw: string;
  choice: "exact" | "estimate";
};

type FoundNumber = {
  raw: string;
  kind: "percent" | "money" | "count" | "duration";
  value: number;
  round: boolean;
  estimated: boolean;
  scope: boolean;
};

const QUANTITATIVE_VERB =
  /\b(reduced|cut|decreased|lowered|grew|increased|saved|raised)\b/i;
const REDUCTION_VERB = /\b(reduced|cut|decreased|lowered)\b/i;
const SCOPE_VERB = /\b(managed|led|oversaw|supervised)\b/i;
const PERIOD =
  /\b(year|years|quarter|quarters|month|months|week|weeks|day|days|annually|per year|over)\b|\bin 20\d{2}\b/i;

const NUMBER_PATTERN =
  /~?\$\d{1,3}(?:,\d{3})+(?:\.\d+)?|~?\$\d+(?:\.\d+)?\s?[kKmMbB]|~?\d+(?:\.\d+)?%|~?\d+(?:\.\d+)?(?:\s+(?:minutes?|hours?|days?|weeks?|months?|years?|tickets?|clients?|engineers?|people|agents?))?/gi;

function clean(raw: string) {
  return raw.replace(/^~/, "").replace(/\s+/g, " ").trim();
}

function numericValue(raw: string) {
  const body = clean(raw).replace(/^\$/, "").replace(/,/g, "");
  const match = /^(\d+(?:\.\d+)?)/.exec(body);
  return match ? Number(match[1]) : Number.NaN;
}

function isRound(raw: string, kind: FoundNumber["kind"], value: number) {
  const body = clean(raw);

  if (raw.trim().startsWith("~")) {
    return false;
  }

  if (kind === "duration") {
    return false;
  }

  if (kind === "percent") {
    return Number.isInteger(value) && value % 5 === 0;
  }

  if (kind === "money") {
    if (/,/.test(body)) {
      return false;
    }

    return /[kKmMbB]$/.test(body.replace(/\s/g, "")) && Number.isInteger(value);
  }

  return Number.isInteger(value) && value % 5 === 0 && !/^20\d{2}$/.test(body);
}

function kindFor(raw: string): FoundNumber["kind"] {
  if (raw.includes("%")) {
    return "percent";
  }

  if (raw.includes("$")) {
    return "money";
  }

  if (/\b(minutes?|hours?|days?|weeks?|months?|years?)\b/i.test(raw)) {
    return "duration";
  }

  return "count";
}

function parseNumbers(text: string): FoundNumber[] {
  const found: FoundNumber[] = [];
  const ranking = /\btop\s+\d+\b|\b\d+\s+of\s+\d+\b/i.test(text);
  const scopeSentence = SCOPE_VERB.test(text) && !ranking;

  for (const match of text.matchAll(NUMBER_PATTERN)) {
    const raw = match[0].trim();

    if (!/\d/.test(raw)) {
      continue;
    }

    const value = numericValue(raw);

    if (Number.isNaN(value)) {
      continue;
    }

    const kind = kindFor(raw);
    const scope =
      scopeSentence &&
      (kind === "money" || kind === "count") &&
      !raw.includes("%");

    found.push({
      raw,
      kind,
      value,
      round: isRound(raw, kind, value) && !scope,
      estimated: raw.startsWith("~"),
      scope,
    });
  }

  return found;
}

function moneyValue(raw: string) {
  const body = clean(raw).replace(/^\$/, "").replace(/,/g, "");
  const match = /^(\d+(?:\.\d+)?)([kKmM])?/.exec(body);

  if (!match) {
    return Number.NaN;
  }

  const amount = Number(match[1]);
  const suffix = match[2]?.toLowerCase();

  if (suffix === "k") {
    return amount * 1_000;
  }

  if (suffix === "m") {
    return amount * 1_000_000;
  }

  return amount;
}

export function checkMetrics(
  text: string,
  options: {
    confidential?: boolean;
    types?: string[];
    decisions?: NumberDecision[];
    noNumberKind?: "quantitative" | "qualitative" | "borderline" | "has-number";
  } = {},
): MetricIssue[] {
  const issues: MetricIssue[] = [];
  const numbers = parseNumbers(text);
  const answered = new Set((options.decisions ?? []).map((item) => item.raw));
  const types = options.types ?? [];
  const confidential = options.confidential ?? false;

  for (const number of numbers) {
    if (number.kind === "percent" && number.value > 100 && REDUCTION_VERB.test(text)) {
      issues.push({
        code: "impossible",
        severity: "rejected",
        message: `Reduced by more than 100% isn't possible. ${number.raw} has to be wrong.`,
        numberRaw: number.raw,
      });
    }
  }

  const impossible = new Set(
    issues.filter((issue) => issue.code === "impossible").map((issue) => issue.numberRaw),
  );

  for (const number of numbers) {
    if (!number.round || number.scope || impossible.has(number.raw) || answered.has(number.raw)) {
      continue;
    }

    issues.push({
      code: "round",
      severity: "warning",
      message: `Is ${number.raw} an exact figure or your best estimate? Either is fine. Estimates show with a ~ so they stay honest.`,
      numberRaw: number.raw,
    });
  }

  const range = /from\s+(~?\$?\d[\d,]*(?:\.\d+)?\s?[kKmM]?)\s+to\s+(~?\$?\d[\d,]*(?:\.\d+)?\s?[kKmM]?)/i.exec(
    text,
  );
  const percent = numbers.find((number) => number.kind === "percent");

  if (range && percent) {
    const from = moneyValue(range[1]);
    const to = moneyValue(range[2]);

    if (from > 0) {
      const actual = Math.abs(from - to) / from * 100;

      if (Math.abs(actual - percent.value) > 1) {
        issues.push({
          code: "contradiction",
          severity: "warning",
          message: `Which number is right? ${percent.raw} is not the change from ${range[1].trim()} to ${range[2].trim()}.`,
        });
      }
    }
  }

  const unit = /\b(improved|increased|grew)\b[^.]*?\bby\s+(\d+(?:\.\d+)?)\s+(days?|weeks?|months?|years?)\b/i.exec(
    text,
  );

  if (unit && !/\b(faster|sooner|from)\b/i.test(text)) {
    issues.push({
      code: "unit",
      severity: "warning",
      message: `Is that ${unit[2]} ${unit[3]} faster, or from one number of ${unit[3]} to another?`,
    });
  }

  const rising = /\b(increased|grew|raised)\b/i.test(text);
  const falling = REDUCTION_VERB.test(text);
  const wentUp = range ? moneyValue(range[2]) > moneyValue(range[1]) : rising;
  const wentDown = range ? moneyValue(range[2]) < moneyValue(range[1]) : falling;

  if (types.includes("Decreasing") && wentUp && !falling) {
    issues.push({
      code: "direction",
      severity: "warning",
      message: "This reads as a decrease, but the number went up. Which is right?",
    });
  }

  if (types.includes("Increasing") && wentDown && !rising) {
    issues.push({
      code: "direction",
      severity: "warning",
      message: "This reads as an increase, but the number went down. Which is right?",
    });
  }

  if (
    /\b\d[\d,]*\s+(tickets?|calls|cases|requests)\s+(a|per)\s+(day|week|month)\b/i.test(text) &&
    !/\b(average|target|compared|versus|vs\.?|more than)\b/i.test(text)
  ) {
    issues.push({
      code: "volume",
      severity: "warning",
      message: "How does that volume compare with the team average or the target?",
    });
  }

  const hasChange = percent !== undefined || QUANTITATIVE_VERB.test(text);
  const hasBaseline = range !== null;

  if (hasChange && !PERIOD.test(text) && numbers.length > 0) {
    issues.push({
      code: "timeframe",
      severity: "suggestion",
      message: "Would you like to add the period this change covers?",
    });
  }

  if (confidential && numbers.some((number) => number.kind === "money")) {
    issues.push({
      code: "confidential-figure",
      severity: "suggestion",
      message: "This job is confidential. A percentage or a ratio can stand in for the raw figure.",
    });
  } else if (hasChange && !hasBaseline && numbers.length > 0 && !confidential) {
    issues.push({
      code: "baseline",
      severity: "suggestion",
      message: "Would you like to include a baseline to make this accomplishment clearer?",
    });
  }

  if (numbers.length === 0) {
    const kind =
      options.noNumberKind ??
      (QUANTITATIVE_VERB.test(text) ? "quantitative" : undefined);

    if (kind === "quantitative") {
      issues.push({
        code: "missing-number",
        severity: "warning",
        message: "What was the number?",
      });
    }

    if (kind === "borderline") {
      issues.push({
        code: "borderline-number",
        severity: "warning",
        message: "Could something here be counted, such as time saved or people affected?",
      });
    }
  }

  return issues;
}

export function applyTilde(text: string, raw: string) {
  if (raw.startsWith("~") || text.includes(`~${raw}`)) {
    return text;
  }

  const index = text.indexOf(raw);

  if (index < 0) {
    return text;
  }

  return `${text.slice(0, index)}~${text.slice(index)}`;
}
