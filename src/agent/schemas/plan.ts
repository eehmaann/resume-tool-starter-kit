import { z } from "zod";

export const planTurnSchema = z.object({
  reply: z.string(),
  ideas: z
    .array(
      z.object({
        title: z.string(),
        where: z.string(),
        make: z.string(),
        byWhen: z.string(),
        doneWhen: z.string(),
      }),
    )
    .max(3),
  alreadyHave: z.boolean(),
});

export const clearerBulletSchema = z.object({
  text: z.string(),
});
