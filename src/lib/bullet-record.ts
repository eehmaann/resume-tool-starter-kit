import { z } from "zod";
import type { BulletDecisions, StoredCheck } from "@/rules/build-check";

const storedSchema = z.object({
  issues: z.array(
    z.object({
      code: z.string(),
      severity: z.enum(["pass", "warning", "rejected", "suggestion"]),
      message: z.string(),
      numberRaw: z.string().optional(),
    }),
  ),
  status: z.enum(["ready", "review", "kept as is"]),
  accomplishmentTypes: z.array(z.string()),
});

const decisionsSchema = z.object({
  keptAsIs: z.boolean().optional(),
  numbers: z
    .array(z.object({ raw: z.string(), choice: z.enum(["exact", "estimate"]) }))
    .optional(),
  outOfScaleAccepted: z.boolean().optional(),
  repeat: z.object({ otherId: z.string(), choice: z.literal("different") }).optional(),
});

export function readCheck(value: unknown): StoredCheck | null {
  const parsed = storedSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function readDecisions(value: unknown): BulletDecisions {
  const parsed = decisionsSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}
