"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { testModelConnection } from "@/agent/model";
import { getAiSettingsRecord } from "@/lib/ai-settings";
import { getSignedInUser } from "@/lib/auth";
import { aiSettingsSchema, checked, fieldErrors, type ActionState } from "@/lib/forms";
import { keyHint } from "@/lib/key-hint";
import {
  createAdminClient,
  createAiSecret,
  discardUnattachedSecret,
  hasSecretKey,
  readAiSecret,
} from "@/lib/supabase/admin";

function readSettings(formData: FormData) {
  return aiSettingsSchema.safeParse({
    provider: formData.get("provider"),
    model: formData.get("model"),
    baseUrl: formData.get("baseUrl") ?? "",
    apiKey: formData.get("apiKey") ?? "",
    useSavedKey: checked(formData.get("useSavedKey")),
    sameEvaluator: checked(formData.get("sameEvaluator")),
    evaluatorModel: formData.get("evaluatorModel") ?? "",
    searchProvider: formData.get("searchProvider") ?? "",
    searchKey: formData.get("searchKey") ?? "",
    useSavedSearchKey: checked(formData.get("useSavedSearchKey")),
  });
}

async function resolveKeys(userId: string, formData: FormData) {
  const parsed = readSettings(formData);

  if (!parsed.success) {
    return {
      ok: false as const,
      state: {
        error: "Check the fields and try again.",
        fieldErrors: fieldErrors(parsed.error),
      } satisfies ActionState,
    };
  }

  const value = parsed.data;
  const existing = await getAiSettingsRecord(userId).catch(() => null);
  let apiKey = value.apiKey.trim();

  if (value.useSavedKey) {
    if (!existing?.apiKeySecretId) {
      return { ok: false as const, state: { error: "Enter an API key." } satisfies ActionState };
    }

    try {
      apiKey = await readAiSecret(userId, existing.apiKeySecretId);
    } catch {
      return {
        ok: false as const,
        state: { error: "The saved key could not be read. Enter it again." } satisfies ActionState,
      };
    }
  }

  let searchKey = value.searchKey.trim();

  if (value.searchProvider && value.useSavedSearchKey) {
    if (!existing?.searchKeySecretId) {
      return { ok: false as const, state: { error: "Enter the search key." } satisfies ActionState };
    }

    try {
      searchKey = await readAiSecret(userId, existing.searchKeySecretId);
    } catch {
      return {
        ok: false as const,
        state: {
          error: "The saved search key could not be read. Enter it again.",
        } satisfies ActionState,
      };
    }
  }

  return {
    ok: true as const,
    value,
    existing,
    apiKey,
    searchKey,
    baseUrl: value.provider === "openai-compatible" ? value.baseUrl.replace(/\/$/, "") : "",
  };
}

export async function testAiConnection(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/account/ai");
  }

  if (!hasSecretKey()) {
    return { error: "Add SUPABASE_SECRET_KEY to .env.local on the server, then try again." };
  }

  const resolved = await resolveKeys(user.id, formData);

  if (!resolved.ok) {
    return resolved.state;
  }

  const tested = await testModelConnection({
    provider: resolved.value.provider,
    model: resolved.value.model,
    apiKey: resolved.apiKey,
    baseUrl: resolved.baseUrl,
    evaluatorModel: resolved.value.sameEvaluator ? null : resolved.value.evaluatorModel,
  });

  if (!tested.ok) {
    return { error: tested.error };
  }

  return { message: "Connected. You can save these settings." };
}

export async function saveAiSettings(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/account/ai");
  }

  if (!hasSecretKey()) {
    return { error: "Add SUPABASE_SECRET_KEY to .env.local on the server, then try again." };
  }

  const resolved = await resolveKeys(user.id, formData);

  if (!resolved.ok) {
    return resolved.state;
  }

  const tested = await testModelConnection({
    provider: resolved.value.provider,
    model: resolved.value.model,
    apiKey: resolved.apiKey,
    baseUrl: resolved.baseUrl,
    evaluatorModel: resolved.value.sameEvaluator ? null : resolved.value.evaluatorModel,
  });

  if (!tested.ok) {
    return { error: tested.error };
  }

  let apiSecretId = resolved.existing?.apiKeySecretId ?? null;
  let apiLast4 = resolved.existing?.apiKeyLast4 ?? null;
  let createdApiSecret: string | null = null;

  if (!resolved.value.useSavedKey) {
    try {
      apiSecretId = await createAiSecret(resolved.apiKey);
      createdApiSecret = apiSecretId;
      apiLast4 = keyHint(resolved.apiKey);
    } catch {
      return { error: "The key could not be saved. Try again." };
    }
  }

  let searchSecretId: string | null = null;
  let searchLast4: string | null = null;
  let createdSearchSecret: string | null = null;

  if (resolved.value.searchProvider) {
    if (resolved.value.useSavedSearchKey && resolved.existing?.searchKeySecretId) {
      searchSecretId = resolved.existing.searchKeySecretId;
      searchLast4 = resolved.existing.searchKeyLast4;
    } else {
      try {
        searchSecretId = await createAiSecret(resolved.searchKey);
        createdSearchSecret = searchSecretId;
        searchLast4 = keyHint(resolved.searchKey);
      } catch {
        if (createdApiSecret) {
          await discardUnattachedSecret(createdApiSecret);
        }

        return { error: "The search key could not be saved. Try again." };
      }
    }
  }

  const admin = createAdminClient();
  const { error } = await admin.from("ai_settings").upsert({
    user_id: user.id,
    provider: resolved.value.provider,
    model: resolved.value.model,
    base_url: resolved.baseUrl || null,
    api_key_secret_id: apiSecretId,
    api_key_last4: apiLast4,
    evaluator_model: resolved.value.sameEvaluator ? null : resolved.value.evaluatorModel,
    search_provider: resolved.value.searchProvider || null,
    search_key_secret_id: searchSecretId,
    search_key_last4: searchLast4,
    verified_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  if (error) {
    if (createdApiSecret) {
      await discardUnattachedSecret(createdApiSecret);
    }

    if (createdSearchSecret) {
      await discardUnattachedSecret(createdSearchSecret);
    }

    return { error: "The settings could not be saved. Try again." };
  }

  revalidatePath("/account");
  redirect("/account");
}

export async function removeAiSettings(): Promise<ActionState> {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/account/ai");
  }

  if (!hasSecretKey()) {
    return { error: "Add SUPABASE_SECRET_KEY to .env.local on the server, then try again." };
  }

  const admin = createAdminClient();
  const { error } = await admin.from("ai_settings").delete().eq("user_id", user.id);

  if (error) {
    return { error: "AI settings couldn't be removed. Try again." };
  }

  revalidatePath("/account");
  redirect("/account");
}
