"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { judgeAndCheck } from "@/agent/checkBullet";
import { nextTalkTurn, type TalkTurn } from "@/agent/talkBullet";
import { getSignedInUser } from "@/lib/auth";
import { readCheck, readDecisions } from "@/lib/bullet-record";
import { isMissingTable } from "@/lib/database-setup";
import type { ActionState } from "@/lib/forms";
import { applyTilde } from "@/rules/metrics";
import { createClient } from "@/lib/supabase/server";

async function requireUser() {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/master");
  }

  return user;
}

function refresh(masterId: string) {
  revalidatePath("/master");
  revalidatePath(`/master/${masterId}`);
  revalidatePath("/master/talk", "layout");
}

type BulletContext = {
  id: string;
  text: string;
  isHonor: boolean;
  version: number;
  masterId: string;
  title: string;
  place: string;
  confidential: boolean;
  jobId: string | null;
  decisions: ReturnType<typeof readDecisions>;
};

async function loadBullet(userId: string, bulletId: string): Promise<BulletContext | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("bullets")
    .select("id, text, is_honor, version, decisions, job_id, education_id")
    .eq("id", bulletId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!data) {
    return null;
  }

  if (data.job_id) {
    const job = await supabase
      .from("jobs")
      .select("master_id, company, title, is_confidential")
      .eq("id", data.job_id)
      .eq("user_id", userId)
      .maybeSingle();

    if (!job.data) {
      return null;
    }

    return {
      id: data.id,
      text: data.text,
      isHonor: data.is_honor,
      version: data.version,
      masterId: job.data.master_id,
      title: job.data.title,
      place: [job.data.company, job.data.title].filter(Boolean).join(" · "),
      confidential: job.data.is_confidential === true,
      jobId: data.job_id,
      decisions: readDecisions(data.decisions),
    };
  }

  const education = await supabase
    .from("education")
    .select("master_id, school")
    .eq("id", data.education_id)
    .eq("user_id", userId)
    .maybeSingle();

  if (!education.data) {
    return null;
  }

  return {
    id: data.id,
    text: data.text,
    isHonor: data.is_honor,
    version: data.version,
    masterId: education.data.master_id,
    title: education.data.school,
    place: education.data.school,
    confidential: false,
    jobId: null,
    decisions: readDecisions(data.decisions),
  };
}

async function saveCheck(userId: string, bullet: BulletContext, text = bullet.text, decisions = bullet.decisions) {
  const supabase = await createClient();
  const check = await judgeAndCheck({
    userId,
    text,
    isHonor: bullet.isHonor,
    confidential: bullet.confidential,
    title: bullet.title,
    decisions,
  });
  const { error } = await supabase
    .from("bullets")
    .update({
      text,
      decisions,
      status: check.status,
      check_result: check,
      accomplishment_types: check.accomplishmentTypes,
      updated_at: new Date().toISOString(),
    })
    .eq("id", bullet.id)
    .eq("user_id", userId);

  return error ? "The check couldn't be saved. Try again." : null;
}

export async function checkBulletAction(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const bullet = await loadBullet(user.id, String(formData.get("bulletId") ?? ""));

  if (!bullet) {
    return { error: "That bullet couldn't be found." };
  }

  const error = await saveCheck(user.id, bullet);

  if (error) {
    return { error };
  }

  refresh(bullet.masterId);
  return { message: "Checked." };
}

export async function checkMasterResume(formData: FormData) {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const supabase = await createClient();
  const jobs = await supabase.from("jobs").select("id").eq("master_id", masterId).eq("user_id", user.id);
  const education = await supabase
    .from("education")
    .select("id")
    .eq("master_id", masterId)
    .eq("user_id", user.id);
  const jobIds = (jobs.data ?? []).map((job) => job.id);
  const educationIds = (education.data ?? []).map((item) => item.id);
  const bulletIds: string[] = [];

  if (jobIds.length > 0) {
    const rows = await supabase.from("bullets").select("id").in("job_id", jobIds).eq("user_id", user.id);
    bulletIds.push(...(rows.data ?? []).map((row) => row.id));
  }

  if (educationIds.length > 0) {
    const rows = await supabase
      .from("bullets")
      .select("id")
      .in("education_id", educationIds)
      .eq("user_id", user.id);
    bulletIds.push(...(rows.data ?? []).map((row) => row.id));
  }

  for (const bulletId of bulletIds) {
    const bullet = await loadBullet(user.id, bulletId);

    if (bullet) {
      await saveCheck(user.id, bullet);
    }
  }

  refresh(masterId);
}

export async function answerNumber(formData: FormData) {
  const user = await requireUser();
  const bullet = await loadBullet(user.id, String(formData.get("bulletId") ?? ""));
  const raw = String(formData.get("numberRaw") ?? "");
  const choice = formData.get("choice") === "estimate" ? "estimate" : "exact";

  if (!bullet || !raw) {
    return;
  }

  const numbers = [
    ...(bullet.decisions.numbers ?? []).filter((item) => item.raw !== raw),
    { raw, choice },
  ] as const;
  const decisions = {
    ...bullet.decisions,
    keptAsIs: false,
    numbers: [...numbers],
  };
  const text = choice === "estimate" ? applyTilde(bullet.text, raw) : bullet.text;
  await saveCheck(user.id, bullet, text, decisions);
  refresh(bullet.masterId);
}

export async function acceptScale(formData: FormData) {
  const user = await requireUser();
  const bullet = await loadBullet(user.id, String(formData.get("bulletId") ?? ""));

  if (!bullet) {
    return;
  }

  await saveCheck(user.id, bullet, bullet.text, { ...bullet.decisions, outOfScaleAccepted: true });
  refresh(bullet.masterId);
}

export async function keepBullet(formData: FormData) {
  const user = await requireUser();
  const bullet = await loadBullet(user.id, String(formData.get("bulletId") ?? ""));

  if (!bullet) {
    return;
  }

  await saveCheck(user.id, bullet, bullet.text, { ...bullet.decisions, keptAsIs: true });
  refresh(bullet.masterId);
}

async function loadTurns(userId: string, bulletId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("conversations")
    .select("id, messages")
    .eq("user_id", userId)
    .eq("topic", "talk it through")
    .eq("target_id", bulletId)
    .maybeSingle();
  return { id: data?.id ?? null, turns: readTurns(data?.messages) };
}

function readTurns(value: unknown): TalkTurn[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const turn = item as { role?: string; text?: string; drafts?: { text?: string }[] };

    if ((turn.role !== "agent" && turn.role !== "person") || typeof turn.text !== "string") {
      return [];
    }

    const drafts = Array.isArray(turn.drafts)
      ? turn.drafts.flatMap((draft) => (typeof draft?.text === "string" ? [{ text: draft.text }] : []))
      : [];

    return [{ role: turn.role, text: turn.text, drafts }];
  });
}

async function issueMessages(userId: string, bulletId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("bullets")
    .select("check_result")
    .eq("id", bulletId)
    .eq("user_id", userId)
    .maybeSingle();

  return (readCheck(data?.check_result)?.issues ?? []).map((issue) => issue.message);
}

export async function startTalk(bulletId: string): Promise<{ turns: TalkTurn[]; error: string | null }> {
  const user = await requireUser();
  const existing = await loadTurns(user.id, bulletId);

  if (existing.turns.length > 0) {
    return { turns: existing.turns, error: null };
  }

  const bullet = await loadBullet(user.id, bulletId);

  if (!bullet) {
    return { turns: [], error: "That bullet couldn't be found." };
  }

  const reply = await nextTalkTurn({
    userId: user.id,
    bullet: bullet.text,
    title: bullet.title,
    issues: await issueMessages(user.id, bulletId),
    turns: [],
  });

  if ("error" in reply) {
    return { turns: [], error: reply.error };
  }

  const supabase = await createClient();
  const inserted = await supabase.from("conversations").insert({
    user_id: user.id,
    topic: "talk it through",
    target_id: bulletId,
    messages: [reply.turn],
  });

  if (inserted.error) {
    return {
      turns: [],
      error: isMissingTable(inserted.error)
        ? "Talk it through is not set up yet. Run supabase/migrations/20261208140000_conversations.sql in the Supabase SQL editor, then reload."
        : "The conversation could not be saved. Try again.",
    };
  }

  return { turns: [reply.turn], error: null };
}

export async function sendTalk(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const bulletId = String(formData.get("bulletId") ?? "");
  const message = String(formData.get("message") ?? "").trim();

  if (!message) {
    return { error: "Write a reply first." };
  }

  const bullet = await loadBullet(user.id, bulletId);

  if (!bullet) {
    return { error: "That bullet couldn't be found." };
  }

  const existing = await loadTurns(user.id, bulletId);
  const person: TalkTurn = { role: "person", text: message, drafts: [] };
  const turns = [...existing.turns, person];
  const reply = await nextTalkTurn({
    userId: user.id,
    bullet: bullet.text,
    title: bullet.title,
    issues: await issueMessages(user.id, bulletId),
    turns,
  });

  if ("error" in reply) {
    return { error: reply.error };
  }

  const messages = [...turns, reply.turn];
  const supabase = await createClient();

  const savedMessages = existing.id
    ? await supabase
        .from("conversations")
        .update({ messages, updated_at: new Date().toISOString() })
        .eq("id", existing.id)
        .eq("user_id", user.id)
    : await supabase.from("conversations").insert({
        user_id: user.id,
        topic: "talk it through",
        target_id: bulletId,
        messages,
      });

  if (savedMessages.error) {
    return {
      error: isMissingTable(savedMessages.error)
        ? "Talk it through is not set up yet. Run supabase/migrations/20261208140000_conversations.sql in the Supabase SQL editor, then reload."
        : "The conversation could not be saved. Try again.",
    };
  }

  refresh(bullet.masterId);
  return { message: "Sent." };
}

export async function useTalkVersion(formData: FormData) {
  const user = await requireUser();
  const bullet = await loadBullet(user.id, String(formData.get("bulletId") ?? ""));
  const text = String(formData.get("text") ?? "").trim();

  if (!bullet || !text) {
    return;
  }

  const supabase = await createClient();
  await supabase
    .from("bullets")
    .update({
      text,
      version: bullet.version + 1,
      decisions: {},
      check_result: null,
      status: "review",
      updated_at: new Date().toISOString(),
    })
    .eq("id", bullet.id)
    .eq("user_id", user.id);
  const refreshed = await loadBullet(user.id, bullet.id);

  if (refreshed) {
    await saveCheck(user.id, { ...refreshed, decisions: {} });
  }

  refresh(bullet.masterId);
  const master = await supabase
    .from("master_resumes")
    .select("is_default")
    .eq("id", bullet.masterId)
    .eq("user_id", user.id)
    .maybeSingle();
  const base = master.data?.is_default ? "/master" : `/master/${bullet.masterId}`;
  redirect(bullet.jobId ? `${base}?job=${bullet.jobId}` : base);
}

export async function getTalkPage(bulletId: string) {
  const user = await requireUser();
  const bullet = await loadBullet(user.id, bulletId);

  if (!bullet) {
    return null;
  }

  const supabase = await createClient();
  const [master, saved, talk] = await Promise.all([
    supabase
      .from("master_resumes")
      .select("is_default")
      .eq("id", bullet.masterId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("bullets").select("check_result").eq("id", bulletId).eq("user_id", user.id).maybeSingle(),
    startTalk(bulletId),
  ]);
  const base = master.data?.is_default ? "/master" : `/master/${bullet.masterId}`;

  return {
    bulletId: bullet.id,
    text: bullet.text,
    place: bullet.place,
    backHref: bullet.jobId ? `${base}?job=${bullet.jobId}` : base,
    issues: (readCheck(saved.data?.check_result)?.issues ?? []).map((issue) => issue.message),
    turns: talk.turns,
    error: talk.error,
  };
}
