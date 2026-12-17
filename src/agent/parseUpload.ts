import "server-only";

import { generateText, Output } from "ai";
import { inferForDraft } from "@/agent/inferArtifact";
import { parseUploadPrompt } from "@/agent/prompts/parseUpload";
import { recoveredResumeSchema } from "@/agent/schemas/upload";
import { getModel } from "@/agent/model";
import type { JobKind } from "@/lib/master-types";
import {
  containsWording,
  draftForDocumentKind,
  draftFromBlocks,
  uniqueNames,
  type DocumentBlock,
  type UploadBullet,
  type UploadDraft,
  type UploadJob,
} from "@/rules/parse-resume";
import { formatMonth, readMonthYear } from "@/rules/upload-dates";

export async function readUpload(input: {
  userId: string;
  sourceName: string;
  blocks: DocumentBlock[];
  sourceText: string;
  kind: UploadDraft["kind"];
  knownSkillNames?: string[];
}): Promise<UploadDraft> {
  const knownSkillNames = input.knownSkillNames ?? [];
  let draft = draftFromBlocks(input.blocks, input.sourceName, input.sourceText);

  if (input.kind === "artifact") {
    const namedSkills = draft.skills;
    draft = draftForDocumentKind(draft, "artifact");
    const inferred = await inferForDraft(input.userId, { ...draft, skills: namedSkills }, knownSkillNames);

    return {
      ...draft,
      inferred: inferred.items,
      inferenceNote: inferred.note,
    };
  }

  if (draft.jobs.length === 0 && draft.education.length === 0 && input.sourceText.trim().length > 400) {
    const recovered = await recoverResume(input.userId, input.sourceText, input.sourceName);

    if (recovered) {
      draft = recovered;
    }
  }

  draft = draftForDocumentKind(draft, "resume");
  const inferred = await inferForDraft(input.userId, draft, knownSkillNames);

  return {
    ...draft,
    inferred: inferred.items,
    inferenceNote: inferred.note,
  };
}

async function recoverResume(userId: string, sourceText: string, sourceName: string) {
  try {
    const model = await getModel(userId, "writer");
    const result = await generateText({
      model,
      output: Output.object({ schema: recoveredResumeSchema }),
      prompt: parseUploadPrompt.replace("{text}", sourceText),
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(20_000),
    });
    const draft = draftFromModel(result.output, sourceName, sourceText);

    if (draft.jobs.length === 0 && draft.education.length === 0) {
      return null;
    }

    return draft;
  } catch {
    return null;
  }
}

function draftFromModel(
  parsed: {
    jobs: {
      company: string;
      title: string;
      hrTitle: string | null;
      startText: string | null;
      endText: string | null;
      isCurrent: boolean;
      context: string;
      kind: JobKind;
      bullets: string[];
    }[];
    education: { school: string; degree: string; field: string }[];
    skills: string[];
    summarySkipped: boolean;
  },
  sourceName: string,
  sourceText: string,
): UploadDraft {
  let next = 0;
  const id = (prefix: string) => {
    next += 1;
    return `${prefix}-${next}`;
  };
  const jobs: UploadJob[] = [];

  for (const job of parsed.jobs) {
    const bullets = job.bullets
      .map((text) => text.trim())
      .filter((text) => containsWording(sourceText, text))
      .map(
        (text): UploadBullet => ({
          id: id("bullet"),
          text,
          isHonor: false,
          fromSplit: false,
        }),
      );
    const start = dated(job.startText, sourceText);
    const end = dated(job.endText, sourceText);
    const context = job.context.trim() && containsWording(sourceText, job.context.trim()) ? job.context.trim() : "";
    const hr = job.hrTitle?.trim() && containsWording(sourceText, job.hrTitle.trim()) ? job.hrTitle.trim() : null;

    if (!job.company.trim() && !job.title.trim() && bullets.length === 0) {
      continue;
    }

    jobs.push({
      id: id("job"),
      company: job.company.trim(),
      title: job.title.trim(),
      hrTitle: hr,
      titleChoice: null,
      startText: start.label,
      endText: end.current ? "Present" : end.label,
      startDate: start.iso,
      endDate: end.current ? null : end.iso,
      isCurrent: end.current,
      startUnclear: start.unclear,
      endUnclear: end.unclear && !end.current,
      endNote: null,
      companyContext: context,
      kind: job.kind,
      bullets,
      splitOriginal: null,
      splitConfirmed: null,
    });
  }

  if (jobs.some((job) => job.endUnclear)) {
    for (const job of jobs) {
      if (job.endUnclear && !job.isCurrent && !job.endDate) {
        job.endNote = "When did this job end? I couldn't read the end date, so I didn't guess.";
      }
    }
  }

  return {
    sourceName,
    kind: "resume",
    summarySkipped: parsed.summarySkipped,
    jobs,
    education: parsed.education
      .filter((item) => item.school.trim() && containsWording(sourceText, item.school.trim()))
      .map((item) => ({
        id: id("education"),
        school: item.school.trim(),
        degree: containsWording(sourceText, item.degree) ? item.degree.trim() : "",
        field: containsWording(sourceText, item.field) ? item.field.trim() : "",
        honors: [],
      })),
    skills: uniqueNames(
      parsed.skills.map((skill) => skill.trim()).filter((skill) => skill && containsWording(sourceText, skill)),
    ).map((skill) => ({ id: id("skill"), name: skill, shownInBullet: false })),
    honors: [],
    inferred: [],
    inferenceNote: null,
    sourceText,
  };
}

function dated(text: string | null, source: string) {
  const value = text?.trim() ?? "";

  if (!value || !containsWording(source, value)) {
    return { label: "", iso: null, unclear: true, current: false };
  }

  const read = readMonthYear(value);

  return {
    label: read.iso ? formatMonth(read.iso) : "",
    iso: read.iso,
    unclear: read.unclear,
    current: read.current,
  };
}
