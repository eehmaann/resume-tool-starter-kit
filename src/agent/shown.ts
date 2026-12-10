import "server-only";

import { generateText, Output } from "ai";
import { shownPrompt } from "@/agent/prompts/shown";
import { shownSchema } from "@/agent/schemas/fit-check";
import { getModel } from "@/agent/model";
import type { LanguageModel } from "ai";

export async function judgeShown(model: LanguageModel, resume: string, items: string) {
  const result = await generateText({
    model,
    output: Output.object({ schema: shownSchema }),
    prompt: shownPrompt.replace("{resume}", resume.slice(0, 24_000)).replace("{items}", items.slice(0, 8_000)),
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(45_000),
  });

  return shownSchema.parse(result.output).shown;
}

export async function judgeShownForUser(userId: string, resume: string, items: string) {
  return judgeShown(await getModel(userId, "writer"), resume, items);
}
