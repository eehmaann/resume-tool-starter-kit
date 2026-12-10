import { z } from "zod";

export const shownSchema = z.object({
  shown: z
    .array(
      z.object({
        name: z.string(),
        quote: z.string(),
      }),
    )
    .max(24),
});

export const fieldFitSchema = z.object({
  differentField: z.boolean(),
  themes: z.array(z.string()).max(4),
  explanation: z.string(),
});

export const transferableSchema = z.object({
  skills: z
    .array(
      z.object({
        name: z.string(),
        evidence: z.string(),
      }),
    )
    .max(12),
  bullets: z
    .array(
      z.object({
        source: z.string(),
        text: z.string(),
        evidence: z.string(),
      }),
    )
    .max(8),
});
