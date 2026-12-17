"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { findTransferable } from "@/agent/transferable";
import { describeProviderFailure } from "@/agent/errors";
import { getSignedInUser } from "@/lib/auth";
import { loadFitResume } from "@/lib/fit-data";
import { loadJobProfile } from "@/lib/job-data";
import { createClient } from "@/lib/supabase/server";
import { resumeBullets, topThemes } from "@/rules/fit-check";
import { acceptPortfolioBullet } from "@/rules/portfolio-gaps";

const reasons = new Set(["career-change", "stretch", "company", "other", ""]);

export async function saveFitReason(profileId: string, reason: string) {
  const user = await requireUser();

  if (!reasons.has(reason)) {
    return;
  }

  const supabase = await createClient();
  await supabase.from("fit_checks").update({ reason }).eq("user_id", user.id).eq("job_profile_id", profileId);
}

export async function createSecondMaster(_previous: { error?: string } | null, formData: FormData) {
  const user = await requireUser();
  const profileId = String(formData.get("profileId") ?? "");
  const masterId = String(formData.get("masterId") ?? "");
  const reason = String(formData.get("reason") ?? "");
  const loaded = await loadJobProfile(user.id, profileId);
  const resume = await loadFitResume(user.id, masterId);

  if (!loaded.profile || loaded.profile.masterId !== masterId || !resume) {
    return { error: "That fit check could not be found." };
  }

  if (reasons.has(reason)) {
    await saveFitReason(profileId, reason);
  }

  const role = [loaded.profile.title, loaded.profile.company].filter(Boolean).join(" at ");
  const themes = topThemes(loaded.profile.themes).map((theme) => theme.work);
  const resumeText = [
    ...resume.skills.map((skill) => `Skill: ${skill}`),
    ...resume.jobs.flatMap((job) => [
      `${job.title} at ${job.company}`,
      ...resumeBullets([job]).map((bullet) => bullet.text),
    ]),
  ].join("\n");
  let transferable: Awaited<ReturnType<typeof findTransferable>>;

  try {
    transferable = await findTransferable(user.id, role || "this role", themes, resumeText);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    return {
      error:
        message === "Add your own model in AI settings."
          ? message
          : describeProviderFailure(error instanceof Error ? { name: error.name, message: error.message } : {}, ""),
    };
  }

  const supabase = await createClient();
  const name = `Master resume for ${loaded.profile.title || "this role"}`.slice(0, 80);
  const created = await supabase
    .from("master_resumes")
    .insert({ user_id: user.id, name, is_default: false })
    .select("id")
    .single();

  if (created.error || !created.data) {
    return { error: "The master resume could not be created. Try again." };
  }

  const items = [
    ...transferable.skills.map((skill) => ({ kind: "skill" as const, content: skill.name, evidence: skill.evidence })),
    ...transferable.bullets.map((bullet) => ({ kind: "bullet" as const, content: bullet.text, evidence: bullet.evidence })),
  ];

  if (items.length > 0) {
    const inserted = await supabase.from("inferred_items").insert(
      items.map((item, index) => ({
        user_id: user.id,
        master_id: created.data.id,
        kind: item.kind,
        content: item.content,
        evidence: item.evidence,
        position: index,
      })),
    );

    if (inserted.error) {
      return { error: "The master resume was created, but the transferable items could not be saved. Try again." };
    }
  }

  revalidatePath("/master");
  redirect(`/master/${created.data.id}`);
}

export async function savePortfolioDraft(_previous: { error?: string; message?: string } | null, formData: FormData) {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const profileId = String(formData.get("profileId") ?? "");
  const itemId = String(formData.get("itemId") ?? "");
  const text = String(formData.get("text") ?? "");
  const supabase = await createClient();
  const item = await supabase
    .from("inferred_items")
    .select("id, evidence")
    .eq("id", itemId)
    .eq("user_id", user.id)
    .eq("master_id", masterId)
    .eq("kind", "bullet")
    .maybeSingle();

  if (!item.data?.evidence) {
    return { error: "That draft could not be found." };
  }

  const source = await portfolioSource(user.id, masterId, item.data.evidence);
  const next = acceptPortfolioBullet(text, item.data.evidence, source);

  if (!next) {
    return { error: "Keep the bullet to details in the portfolio quote, including any numbers." };
  }

  const saved = await supabase.from("inferred_items").update({ content: next }).eq("id", itemId).eq("user_id", user.id);

  if (saved.error) {
    return { error: "The bullet could not be saved. Try again." };
  }

  revalidatePath(`/resumes/create/${profileId}/fit`);
  return { message: "Saved the draft. It is not on the master resume yet." };
}

export async function addPortfolioBullet(_previous: { error?: string; message?: string } | null, formData: FormData) {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const profileId = String(formData.get("profileId") ?? "");
  const jobId = String(formData.get("jobId") ?? "");
  const itemId = String(formData.get("itemId") ?? "");
  const text = String(formData.get("text") ?? "");
  const evidence = String(formData.get("evidence") ?? "");
  const supabase = await createClient();
  const job = await supabase.from("jobs").select("id").eq("id", jobId).eq("user_id", user.id).eq("master_id", masterId).maybeSingle();

  if (!job.data) {
    return { error: "Choose the job this bullet belongs to." };
  }

  let quote = evidence;
  let draft = text;

  if (itemId) {
    const item = await supabase
      .from("inferred_items")
      .select("id, evidence, content")
      .eq("id", itemId)
      .eq("user_id", user.id)
      .eq("master_id", masterId)
      .eq("kind", "bullet")
      .maybeSingle();

    if (!item.data) {
      return { error: "That draft could not be found." };
    }

    quote = item.data.evidence;
    draft = text || item.data.content;
  }

  const source = await portfolioSource(user.id, masterId, quote);
  const next = acceptPortfolioBullet(draft, quote, source);

  if (!next) {
    return { error: "Keep the bullet to details in the portfolio quote, including any numbers." };
  }

  const last = await supabase
    .from("bullets")
    .select("position")
    .eq("job_id", jobId)
    .eq("user_id", user.id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const inserted = await supabase.from("bullets").insert({
    user_id: user.id,
    job_id: jobId,
    text: next,
    is_honor: false,
    status: "review",
    version: 1,
    source: "upload",
    position: (last.data?.position ?? 0) + 1,
  });

  if (inserted.error) {
    return { error: "The bullet could not be added to the master resume. Try again." };
  }

  if (itemId) {
    await supabase.from("inferred_items").delete().eq("id", itemId).eq("user_id", user.id);
  }

  revalidatePath("/master");
  revalidatePath(`/resumes/create/${profileId}/fit`);
  return { message: "Added to the master resume." };
}

async function portfolioSource(userId: string, masterId: string, quote: string) {
  const supabase = await createClient();
  const uploads = await supabase
    .from("uploads")
    .select("parsed")
    .eq("user_id", userId)
    .eq("master_id", masterId)
    .eq("kind", "artifact");
  const sources = (uploads.data ?? [])
    .map((row) => {
      const parsed = row.parsed;
      return parsed && typeof parsed === "object" && "sourceText" in parsed && typeof parsed.sourceText === "string" ? parsed.sourceText : "";
    })
    .filter(Boolean);

  return sources.find((source) => source.toLowerCase().includes(quote.trim().toLowerCase())) ?? sources.join("\n\n");
}

async function requireUser() {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/resumes");
  }

  return user;
}
