import { z } from "zod";

export const relevanceSchema = z.object({
  scores: z
    .array(
      z.object({
        bulletId: z.string(),
        relevance: z.number().min(0).max(100),
        reason: z.string(),
      }),
    )
    .max(80),
});

export const strengthsSchema = z.object({
  strengths: z
    .array(
      z.object({
        name: z.string(),
        kind: z.enum(["pattern", "bullet"]),
        fit: z.string(),
        shownIn: z.string(),
        evidence: z.array(z.object({ bulletId: z.string(), quote: z.string() })).max(6),
        skills: z.array(z.string()).max(6),
      }),
    )
    .max(6),
  missing: z.array(z.string()).max(6),
  skillGroups: z
    .array(
      z.object({
        category: z.string(),
        names: z.array(z.string()).max(12),
      }),
    )
    .max(5),
});

export const summarySchema = z.object({
  sentences: z.array(z.string()).length(3),
});

export const adaptSchema = z.object({
  bullets: z
    .array(
      z.object({
        bulletId: z.string(),
        text: z.string(),
        change: z.enum(["kept", "reordered", "trimmed", "combined", "term"]),
      }),
    )
    .max(40),
});

const areaSchema = z.object({
  score: z.number().int().min(1).max(5),
  fix: z.string(),
});

export const evaluationSchema = z.object({
  areas: z.object({
    fit: areaSchema,
    strength: areaSchema,
    differentiation: areaSchema,
    clarity: areaSchema,
    skim: areaSchema,
  }),
  remove: z.array(z.object({ quote: z.string() })).max(8),
  generic: z
    .array(
      z.object({
        quote: z.string(),
        test: z.enum(["person", "job"]),
        fix: z.string(),
      }),
    )
    .max(8),
  questions: z.array(z.string()).max(6),
});

export const revisionSchema = z.object({
  summary: z.string(),
  bullets: z.array(z.object({ bulletId: z.string(), text: z.string() })).max(40),
});
