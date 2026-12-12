import { z } from "zod";
import { jobKinds } from "@/lib/master-types";

const bullet = z.object({
  id: z.string(),
  text: z.string(),
  isHonor: z.boolean(),
  fromSplit: z.boolean(),
  possibleList: z.boolean().optional(),
});

const job = z.object({
  id: z.string(),
  company: z.string(),
  title: z.string(),
  hrTitle: z.string().nullable(),
  titleChoice: z.enum(["resume", "hr"]).nullable(),
  startText: z.string(),
  endText: z.string(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  isCurrent: z.boolean(),
  startUnclear: z.boolean(),
  endUnclear: z.boolean(),
  endNote: z.string().nullable(),
  companyContext: z.string(),
  kind: z.enum(jobKinds),
  bullets: z.array(bullet),
  splitOriginal: z.string().nullable(),
  splitConfirmed: z.boolean().nullable(),
});

const education = z.object({
  id: z.string(),
  school: z.string(),
  degree: z.string(),
  field: z.string(),
  honors: z.array(bullet),
});

const skill = z.object({
  id: z.string(),
  name: z.string(),
  shownInBullet: z.boolean(),
});

const inferred = z.object({
  id: z.string(),
  kind: z.enum(["skill", "bullet"]),
  content: z.string(),
  evidence: z.string(),
  strength: z.enum(["strong", "moderate"]).nullable(),
  jobKey: z.string().nullable(),
});

export const uploadEditsSchema = z.object({
  jobs: z.array(job),
  education: z.array(education),
  skills: z.array(skill),
  honors: z.array(bullet),
});

export const uploadDraftSchema = uploadEditsSchema.extend({
  sourceName: z.string(),
  kind: z.enum(["resume", "artifact"]),
  summarySkipped: z.boolean(),
  inferred: z.array(inferred),
  inferenceNote: z.string().nullable(),
  sourceText: z.string(),
});

export const inferredAnswerSchema = z.object({
  skills: z
    .array(
      z.object({
        name: z.string(),
        evidence: z.string(),
        strength: z.enum(["strong", "moderate"]),
        kind: z.enum(["skill", "setting"]).default("skill"),
      }),
    )
    .max(12),
  bullets: z
    .array(
      z.object({
        text: z.string(),
        evidence: z.string(),
      }),
    )
    .max(8),
});

export const recoveredResumeSchema = z.object({
  jobs: z
    .array(
      z.object({
        company: z.string(),
        title: z.string(),
        hrTitle: z.string().nullable(),
        startText: z.string().nullable(),
        endText: z.string().nullable(),
        isCurrent: z.boolean(),
        context: z.string(),
        kind: z.enum(jobKinds),
        bullets: z.array(z.string()).max(12),
      }),
    )
    .max(12),
  education: z
    .array(
      z.object({
        school: z.string(),
        degree: z.string(),
        field: z.string(),
      }),
    )
    .max(8),
  skills: z.array(z.string()).max(60),
  summarySkipped: z.boolean(),
});
