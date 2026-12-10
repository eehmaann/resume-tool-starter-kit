"use server";

import { revalidatePath } from "next/cache";
import { APICallError } from "ai";
import { planTurn } from "@/agent/formPlan";
import { describeProviderFailure, type ProviderFailure } from "@/agent/errors";
import { getSignedInUser } from "@/lib/auth";
import { isMissingTable, plansSetupMessage } from "@/lib/database-setup";
import { readItems, readMessages, type PlanItem, type PlanMessage } from "@/lib/plan-record";
import { createClient } from "@/lib/supabase/server";

export async function sendPlanMessage(_previous: { error?: string } | null, formData: FormData) {
  const user = await getSignedInUser();
  const gap = String(formData.get("gap") ?? "").trim();
  const text = String(formData.get("message") ?? "").trim();
  const count = Number(formData.get("count") ?? 0);
  const total = Number(formData.get("total") ?? 0);

  if (!user) {
    return { error: "You need to be signed in." };
  }

  if (!gap || !text) {
    return { error: "Write a message first." };
  }

  const supabase = await createClient();
  const existing = await supabase.from("plans").select("id, messages").eq("user_id", user.id).eq("gap_label", gap).maybeSingle();

  if (existing.error && isMissingTable(existing.error)) {
    return { error: plansSetupMessage };
  }

  const messages = readMessages(existing.data?.messages);
  const thread = messages.map((message) => `${message.role}: ${message.text}`).join("\n");

  try {
    const answer = await planTurn(user.id, gap, count, total, thread, text);
    const next: PlanMessage[] = [
      ...messages,
      { role: "person", text },
      {
        role: "agent",
        text: answer.reply.trim() || "Tell me where you could try this, and what you would make.",
        ideas: answer.alreadyHave ? [] : answer.ideas.filter((idea) => idea.title.trim()),
        alreadyHave: answer.alreadyHave,
      },
    ];
    const saved = existing.data
      ? await supabase.from("plans").update({ messages: next, updated_at: new Date().toISOString() }).eq("id", existing.data.id).eq("user_id", user.id)
      : await supabase.from("plans").insert({ user_id: user.id, gap_label: gap, messages: next, items: [] });

    if (saved.error) {
      return { error: saved.error.code && isMissingTable(saved.error) ? plansSetupMessage : "The message could not be saved. Try again." };
    }
  } catch (error) {
    if (error instanceof Error && error.message === "Add your own model in AI settings.") {
      return { error: error.message };
    }

    const failure: ProviderFailure = APICallError.isInstance(error)
      ? { name: error.name, statusCode: error.statusCode, message: error.message }
      : error instanceof Error
        ? { name: error.name, message: error.message }
        : {};
    return { error: describeProviderFailure(failure, "") };
  }

  revalidatePath(`/plans/${encodeURIComponent(gap)}`);
  revalidatePath("/");
  return {};
}

export async function addPlanItem(formData: FormData) {
  const user = await getSignedInUser();
  const gap = String(formData.get("gap") ?? "").trim();

  if (!user || !gap) {
    return;
  }

  const item: PlanItem = {
    id: crypto.randomUUID(),
    title: String(formData.get("title") ?? "").trim(),
    where: String(formData.get("where") ?? "").trim(),
    make: String(formData.get("make") ?? "").trim(),
    byWhen: String(formData.get("byWhen") ?? "").trim(),
    doneWhen: String(formData.get("doneWhen") ?? "").trim(),
  };

  if (!item.title) {
    return;
  }

  const supabase = await createClient();
  const existing = await supabase.from("plans").select("id, items").eq("user_id", user.id).eq("gap_label", gap).maybeSingle();
  const items = readItems(existing.data?.items);

  if (items.some((saved) => saved.title.toLowerCase() === item.title.toLowerCase())) {
    return;
  }

  const next = [...items, item];
  const saved = existing.data
    ? await supabase.from("plans").update({ items: next, updated_at: new Date().toISOString() }).eq("id", existing.data.id).eq("user_id", user.id)
    : await supabase.from("plans").insert({ user_id: user.id, gap_label: gap, messages: [], items: next });

  if (!saved.error) {
    revalidatePath(`/plans/${encodeURIComponent(gap)}`);
    revalidatePath("/");
  }
}

export async function savePlanDetails(formData: FormData) {
  const user = await getSignedInUser();
  const gap = String(formData.get("gap") ?? "").trim();
  const itemId = String(formData.get("itemId") ?? "");

  if (!user || !gap || !itemId) {
    return;
  }

  const supabase = await createClient();
  const existing = await supabase.from("plans").select("id, items").eq("user_id", user.id).eq("gap_label", gap).maybeSingle();
  const items = readItems(existing.data?.items).map((item) =>
    item.id === itemId
      ? {
          ...item,
          where: String(formData.get("where") ?? "").trim(),
          make: String(formData.get("make") ?? "").trim(),
          byWhen: String(formData.get("byWhen") ?? "").trim(),
          doneWhen: String(formData.get("doneWhen") ?? "").trim(),
        }
      : item,
  );

  if (existing.data) {
    await supabase.from("plans").update({ items, updated_at: new Date().toISOString() }).eq("id", existing.data.id).eq("user_id", user.id);
    revalidatePath(`/plans/${encodeURIComponent(gap)}`);
  }
}

export async function addPlanToMaster(formData: FormData) {
  const user = await getSignedInUser();
  const gap = String(formData.get("gap") ?? "").trim();
  const content = String(formData.get("content") ?? "").trim();
  const masterId = String(formData.get("masterId") ?? "");

  if (!user || !content || !masterId) {
    return;
  }

  const supabase = await createClient();
  const owned = await supabase.from("master_resumes").select("id").eq("id", masterId).eq("user_id", user.id).maybeSingle();

  if (!owned.data) {
    return;
  }

  const last = await supabase.from("inferred_items").select("position").eq("master_id", masterId).eq("user_id", user.id).order("position", { ascending: false }).limit(1).maybeSingle();
  await supabase.from("inferred_items").insert({
    user_id: user.id,
    master_id: masterId,
    kind: "bullet",
    content,
    evidence: `From your plan for ${gap}. It waits in Inferred until you add it.`,
    position: (last.data?.position ?? -1) + 1,
  });
  revalidatePath("/master");
  revalidatePath(`/master/${masterId}`);
}
