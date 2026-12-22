import { z } from "zod";

export const brainstormReplySchema = z.object({
  message: z.string().min(1),
  drafts: z.array(z.object({ text: z.string().min(1) })).max(4),
  skills: z
    .array(
      z.object({
        name: z.string(),
        evidence: z.string(),
      }),
    )
    .max(8),
});
