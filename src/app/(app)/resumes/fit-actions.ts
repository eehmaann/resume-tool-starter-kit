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

async function requireUser() {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/resumes");
  }

  return user;
}
