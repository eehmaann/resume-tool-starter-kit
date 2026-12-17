import "server-only";

import { generateText, Output, type LanguageModel } from "ai";
import { portfolioBulletPrompt } from "@/agent/prompts/portfolioBullet";
import { z } from "zod";

const schema = z.object({
  bullets: z.array(
    z.object({
      gap: z.string(),
      text: z.string(),
      evidence: z.string(),
    }),
  ),
});

export async function draftPortfolioBullets(
  model: LanguageModel,
  gaps: { gap: string; passage: string }[],
) {
  const result = await generateText({
    model,
    output: Output.object({ schema }),
    prompt: portfolioBulletPrompt.replace(
      "{gaps}",
      gaps.map((item) => `Gap: ${item.gap}\nPassage: ${item.passage}`).join("\n\n"),
    ),
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(60_000),
  });

  return schema.parse(result.output).bullets;
}
