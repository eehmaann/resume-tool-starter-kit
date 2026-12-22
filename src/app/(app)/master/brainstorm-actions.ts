"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { nextBrainstormTurn, type BrainstormTurn } from "@/agent/brainstormJob";
import { judgeAndCheck } from "@/agent/checkBullet";
import { getSignedInUser } from "@/lib/auth";
import { isMissingTable } from "@/lib/database-setup";
import type { ActionState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import type { NamedSkill } from "@/rules/brainstorm";
import { stripUngivenNumbers } from "@/rules/draft-numbers";

const setupMessage =
  "Brainstorm is not set up yet. Run supabase/migrations/20261208140000_conversations.sql in the Supabase SQL editor, then reload.";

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
  revalidatePath("/master/brainstorm", "layout");
}

type JobContext = {
  id: string;
  masterId: string;
  title: string;
  company: string;
  confidential: boolean;
  place: string;
  bullets: string[];
};

async function loadJob(userId: string, jobId: string): Promise<JobContext | null> {
  const supabase = await createClient();
  const job = await supabase
    .from("jobs")
    .select("id, master_id, company, title, is_confidential")
    .eq("id", jobId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!job.data) {
    return null;
  }

  const bullets = await supabase
    .from("bullets")
    .select("text")
    .eq("job_id", jobId)
    .eq("user_id", userId)
    .order("position");

  return {
    id: job.data.id,
    masterId: job.data.master_id,
    title: job.data.title ?? "",
    company: job.data.company ?? "",
    confidential: job.data.is_confidential === true,
    place: [job.data.company, job.data.title].filter(Boolean).join(" · ") || "Background",
    bullets: (bullets.data ?? []).map((bullet) => bullet.text),
  };
}

async function loadTurns(userId: string, jobId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("conversations")
    .select("id, messages")
    .eq("user_id", userId)
    .eq("topic", "brainstorm a job")
    .eq("target_id", jobId)
    .maybeSingle();

  return { id: data?.id ?? null, turns: readTurns(data?.messages) };
}

function readTurns(value: unknown): BrainstormTurn[] {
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

async function saveSkills(userId: string, masterId: string, jobId: string, skills: NamedSkill[]) {
  if (skills.length === 0) {
    return;
  }

  const supabase = await createClient();
  const [existingSkills, inferred] = await Promise.all([
    supabase.from("skills").select("name").eq("master_id", masterId).eq("user_id", userId),
    supabase
      .from("inferred_items")
      .select("content, position")
      .eq("master_id", masterId)
      .eq("user_id", userId)
      .eq("kind", "skill")
      .order("position", { ascending: false }),
  ]);
  const known = new Set(
    [...(existingSkills.data ?? []).map((skill) => skill.name), ...(inferred.data ?? []).map((item) => item.content)].map(
      (name) => name.trim().toLowerCase(),
    ),
  );
  let position = inferred.data?.[0]?.position ?? -1;
  const rows = [];

  for (const skill of skills) {
    const key = skill.name.trim().toLowerCase();

    if (!key || known.has(key)) {
      continue;
    }

    known.add(key);
    position += 1;
    rows.push({
      user_id: userId,
      master_id: masterId,
      job_id: jobId,
      kind: "skill",
      content: skill.name,
      evidence: skill.evidence,
      position,
    });
  }

  if (rows.length > 0) {
    await supabase.from("inferred_items").insert(rows);
  }
}

async function startBrainstorm(jobId: string): Promise<{ turns: BrainstormTurn[]; error: string | null }> {
  const user = await requireUser();
  const existing = await loadTurns(user.id, jobId);

  if (existing.turns.length > 0) {
    return { turns: existing.turns, error: null };
  }

  const job = await loadJob(user.id, jobId);

  if (!job) {
    return { turns: [], error: "That job couldn't be found." };
  }

  const reply = await nextBrainstormTurn({
    userId: user.id,
    title: job.title,
    company: job.company,
    bullets: job.bullets,
    turns: [],
  });

  if ("error" in reply) {
    return { turns: [], error: reply.error };
  }

  const supabase = await createClient();
  const inserted = await supabase.from("conversations").insert({
    user_id: user.id,
    topic: "brainstorm a job",
    target_id: jobId,
    messages: [reply.turn],
  });

  if (inserted.error) {
    return {
      turns: [],
      error: isMissingTable(inserted.error) ? setupMessage : "The conversation could not be saved. Try again.",
    };
  }

  return { turns: [reply.turn], error: null };
}

export async function sendBrainstorm(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const jobId = String(formData.get("jobId") ?? "");
  const message = String(formData.get("message") ?? "").trim();

  if (!message) {
    return { error: "Write a reply first." };
  }

  const job = await loadJob(user.id, jobId);

  if (!job) {
    return { error: "That job couldn't be found." };
  }

  const existing = await loadTurns(user.id, jobId);
  const person: BrainstormTurn = { role: "person", text: message, drafts: [] };
  const turns = [...existing.turns, person];
  const reply = await nextBrainstormTurn({
    userId: user.id,
    title: job.title,
    company: job.company,
    bullets: job.bullets,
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
        topic: "brainstorm a job",
        target_id: jobId,
        messages,
      });

  if (savedMessages.error) {
    return {
      error: isMissingTable(savedMessages.error) ? setupMessage : "The conversation could not be saved. Try again.",
    };
  }

  await saveSkills(user.id, job.masterId, job.id, reply.skills);
  refresh(job.masterId);
  return { message: "Sent." };
}

export async function addBrainstormBullet(formData: FormData) {
  const user = await requireUser();
  const jobId = String(formData.get("jobId") ?? "");
  const offered = String(formData.get("text") ?? "").trim();
  const job = await loadJob(user.id, jobId);

  if (!job || !offered) {
    return;
  }

  const existing = await loadTurns(user.id, jobId);
  const drafts = existing.turns.flatMap((turn) => turn.drafts.map((draft) => draft.text));

  if (!drafts.includes(offered)) {
    return;
  }

  const personWords = existing.turns.filter((turn) => turn.role === "person").map((turn) => turn.text);
  const cleaned = stripUngivenNumbers(offered, [...job.bullets, ...personWords]);
  const text = cleaned.text.trim();

  if (!text || job.bullets.includes(text)) {
    return;
  }

  const supabase = await createClient();
  const last = await supabase
    .from("bullets")
    .select("position")
    .eq("job_id", jobId)
    .eq("user_id", user.id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const inserted = await supabase
    .from("bullets")
    .insert({
      user_id: user.id,
      job_id: jobId,
      text,
      is_honor: false,
      status: "review",
      source: "brainstorm",
      version: 1,
      position: (last.data?.position ?? -1) + 1,
    })
    .select("id")
    .single();

  if (inserted.error || !inserted.data) {
    return;
  }

  const check = await judgeAndCheck({
    userId: user.id,
    text,
    isHonor: false,
    confidential: job.confidential,
    title: job.title,
    decisions: {},
  });
  await supabase
    .from("bullets")
    .update({
      status: check.status,
      check_result: check,
      accomplishment_types: check.accomplishmentTypes,
      updated_at: new Date().toISOString(),
    })
    .eq("id", inserted.data.id)
    .eq("user_id", user.id);

  refresh(job.masterId);
  const master = await supabase
    .from("master_resumes")
    .select("is_default")
    .eq("id", job.masterId)
    .eq("user_id", user.id)
    .maybeSingle();
  const base = master.data?.is_default ? "/master" : `/master/${job.masterId}`;
  redirect(`${base}?job=${job.id}`);
}

export async function getBrainstormPage(jobId: string) {
  const user = await requireUser();
  const job = await loadJob(user.id, jobId);

  if (!job) {
    return null;
  }

  const supabase = await createClient();
  const [master, talk] = await Promise.all([
    supabase.from("master_resumes").select("is_default").eq("id", job.masterId).eq("user_id", user.id).maybeSingle(),
    startBrainstorm(jobId),
  ]);
  const base = master.data?.is_default ? "/master" : `/master/${job.masterId}`;

  return {
    jobId: job.id,
    title: job.title,
    place: job.place,
    backHref: `${base}?job=${job.id}`,
    bullets: job.bullets,
    turns: talk.turns,
    error: talk.error,
  };
}
