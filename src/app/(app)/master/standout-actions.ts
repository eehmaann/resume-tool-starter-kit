"use server";

import { revalidatePath } from "next/cache";
import { APICallError } from "ai";
import { clearerBullet } from "@/agent/formPlan";
import { judgeAndCheck } from "@/agent/checkBullet";
import { describeProviderFailure, type ProviderFailure } from "@/agent/errors";
import { getSignedInUser } from "@/lib/auth";
import { readDecisions } from "@/lib/bullet-record";
import { isMissingTable } from "@/lib/database-setup";
import { createClient } from "@/lib/supabase/server";
import { stripUngivenNumbers } from "@/rules/draft-numbers";
import { guardAdapted } from "@/rules/tailor";

export async function draftClearerWording(_previous: { error?: string; text?: string; suggestionId?: string } | null, formData: FormData) {
  const user = await getSignedInUser();
  const bulletId = String(formData.get("bulletId") ?? "");
  const theme = String(formData.get("theme") ?? "");
  const suggestionId = String(formData.get("suggestionId") ?? "");

  if (!user) {
    return { error: "You need to be signed in." };
  }

  const supabase = await createClient();
  const bullet = await supabase.from("bullets").select("id, text").eq("id", bulletId).eq("user_id", user.id).maybeSingle();

  if (!bullet.data) {
    return { error: "That bullet could not be found." };
  }

  try {
    const text = await clearerBullet(user.id, bullet.data.text, theme);
    const guarded = guardAdapted(bullet.data.text, text, [bullet.data.text], "", []);
    const stripped = stripUngivenNumbers(guarded.text, [bullet.data.text]);

    if (guarded.reverted || stripped.removed.length > 0 || !stripped.text || stripped.text === bullet.data.text) {
      return { error: "A clearer version would have changed the meaning or added a fact, so nothing was suggested.", suggestionId };
    }

    return { text: stripped.text, suggestionId };
  } catch (error) {
    if (error instanceof Error && error.message === "Add your own model in AI settings.") {
      return { error: error.message, suggestionId };
    }

    const failure: ProviderFailure = APICallError.isInstance(error)
      ? { name: error.name, statusCode: error.statusCode, message: error.message }
      : error instanceof Error
        ? { name: error.name, message: error.message }
        : {};
    return { error: describeProviderFailure(failure, ""), suggestionId };
  }
}

export async function acceptClearerWording(formData: FormData) {
  const user = await getSignedInUser();
  const bulletId = String(formData.get("bulletId") ?? "");
  const wording = String(formData.get("wording") ?? "").trim();
  const suggestionId = String(formData.get("suggestionId") ?? "");
  const masterId = String(formData.get("masterId") ?? "");

  if (!user || !wording) {
    return;
  }

  const supabase = await createClient();
  const bullet = await supabase
    .from("bullets")
    .select("id, text, is_honor, decisions, version, job_id")
    .eq("id", bulletId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!bullet.data) {
    return;
  }

  const guarded = guardAdapted(bullet.data.text, wording, [bullet.data.text], "", []);
  const stripped = stripUngivenNumbers(guarded.text, [bullet.data.text]);

  if (guarded.reverted || stripped.removed.length > 0 || !stripped.text) {
    return;
  }

  const job = bullet.data.job_id
    ? await supabase.from("jobs").select("title, is_confidential, master_id").eq("id", bullet.data.job_id).eq("user_id", user.id).maybeSingle()
    : { data: null };
  const check = await judgeAndCheck({
    userId: user.id,
    text: stripped.text,
    isHonor: bullet.data.is_honor,
    confidential: Boolean(job.data?.is_confidential),
    title: job.data?.title ?? "",
    decisions: readDecisions(bullet.data.decisions),
  });
  await supabase
    .from("bullets")
    .update({
      text: stripped.text,
      version: (bullet.data.version ?? 1) + 1,
      status: "review",
      check_result: check,
      updated_at: new Date().toISOString(),
    })
    .eq("id", bulletId)
    .eq("user_id", user.id);

  if (suggestionId && masterId) {
    const recorded = await supabase.from("standout_decisions").insert({
      user_id: user.id,
      master_id: masterId,
      suggestion_id: suggestionId,
      decision: "accepted",
    });

    if (recorded.error && !isMissingTable(recorded.error)) {
      return;
    }
  }

  revalidatePath("/master");
  revalidatePath(`/master/${job.data?.master_id ?? masterId}`);
}

export async function declineSuggestion(formData: FormData) {
  const user = await getSignedInUser();
  const suggestionId = String(formData.get("suggestionId") ?? "");
  const masterId = String(formData.get("masterId") ?? "");

  if (!user || !suggestionId || !masterId) {
    return;
  }

  const supabase = await createClient();
  const saved = await supabase.from("standout_decisions").insert({
    user_id: user.id,
    master_id: masterId,
    suggestion_id: suggestionId,
    decision: "declined",
  });

  if (saved.error && isMissingTable(saved.error)) {
    return;
  }

  revalidatePath("/master");
  revalidatePath(`/master/${masterId}`);
}
