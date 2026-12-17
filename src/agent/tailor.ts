import "server-only";

import { generateText, Output, type LanguageModel } from "ai";
import { adaptBulletsPrompt } from "@/agent/prompts/adaptBullets";
import { evaluatePrompt } from "@/agent/prompts/evaluateResume";
import { pickBulletsPrompt } from "@/agent/prompts/pickBullets";
import { revisePrompt } from "@/agent/prompts/reviseResume";
import { strengthsPrompt } from "@/agent/prompts/strengths";
import { summaryPrompt } from "@/agent/prompts/summary";
import {
  adaptSchema,
  evaluationSchema,
  relevanceSchema,
  revisionSchema,
  strengthsSchema,
  summarySchema,
} from "@/agent/schemas/tailor";

async function objectAnswer<T>(model: LanguageModel, schema: { parse: (value: unknown) => T }, prompt: string, ms: number) {
  const result = await generateText({
    model,
    output: Output.object({ schema: schema as never }),
    prompt,
    maxRetries: 1,
    abortSignal: AbortSignal.timeout(ms),
  });

  return schema.parse(result.output);
}

export async function scoreRelevance(model: LanguageModel, bullets: string, role: string) {
  return objectAnswer(
    model,
    relevanceSchema,
    pickBulletsPrompt.replace("{bullets}", bullets).replace("{role}", role),
    60_000,
  );
}

export async function proposeStrengths(model: LanguageModel, bullets: string, skills: string, role: string) {
  return objectAnswer(
    model,
    strengthsSchema,
    strengthsPrompt.replace("{bullets}", bullets).replace("{skills}", skills).replace("{role}", role),
    60_000,
  );
}

export async function writeSummary(
  model: LanguageModel,
  strengths: string,
  skills: string,
  problem: string,
  identity: string,
  themes: string,
  repair = "None.",
) {
  return objectAnswer(
    model,
    summarySchema,
    summaryPrompt
      .replace("{strengths}", strengths)
      .replace("{skills}", skills)
      .replace("{problem}", problem)
      .replace("{identity}", identity)
      .replace("{themes}", themes)
      .replace("{repair}", repair),
    90_000,
  );
}

export async function adaptChosenBullets(model: LanguageModel, bullets: string, skills: string, role: string) {
  return objectAnswer(
    model,
    adaptSchema,
    adaptBulletsPrompt.replace("{bullets}", bullets).replace("{skills}", skills).replace("{role}", role),
    90_000,
  );
}

export async function evaluateTailored(model: LanguageModel, master: string, profile: string, tailored: string) {
  return objectAnswer(
    model,
    evaluationSchema,
    evaluatePrompt.replace("{master}", master).replace("{profile}", profile).replace("{tailored}", tailored),
    60_000,
  );
}

export async function reviseTailored(model: LanguageModel, master: string, tailored: string, fixes: string) {
  return objectAnswer(
    model,
    revisionSchema,
    revisePrompt.replace("{master}", master).replace("{tailored}", tailored).replace("{fixes}", fixes),
    90_000,
  );
}
