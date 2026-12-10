import "server-only";

import { generateText, Output } from "ai";
import { fieldFitPrompt } from "@/agent/prompts/fieldFit";
import { fieldFitSchema } from "@/agent/schemas/fit-check";
import { getModel } from "@/agent/model";

export async function judgeFieldFit(
  userId: string,
  themes: { work: string; postingWords: string }[],
  bullets: string[],
) {
  const model = await getModel(userId, "writer");
  const result = await generateText({
    model,
    output: Output.object({ schema: fieldFitSchema }),
    prompt: fieldFitPrompt
      .replace(
        "{themes}",
        themes.map((theme) => `${theme.work}${theme.postingWords ? `: ${theme.postingWords}` : ""}`).join("\n"),
      )
      .replace("{bullets}", bullets.slice(0, 40).join("\n").slice(0, 24_000)),
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(45_000),
  });
  const parsed = fieldFitSchema.parse(result.output);
  const names = parsed.themes.map((theme) => theme.trim()).filter(Boolean);

  return {
    differentField: parsed.differentField && names.length > 0,
    themes: names,
    explanation: parsed.explanation.trim(),
  };
}
