"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { analyzePosting } from "@/agent/analyzePosting";
import { describeProviderFailure } from "@/agent/errors";
import { getSignedInUser } from "@/lib/auth";
import { isMissingTable, jobProfilesSetupMessage } from "@/lib/database-setup";
import { loadTargetExamples } from "@/lib/job-data";
import { postingFromForm } from "@/lib/prepare-posting";
import { createClient } from "@/lib/supabase/server";
import { combineProfiles, seniorityLevels, type SeniorityLevel, type TargetProfile } from "@/rules/job-profile";
import { classifyPosting } from "@/rules/read-posting";
import type { CreateState } from "@/app/(app)/resumes/actions";

export async function addTargetExample(_previous: CreateState | null, formData: FormData): Promise<CreateState> {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const supabase = await createClient();
  const owned = await supabase.from("master_resumes").select("id").eq("id", masterId).eq("user_id", user.id).maybeSingle();

  if (!owned.data) {
    return { error: "That master resume could not be found." };
  }

  const existing = await loadTargetExamples(user.id, masterId);

  if (existing.examples.length >= 3) {
    return { error: "A target uses 2 or 3 examples. Remove one before adding another." };
  }

  const posting = await postingFromForm(formData);

  if (!posting.ok && "error" in posting) {
    const previous = String(formData.get("readText") ?? "");
    const kept = previous.trim() ? classifyPosting(previous) : null;

    return {
      error: posting.error,
      mode: "link",
      read: kept && kept.status !== "full" && kept.status !== "unreadable" ? kept : undefined,
      readText: previous,
    };
  }

  if (!posting.ok) {
    return { read: posting.read, readText: posting.text, url: posting.url ?? "" };
  }

  try {
    const analyzed = await analyzePosting(user.id, posting.text);
    const inserted = await supabase.from("job_profiles").insert({
      user_id: user.id,
      master_id: masterId,
      purpose: "target",
      source_url: posting.url,
      source_text: posting.text,
      read_status: posting.status,
      company: analyzed.company,
      title: analyzed.title,
      skills: analyzed.skills,
      themes: analyzed.themes,
      seniority: analyzed.seniority,
      likely_problems: analyzed.likelyProblems,
      company_research: { status: "skipped", facts: [], companies: [], note: null },
    });

    if (inserted.error) {
      return { error: isMissingTable(inserted.error) ? jobProfilesSetupMessage : "That posting could not be added. Try again." };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return {
      error:
        message === "Add your own model in AI settings."
          ? message
          : describeProviderFailure(error instanceof Error ? { name: error.name, message: error.message } : {}, ""),
    };
  }

  revalidatePath(`/master/${masterId}/target`);
  redirect(`/master/${masterId}/target`);
}

export async function removeTargetExample(formData: FormData) {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const profileId = String(formData.get("profileId") ?? "");
  const supabase = await createClient();
  await supabase
    .from("job_profiles")
    .delete()
    .eq("id", profileId)
    .eq("master_id", masterId)
    .eq("user_id", user.id)
    .eq("purpose", "target");
  revalidatePath(`/master/${masterId}/target`);
}

export async function saveTarget(_previous: { error?: string } | null, formData: FormData) {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const typed = formData.get("input") === "typed";
  const supabase = await createClient();

  if (!name) {
    return { error: "Name the target." };
  }

  let profile: TargetProfile;
  let level = "";
  let postingIds: string[] = [];

  if (typed) {
    const requested = String(formData.get("level") ?? "");
    level = seniorityLevels.includes(requested as SeniorityLevel) ? requested : "";
    profile = {
      skills: [],
      themes: [],
      level: level as TargetProfile["level"],
      levelNote: "A typed role has less to go on. An example posting would sharpen the skills and the gaps.",
      lessToGoOn: true,
    };
  } else {
    const loaded = await loadTargetExamples(user.id, masterId);

    if (loaded.examples.length < 2 || loaded.examples.length > 3) {
      return { error: "Add 2 or 3 example job descriptions." };
    }

    const combined = combineProfiles(
      loaded.examples.map((example) => ({
        skills: example.skills,
        themes: example.themes,
        level: example.seniority,
      })),
    );
    profile = combined;
    level = combined.level;
    postingIds = loaded.examples.map((example) => example.id);
  }

  const updated = await supabase
    .from("master_resumes")
    .update({
      target_name: name,
      target_level: level,
      target_profile: profile,
      target_posting_ids: postingIds,
      updated_at: new Date().toISOString(),
    })
    .eq("id", masterId)
    .eq("user_id", user.id);

  if (updated.error) {
    return {
      error: isMissingTable(updated.error) ? jobProfilesSetupMessage : "The target could not be saved. Try again.",
    };
  }

  revalidatePath("/master");
  revalidatePath(`/master/${masterId}`);
  redirect(await masterPath(masterId, user.id));
}

export async function clearTarget(formData: FormData) {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const supabase = await createClient();
  await supabase
    .from("master_resumes")
    .update({
      target_name: null,
      target_level: null,
      target_profile: null,
      target_posting_ids: [],
      updated_at: new Date().toISOString(),
    })
    .eq("id", masterId)
    .eq("user_id", user.id);
  revalidatePath("/master");
  revalidatePath(`/master/${masterId}`);
  redirect(await masterPath(masterId, user.id));
}

async function masterPath(masterId: string, userId: string) {
  const supabase = await createClient();
  const row = await supabase.from("master_resumes").select("is_default").eq("id", masterId).eq("user_id", userId).maybeSingle();
  return row.data?.is_default ? "/master" : `/master/${masterId}`;
}

async function requireUser() {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/master");
  }

  return user;
}
