import "server-only";

import { databaseSetupMessage, isMissingTable } from "@/lib/database-setup";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { connectedSummary } from "@/lib/format";
import {
  isProviderId,
  type ProviderId,
  type SearchServiceId,
} from "@/lib/providers";

export type AiSettingsView = {
  provider: ProviderId;
  model: string;
  baseUrl: string;
  hasKey: boolean;
  keyLast4: string | null;
  sameEvaluator: boolean;
  evaluatorModel: string;
  searchProvider: SearchServiceId | "";
  hasSearchKey: boolean;
  searchKeyLast4: string | null;
  connectedLabel: string | null;
};

export type AiSettingsRecord = {
  provider: ProviderId;
  model: string;
  baseUrl: string | null;
  apiKeySecretId: string | null;
  apiKeyLast4: string | null;
  evaluatorModel: string | null;
  searchProvider: SearchServiceId | null;
  searchKeySecretId: string | null;
  searchKeyLast4: string | null;
  verifiedAt: string | null;
};

function isSearchService(value: string | null): value is SearchServiceId {
  return value === "tavily" || value === "brave";
}

export async function getAiSettings(userId: string): Promise<{
  settings: AiSettingsView | null;
  error: string | null;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_settings")
    .select(
      "provider, model, base_url, api_key_last4, evaluator_model, search_provider, search_key_last4, verified_at",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    if (isMissingTable(error)) {
      return {
        settings: null,
        error: databaseSetupMessage,
      };
    }

    return { settings: null, error: "AI settings couldn't be loaded. Try again." };
  }

  if (!data || !isProviderId(data.provider)) {
    return { settings: null, error: null };
  }

  const searchProvider = isSearchService(data.search_provider) ? data.search_provider : "";

  return {
    settings: {
      provider: data.provider,
      model: data.model,
      baseUrl: data.base_url ?? "",
      hasKey: Boolean(data.api_key_last4) || Boolean(data.verified_at),
      keyLast4: data.api_key_last4,
      sameEvaluator: !data.evaluator_model,
      evaluatorModel: data.evaluator_model ?? "",
      searchProvider,
      hasSearchKey: Boolean(data.search_key_last4),
      searchKeyLast4: data.search_key_last4,
      connectedLabel: data.verified_at
        ? connectedSummary(data.provider, data.model, data.verified_at)
        : null,
    },
    error: null,
  };
}

export async function getAiSettingsRecord(userId: string): Promise<AiSettingsRecord | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("ai_settings")
    .select(
      "provider, model, base_url, api_key_secret_id, api_key_last4, evaluator_model, search_provider, search_key_secret_id, search_key_last4, verified_at",
    )
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data || !isProviderId(data.provider)) {
    return null;
  }

  return {
    provider: data.provider,
    model: data.model,
    baseUrl: data.base_url,
    apiKeySecretId: data.api_key_secret_id,
    apiKeyLast4: data.api_key_last4,
    evaluatorModel: data.evaluator_model,
    searchProvider: isSearchService(data.search_provider) ? data.search_provider : null,
    searchKeySecretId: data.search_key_secret_id,
    searchKeyLast4: data.search_key_last4,
    verifiedAt: data.verified_at,
  };
}
