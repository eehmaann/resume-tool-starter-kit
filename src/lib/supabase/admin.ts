import "server-only";

import { createClient } from "@supabase/supabase-js";

export function hasSecretKey() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    throw new Error("Supabase is not configured on the server.");
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export async function createAiSecret(secret: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("create_ai_secret", { secret });

  if (error || typeof data !== "string") {
    throw new Error("The key could not be saved. Try again.");
  }

  return data;
}

export async function readAiSecret(userId: string, secretId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("read_ai_secret", {
    target_user: userId,
    secret_id: secretId,
  });

  if (error || typeof data !== "string" || data.length === 0) {
    throw new Error("The saved key could not be read. Save it again in AI settings.");
  }

  return data;
}

export async function discardUnattachedSecret(secretId: string) {
  const admin = createAdminClient();
  await admin.rpc("discard_unattached_ai_secret", { secret_id: secretId });
}

export async function deleteAuthUser(userId: string) {
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(userId);

  if (error) {
    throw new Error("The account could not be deleted. Try again.");
  }
}
