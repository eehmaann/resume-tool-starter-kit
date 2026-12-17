import type { JobKind } from "@/lib/master-types";
import { formatMonth, rangesOverlap, splitTitleAndDates } from "@/rules/upload-dates";

export type DocumentBlock = {
  role: "heading" | "subhead" | "bullet" | "body" | "possible list";
  text: string;
};

export type UploadBullet = {
  id: string;
  text: string;
  isHonor: boolean;
  fromSplit: boolean;
  possibleList?: boolean;
};

export type UploadJob = {
  id: string;
  company: string;
  title: string;
  hrTitle: string | null;
  titleChoice: "resume" | "hr" | null;
  startText: string;
  endText: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  startUnclear: boolean;
  endUnclear: boolean;
  endNote: string | null;
  companyContext: string;
  kind: JobKind;
  bullets: UploadBullet[];
  splitOriginal: string | null;
  splitConfirmed: boolean | null;
};

export type UploadEducation = {
  id: string;
  school: string;
  degree: string;
  field: string;
  honors: UploadBullet[];
};

export type UploadSkill = {
  id: string;
  name: string;
  shownInBullet: boolean;
};

export type UploadInferred = {
  id: string;
  kind: "skill" | "bullet";
  content: string;
  evidence: string;
  strength: "strong" | "moderate" | null;
  jobKey: string | null;
};

export type UploadDraft = {
  sourceName: string;
  kind: "resume" | "artifact";
  summarySkipped: boolean;
  jobs: UploadJob[];
  education: UploadEducation[];
  skills: UploadSkill[];
  honors: UploadBullet[];
  inferred: UploadInferred[];
  inferenceNote: string | null;
  sourceText: string;
};

const SECTIONS = new Map<string, string>([
  ["experience", "experience"],
  ["work experience", "experience"],
  ["professional experience", "experience"],
  ["employment", "experience"],
  ["additional experience", "additional"],
  ["other experience", "additional"],
  ["volunteer", "volunteer"],
  ["volunteer experience", "volunteer"],
  ["volunteering", "volunteer"],
  ["projects", "project"],
  ["research", "research"],
  ["education", "education"],
  ["skills", "skills"],
  ["technical skills", "skills"],
  ["honors", "honors"],
  ["awards", "honors"],
  ["honors and awards", "honors"],
  ["summary", "summary"],
  ["professional summary", "summary"],
  ["objective", "summary"],
  ["profile", "summary"],
]);

const DEGREE_LEAD = [
  /^Master (?:of|in) [A-Za-z]+(?: [A-Za-z]+)*(?:\s*\([^)]+\))?/i,
  /^Bachelor (?:of|in) [A-Za-z]+(?: [A-Za-z]+)*(?:\s*\([^)]+\))?/i,
  /^Associate of [A-Za-z]+(?: [A-Za-z]+)*/i,
  /^Doctor of [A-Za-z]+(?: [A-Za-z]+)*/i,
  /^Ph\.?\s*D\.?/i,
  /^M\.?\s*B\.?\s*A\.?/i,
  /^M\.?\s*F\.?\s*A\.?/i,
  /^M\.?\s*S\.?/i,
  /^M\.?\s*A\.?/i,
  /^B\.?\s*F\.?\s*A\.?/i,
  /^B\.?\s*S\.?/i,
  /^B\.?\s*A\.?/i,
  /^A\.?\s*L\.?\s*M\.?/i,
  /^J\.?\s*D\.?/i,
  /^Ed\.?\s*D\.?/i,
  /^A\.?\s*S\.?/i,
  /^A\.?\s*A\.?/i,
];

const HR_TITLE = /\(\s*HR title:\s*([^)]+?)\s*\)/i;
const BULLET_PREFIX = /^[ \t]*(?:[•●◦∙·]|\*(?=\s)|-(?=\s))\s+/;

export function cleanPlainText(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/([A-Za-z])-\n([a-z])/g, "$1$2").replace(/\f/g, "\n");
}

export function blocksFromPlainText(text: string): DocumentBlock[] {
  const lines: string[] = [];

  for (const raw of cleanPlainText(text).split("\n")) {
    const line = raw.trim();

    if (!line) {
      continue;
    }

    const previous = lines[lines.length - 1];

    if (
      previous &&
      !/[.!?:"”]$/.test(previous) &&
      /^[a-z(“"]/.test(line) &&
      !BULLET_PREFIX.test(line) &&
      !sectionOf(line)
    ) {
      lines[lines.length - 1] = `${previous} ${line}`;
    } else {
      lines.push(line);
    }
  }

  const blocks: DocumentBlock[] = [];
  let titleOpen = false;

  for (const line of lines) {
    if (sectionOf(line)) {
      blocks.push({ role: "heading", text: line.replace(/:$/, "").trim() });
      titleOpen = false;
      continue;
    }

    if (BULLET_PREFIX.test(line)) {
      blocks.push({ role: "bullet", text: line.replace(BULLET_PREFIX, "").trim() });
      titleOpen = false;
      continue;
    }

    const dates = splitTitleAndDates(line);

    if (dates.found) {
      blocks.push({ role: "subhead", text: line });
      titleOpen = true;
      continue;
    }

    if (titleOpen && !/[.!?]$/.test(line)) {
      blocks.push({ role: "subhead", text: line });
      titleOpen = false;
      continue;
    }

    blocks.push({ role: "body", text: line });
    titleOpen = false;
  }

  return blocks;
}

export function containsWording(source: string, text: string) {
  const normalize = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();
  const quote = normalize(text);

  return quote.length > 0 && normalize(source).includes(quote);
}

export function chosenTitle(job: UploadJob) {
  if (job.titleChoice === "hr" && job.hrTitle) {
    return job.hrTitle;
  }

  return job.title;
}

export function openConfirms(job: UploadJob) {
  let count = 0;

  if (job.hrTitle && !job.titleChoice) {
    count += 1;
  }

  if (job.splitOriginal && job.splitConfirmed === null) {
    count += 1;
  }

  if (job.startUnclear && !job.startDate) {
    count += 1;
  }

  if (job.endUnclear && !job.isCurrent && !job.endDate) {
    count += 1;
  }

  return count;
}

export function confirmCount(draft: UploadDraft) {
  return draft.jobs.reduce((total, job) => total + openConfirms(job), 0);
}

export function roleMeta(job: UploadJob) {
  const counted = job.bullets.filter((bullet) => !bullet.possibleList).length;
  const possible = job.bullets.length - counted;
  const parts: string[] = [];

  if (counted > 0) {
    parts.push(counted === 1 ? "1 bullet" : `${counted} bullets`);
  }

  if (possible === 1) {
    parts.push("1 possible list");
  } else if (possible > 1) {
    parts.push(`${possible} possible lists`);
  }

  const review = openConfirms(job);
  const head = parts.join(" · ") || "0 bullets";

  if (review === 0) {
    return `${head} · ready`;
  }

  return `${head} · ${review} to review`;
}

export function keptArtifact(sourceName: string, sourceText: string): UploadDraft {
  return draftForDocumentKind(draftFromBlocks([], sourceName, sourceText), "artifact");
}

export function draftForDocumentKind(draft: UploadDraft, kind: UploadDraft["kind"]): UploadDraft {
  if (kind === "resume") {
    return { ...draft, kind: "resume" };
  }

  return {
    ...draft,
    kind: "artifact",
    summarySkipped: false,
    jobs: [],
    education: [],
    honors: [],
    skills: [],
    inferred: [],
    inferenceNote: null,
  };
}

export function draftFromBlocks(blocks: DocumentBlock[], sourceName: string, sourceText: string): UploadDraft {
  const jobs: UploadJob[] = [];
  const educationLines: string[] = [];
  const skillLines: string[] = [];
  const honorLines: string[] = [];
  let summarySkipped = false;
  let section = "";
  let current: UploadJob | null = null;
  let nextId = 0;
  const id = (prefix: string) => {
    nextId += 1;
    return `${prefix}-${nextId}`;
  };

  function closeJob() {
    if (!current) {
      return;
    }

    if (current.title || current.company || current.bullets.length > 0) {
      jobs.push(current);
    }

    current = null;
  }

  for (const block of blocks) {
    if (block.role === "heading") {
      closeJob();
      const next = sectionOf(block.text);

      if (next === "summary") {
        summarySkipped = true;
        section = "summary";
      } else {
        section = next ?? "";
      }

      continue;
    }

    if (!section && block.role === "body" && block.text.length > 80 && !looksLikeContact(block.text)) {
      summarySkipped = true;
      continue;
    }

    if (section === "summary") {
      summarySkipped = true;
      continue;
    }

    if (section === "skills") {
      if (block.text.trim()) {
        skillLines.push(block.text.trim());
      }

      continue;
    }

    if (section === "education") {
      for (const line of block.text.split(/\n/)) {
        const text = educationLine(line);

        if (text) {
          educationLines.push(text);
        }
      }

      continue;
    }

    if (section === "honors") {
      const text = block.role === "bullet" ? block.text : block.text;
      if (text.trim()) {
        honorLines.push(text.trim());
      }

      continue;
    }

    if (!experienceSection(section) && section) {
      continue;
    }

    if (block.role === "subhead") {
      const dates = splitTitleAndDates(block.text);

      if (dates.found || !current || current.company) {
        closeJob();
        current = blankJob(id("job"), dates.title, dates, kindFor(section, "", dates.title));
        continue;
      }

      current.company = companyName(block.text);
      current.kind = kindFor(section, current.company, current.title);
      continue;
    }

    if (!current) {
      continue;
    }

    if (block.role === "bullet" || block.role === "possible list") {
      current.bullets.push({
        id: id("bullet"),
        text: block.text.trim(),
        isHonor: false,
        fromSplit: false,
        possibleList: block.role === "possible list",
      });
      continue;
    }

    if (!current.companyContext) {
      current.companyContext = block.text.trim();
      const hr = HR_TITLE.exec(current.companyContext);
      current.hrTitle = hr ? hr[1].trim() : null;
      continue;
    }

    const sentences = splitSentences(block.text);

    if (sentences.length > 1) {
      current.splitOriginal = current.splitOriginal
        ? `${current.splitOriginal}\n${block.text.trim()}`
        : block.text.trim();
      current.splitConfirmed = null;

      for (const sentence of sentences) {
        current.bullets.push({ id: id("bullet"), text: sentence, isHonor: false, fromSplit: true });
      }

      continue;
    }

    current.bullets.push({
      id: id("bullet"),
      text: block.text.trim(),
      isHonor: false,
      fromSplit: false,
    });
  }

  closeJob();
  noteOverlaps(jobs);
  const education = groupEducation(educationLines, id);

  const honors = honorLines.map((text) => ({
    id: id("honor"),
    text,
    isHonor: true,
    fromSplit: false,
  }));

  if (honors.length > 0 && education[0]) {
    education[0].honors.push(...honors);
  }

  const skills = readSkills(skillLines, jobs, id);
  const structured = jobs.length > 0 || education.length > 0 || skills.length > 0;

  return {
    sourceName,
    kind: structured ? "resume" : "artifact",
    summarySkipped,
    jobs,
    education,
    skills,
    honors: education[0] ? [] : honors,
    inferred: [],
    inferenceNote: null,
    sourceText,
  };
}

export function isResumeSection(text: string) {
  return sectionOf(text) !== null;
}

function sectionOf(text: string) {
  return SECTIONS.get(text.trim().replace(/:$/, "").toLowerCase()) ?? null;
}

function experienceSection(section: string) {
  return section === "experience" || section === "additional" || section === "volunteer" || section === "project" || section === "research" || section === "";
}

function looksLikeContact(text: string) {
  return /@|linkedin|https?:|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b/i.test(text);
}

function companyName(line: string) {
  return line.split("|")[0]?.trim() ?? line.trim();
}

function kindFor(section: string, company: string, title: string): JobKind {
  if (section === "volunteer" || /\bvolunteer\b/i.test(title)) {
    return "volunteer";
  }

  if (section === "research") {
    return "research";
  }

  if (section === "project" || /\bprojects?\b/i.test(company)) {
    return "project";
  }

  return "job";
}

function blankJob(
  id: string,
  title: string,
  dates: ReturnType<typeof splitTitleAndDates>,
  kind: JobKind,
): UploadJob {
  const startUnclear = dates.found ? dates.start.unclear : true;
  const endUnclear = dates.found ? dates.end.unclear && !dates.end.current : true;

  return {
    id,
    company: "",
    title,
    hrTitle: null,
    titleChoice: null,
    startText: dates.start.iso ? formatMonth(dates.start.iso) : "",
    endText: dates.end.current ? "Present" : dates.end.iso ? formatMonth(dates.end.iso) : "",
    startDate: dates.start.iso,
    endDate: dates.end.current ? null : dates.end.iso,
    isCurrent: dates.end.current,
    startUnclear,
    endUnclear,
    endNote: null,
    companyContext: "",
    kind,
    bullets: [],
    splitOriginal: null,
    splitConfirmed: null,
  };
}

function splitSentences(text: string) {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z“"])/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function groupEducation(lines: string[], id: (prefix: string) => string) {
  const education: UploadEducation[] = [];
  let current: UploadEducation | null = null;

  function finish() {
    if (current && (current.school || current.degree)) {
      education.push(current);
    }

    current = null;
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const combined = schoolWithDegree(line);
    const degree = combined ? null : readDegree(line);
    const nextIsDegree = readDegree(lines[index + 1] ?? "") !== null;
    const namedSchool = !degree && looksLikeSchool(line);

    if (combined) {
      finish();
      current = blankEducation(id("education"), combined.school, combined.degree, combined.field);
      finish();
      continue;
    }

    if (degree) {
      if (current && !current.degree) {
        current.degree = degree.degree;
        current.field = degree.field;
        continue;
      }

      finish();
      current = blankEducation(id("education"), "", degree.degree, degree.field);
      continue;
    }

    if (isPlaceLine(line)) {
      continue;
    }

    const waitingForSchool = Boolean(current?.degree && !current.school);
    const fieldLine =
      waitingForSchool && !current?.field && !namedSchool && !nextIsDegree && looksLikeSchool(lines[index + 1] ?? "");

    if (fieldLine && current) {
      current.field = line;
      continue;
    }

    if (waitingForSchool && current) {
      current.school = line;
      continue;
    }

    if (current?.school && !current.degree && !namedSchool) {
      current.honors.push({ id: id("honor"), text: line, isHonor: true, fromSplit: false });
      continue;
    }

    finish();
    current = blankEducation(id("education"), line, "", "");
  }

  finish();
  return education;
}

function educationLine(text: string) {
  const trimmed = text.trim();

  if (!trimmed) {
    return "";
  }

  const dates = splitTitleAndDates(trimmed);
  return dates.found ? dates.title.trim() : trimmed;
}

function readDegree(text: string) {
  for (const pattern of DEGREE_LEAD) {
    const match = pattern.exec(text);

    if (!match || match.index !== 0) {
      continue;
    }

    const next = text.charAt(match[0].length);

    if (next && /[A-Za-z]/.test(next)) {
      continue;
    }

    return { degree: match[0].trim(), field: degreeField(text.slice(match[0].length)) };
  }

  return null;
}

function schoolWithDegree(text: string) {
  if (!looksLikeSchool(text)) {
    return null;
  }

  for (const pattern of DEGREE_LEAD) {
    const body = pattern.source.replace(/^\^/, "");
    const found = new RegExp(`\\s(${body})`, pattern.flags).exec(text);

    if (!found || found.index < 4) {
      continue;
    }

    const school = text
      .slice(0, found.index)
      .trim()
      .replace(/[|,·–—-]\s*$/, "");
    const degree = readDegree(text.slice(found.index).trim());

    if (school && degree && looksLikeSchool(school)) {
      return { school, degree: degree.degree, field: degree.field };
    }
  }

  return null;
}

function degreeField(rest: string) {
  return rest
    .replace(/^[\s,·•|:–—/-]+/, "")
    .replace(/^in\s+/i, "")
    .trim();
}

function looksLikeSchool(text: string) {
  return /\b(university|college|school|institute|academy|polytechnic|conservatory)\b/i.test(text);
}

function isPlaceLine(text: string) {
  return /^[A-Za-z .'-]+,\s*[A-Z]{2}$/.test(text);
}

function blankEducation(id: string, school: string, degree: string, field: string): UploadEducation {
  return { id, school, degree, field, honors: [] };
}

function readSkills(lines: string[], jobs: UploadJob[], id: (prefix: string) => string) {
  const names: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (line.includes(",")) {
      names.push(...line.split(",").map((name) => name.trim()).filter(Boolean));
      continue;
    }

    const next = lines[index + 1];

    if (next?.includes(",")) {
      continue;
    }

    names.push(line);
  }

  const corpus = jobs
    .flatMap((job) => [job.companyContext, ...job.bullets.map((bullet) => bullet.text)])
    .join("\n");

  return uniqueNames(names).map((name) => ({
    id: id("skill"),
    name,
    shownInBullet: phraseIn(corpus, name),
  }));
}

export function uniqueNames(names: string[]) {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const name of names) {
    const trimmed = name.trim();
    const key = trimmed.toLowerCase();

    if (!trimmed || seen.has(key)) {
      continue;
    }

    seen.add(key);
    unique.push(trimmed);
  }

  return unique;
}

function phraseIn(haystack: string, phrase: string) {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}([^\\p{L}\\p{N}]|$)`, "iu").test(haystack);
}

export function withShownSkills(draft: UploadDraft): UploadDraft {
  const corpus = draft.jobs
    .flatMap((job) => [job.companyContext, ...job.bullets.map((bullet) => bullet.text)])
    .join("\n");

  return {
    ...draft,
    skills: draft.skills.map((skill) => ({ ...skill, shownInBullet: phraseIn(corpus, skill.name) })),
  };
}

function noteOverlaps(jobs: UploadJob[]) {
  for (const job of jobs) {
    if (!job.endUnclear || job.isCurrent || job.endDate) {
      continue;
    }

    const other = jobs.find(
      (candidate) =>
        candidate.id !== job.id &&
        rangesOverlap(
          job.startDate,
          job.startDate,
          false,
          candidate.startDate,
          candidate.endDate,
          candidate.isCurrent,
        ),
    );
    const overlap = other?.company ? ` It overlaps your ${other.company} work, which is fine.` : "";
    job.endNote = `When did this job end? I couldn't read the end date, so I didn't guess.${overlap}`;
  }
}
