import "server-only";

import { generateText, Output, type LanguageModel } from "ai";
import { clearerBulletPrompt } from "@/agent/prompts/clearerBullet";
import { formPlanPrompt } from "@/agent/prompts/formPlan";
import { clearerBulletSchema, planTurnSchema } from "@/agent/schemas/plan";
import { getModel } from "@/agent/model";

export async function planTurn(userId: string, gap: string, count: number, total: number, thread: string, message: string) {
  return ask(await getModel(userId, "writer"), planTurnSchema, formPlanPrompt
    .replace("{gap}", gap)
    .replace("{count}", String(count))
    .replace("{total}", String(total))
    .replace("{thread}", thread || "None yet.")
    .replace("{message}", message));
}

export async function clearerBullet(userId: string, bullet: string, theme: string) {
  const written = await ask(
    await getModel(userId, "writer"),
    clearerBulletSchema,
    clearerBulletPrompt.replace("{bullet}", bullet).replace("{theme}", theme || "None."),
  );
  return written.text.trim();
}

async function ask<T>(model: LanguageModel, schema: { parse: (value: unknown) => T }, prompt: string) {
  const result = await generateText({
    model,
    output: Output.object({ schema: schema as never }),
    prompt,
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(45_000),
  });

  return schema.parse(result.output);
}
