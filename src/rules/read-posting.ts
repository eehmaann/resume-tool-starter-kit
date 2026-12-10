export type ReadStatus = "full" | "partial" | "unreadable" | "wrong_page";

export type PostingRole = {
  title: string;
  detail: string;
};

export type PostingRead = {
  status: ReadStatus;
  title: string | null;
  company: string | null;
  responsibilityCount: number;
  missing: string | null;
  roles: PostingRole[];
  message: string;
};

const QUALIFICATIONS = /\b(qualifications|requirements|what you(?:'ll| will) bring|minimum qualifications|what you need|you have|you bring)\b/i;
const RESPONSIBILITIES = /\b(responsibilities|what you(?:'ll| will) do|the role|about the role|duties)\b/i;
const ABOUT = /\b(about us|about the company|who we are)\b/i;
const BENEFITS = /\b(benefits|perks|what we offer|equal opportunity|eeo|we are an equal)\b/i;
const LOGIN = /\b(sign in|log in|create an account|forgot password)\b/i;
const EXPIRED = /\b(no longer available|has expired|posting (?:is|has) closed|job (?:is|has) closed|this job has been filled)\b/i;

export function normalizePostingText(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

export function htmlToText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function splitPosting(text: string) {
  const blocks = normalizePostingText(text).split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  const analysis: string[] = [];
  const about: string[] = [];
  let mode: "analysis" | "about" | "drop" = "analysis";

  for (const block of blocks) {
    const heading = block.split("\n")[0] ?? "";

    if (ABOUT.test(heading)) {
      mode = "about";
    } else if (BENEFITS.test(heading)) {
      mode = "drop";
    } else if (RESPONSIBILITIES.test(heading) || QUALIFICATIONS.test(heading)) {
      mode = "analysis";
    }

    if (mode === "about") {
      about.push(block);
    } else if (mode === "analysis") {
      analysis.push(block);
    }
  }

  return {
    analysis: analysis.join("\n\n"),
    about: about.join("\n\n"),
  };
}

export function classifyPosting(text: string): PostingRead {
  const normalized = normalizePostingText(text);
  const clean = normalized.replace(/\s+/g, " ").trim();
  const roles = roleCards(normalized);

  if (!clean) {
    return result("unreadable", null, null, 0, null, [], "This site doesn't let me read the posting. Could you paste the text or upload it instead? Your link is kept with the resume.");
  }

  if (EXPIRED.test(clean) || LOGIN.test(clean)) {
    return result("wrong_page", null, null, 0, null, roles, "This link shows a sign-in page or an expired posting, not a single posting. Paste a different link or paste the posting text.");
  }

  if (clean.length < 80) {
    return result("unreadable", null, null, 0, null, [], "This site doesn't let me read the posting. Could you paste the text or upload it instead? Your link is kept with the resume.");
  }

  const title = firstHeading(normalized);
  const company = companyName(normalized);
  const responsibilityCount = countResponsibilities(normalized);

  if (!QUALIFICATIONS.test(clean)) {
    if (roles.length >= 2) {
      return result("wrong_page", null, null, 0, null, roles, "This link shows a list of jobs, not a single posting. Which role did you mean?");
    }

    const named = postingName(title, company);
    const found = named
      ? `I found the job title (${named}) and ${responsibilityCount} responsibilities, but not the qualifications section.`
      : `I found ${responsibilityCount} responsibilities, but not the qualifications section.`;

    return result(
      "partial",
      title,
      company,
      responsibilityCount,
      "the qualifications section",
      [],
      `${found} Paste the qualifications below so the fit check is complete.`,
    );
  }

  const named = postingName(title, company);
  const lead = named ? `I could read this posting: ${named}.` : "I could read this posting.";

  return result("full", title, company, responsibilityCount, null, [], lead);
}

function postingName(title: string | null, company: string | null) {
  if (title && company && title.toLowerCase().includes(company.toLowerCase())) {
    return title;
  }

  return [title, company].filter(Boolean).join(" at ");
}

function result(
  status: ReadStatus,
  title: string | null,
  company: string | null,
  responsibilityCount: number,
  missing: string | null,
  roles: PostingRole[],
  message: string,
): PostingRead {
  return { status, title, company, responsibilityCount, missing, roles, message };
}

function roleCards(text: string) {
  const blocks = text.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  const roles: PostingRole[] = [];

  for (const block of blocks) {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    const title = lines[0] ?? "";
    const detail = lines.slice(1).join(" · ");

    if (title.length < 4 || title.length > 80 || !detail) {
      continue;
    }

    if (!/\b(remote|hybrid|onsite)\b/i.test(detail) && !/[A-Z][a-z]+,\s*[A-Z]{2}/.test(detail)) {
      continue;
    }

    roles.push({ title, detail });
  }

  return roles.slice(0, 8);
}

function firstHeading(text: string) {
  const line = text.split("\n").map((item) => item.trim()).find((item) => item.length > 3 && item.length < 90);
  return line ?? null;
}

function companyName(text: string) {
  const labeled = /^(?:company|employer)\s*[:\-]\s*(.+)$/im.exec(text);
  if (labeled?.[1]) {
    return labeled[1].trim();
  }

  const at = /\bat ([A-Z][\w&.'-]*(?:[ \t]+[A-Z][\w&.'-]*){0,4})/.exec(text);
  return at?.[1]?.trim() ?? null;
}

function countResponsibilities(text: string) {
  const lines = text.split("\n").map((line) => line.trim()).filter((line) => /^[-•*]/.test(line) || line.length > 40);
  return Math.max(lines.length, RESPONSIBILITIES.test(text) ? 1 : 0);
}

export function isPublicPostingUrl(value: string) {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return false;
  }

  return !isBlockedHost(url.hostname);
}

export function isBlockedHost(hostname: string) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();

  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    return true;
  }

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);

  if (!ipv4) {
    return host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80");
  }

  const a = Number(ipv4[1]);
  const b = Number(ipv4[2]);

  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}
