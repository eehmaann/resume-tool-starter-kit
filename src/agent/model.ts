import "server-only";

import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createMistral } from "@ai-sdk/mistral";
import { createOpenAI } from "@ai-sdk/openai";
import type { ToolSet } from "ai";
import {
  APICallError,
  generateText,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
  type LanguageModel,
} from "ai";
import { describeProviderFailure, type ProviderFailure } from "@/agent/errors";
import { connectionProbeSchema } from "@/agent/schemas/connection";
import { getSignedInUser } from "@/lib/auth";
import { getAiSettingsRecord } from "@/lib/ai-settings";
import type { ProviderId } from "@/lib/providers";
import { readAiSecret } from "@/lib/supabase/admin";

export type ModelRole = "writer" | "evaluator";

type ModelInput = {
  provider: ProviderId;
  model: string;
  apiKey: string;
  baseUrl?: string | null;
  evaluatorModel?: string | null;
};

function buildLanguageModel(
  provider: ProviderId,
  model: string,
  apiKey: string,
  baseUrl?: string | null,
): LanguageModel {
  switch (provider) {
    case "anthropic":
      return createAnthropic({ apiKey })(model);
    case "openai":
      return createOpenAI({ apiKey })(model);
    case "google":
      return createGoogleGenerativeAI({ apiKey })(model);
    case "mistral":
      return createMistral({ apiKey })(model);
    case "openai-compatible":
      return createOpenAI({
        apiKey,
        baseURL: baseUrl || undefined,
      })(model);
  }
}

function toFailure(error: unknown): ProviderFailure {
  if (APICallError.isInstance(error)) {
    return {
      name: error.name,
      statusCode: error.statusCode,
      message: error.message,
    };
  }

  if (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error)
  ) {
    return { name: error.name, message: error.message };
  }

  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }

  return {};
}

async function probe(model: LanguageModel, apiKey: string) {
  try {
    const result = await generateText({
      model,
      output: Output.object({ schema: connectionProbeSchema }),
      prompt: "Return the structured object this request asks for, with ready set to true.",
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(20_000),
    });

    if (!result.output?.ready) {
      return {
        ok: false as const,
        error: describeProviderFailure({ name: "AI_NoObjectGeneratedError" }, apiKey),
      };
    }

    return { ok: true as const };
  } catch (error) {
    return { ok: false as const, error: describeProviderFailure(toFailure(error), apiKey) };
  }
}

export async function testModelConnection(input: ModelInput) {
  const writer = await probe(
    buildLanguageModel(input.provider, input.model, input.apiKey, input.baseUrl),
    input.apiKey,
  );

  if (!writer.ok) {
    return writer;
  }

  const evaluatorModel = input.evaluatorModel?.trim();

  if (evaluatorModel && evaluatorModel !== input.model) {
    return probe(
      buildLanguageModel(input.provider, evaluatorModel, input.apiKey, input.baseUrl),
      input.apiKey,
    );
  }

  return { ok: true as const };
}

export async function getModel(userId: string, role: ModelRole): Promise<LanguageModel> {
  const user = await getSignedInUser();

  if (!user || user.id !== userId) {
    throw new Error("You need to be signed in to use your own AI settings.");
  }

  const settings = await getAiSettingsRecord(userId);

  if (!settings?.apiKeySecretId || !settings.verifiedAt) {
    throw new Error("Add your own model in AI settings.");
  }

  const apiKey = await readAiSecret(userId, settings.apiKeySecretId);
  const modelName =
    role === "evaluator" && settings.evaluatorModel ? settings.evaluatorModel : settings.model;

  return buildLanguageModel(settings.provider, modelName, apiKey, settings.baseUrl);
}

export async function writerContext(userId: string) {
  const user = await getSignedInUser();

  if (!user || user.id !== userId) {
    throw new Error("You need to be signed in to use your own AI settings.");
  }

  const settings = await getAiSettingsRecord(userId);

  if (!settings?.apiKeySecretId || !settings.verifiedAt) {
    throw new Error("Add your own model in AI settings.");
  }

  const apiKey = await readAiSecret(userId, settings.apiKeySecretId);
  let searchKey: { provider: "tavily" | "brave"; key: string } | null = null;

  if (settings.searchProvider && settings.searchKeySecretId) {
    searchKey = {
      provider: settings.searchProvider,
      key: await readAiSecret(userId, settings.searchKeySecretId),
    };
  }

  return {
    model: buildLanguageModel(settings.provider, settings.model, apiKey, settings.baseUrl),
    searchTools: webSearchTools(settings.provider, apiKey),
    searchKey,
  };
}

function webSearchTools(provider: ProviderId, apiKey: string): ToolSet | null {
  if (provider === "anthropic") {
    return { web_search: createAnthropic({ apiKey }).tools.webSearch_20250305() };
  }

  if (provider === "openai") {
    return { web_search: createOpenAI({ apiKey }).tools.webSearch() };
  }

  if (provider === "google") {
    return { google_search: createGoogleGenerativeAI({ apiKey }).tools.googleSearch({}) };
  }

  return null;
}
