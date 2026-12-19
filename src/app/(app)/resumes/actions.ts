"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { analyzePosting } from "@/agent/analyzePosting";
import { describeProviderFailure } from "@/agent/errors";
import { researchCompany } from "@/agent/researchCompany";
import { getSignedInUser } from "@/lib/auth";
import { isMissingTable, jobProfilesSetupMessage } from "@/lib/database-setup";
import { postingFromForm } from "@/lib/prepare-posting";
import { createClient } from "@/lib/supabase/server";
import { resolveJobTitle } from "@/rules/job-title";
import { classifyPosting, type PostingRead } from "@/rules/read-posting";

export type CreateState = {
  error?: string;
  mode?: "link" | "paste" | "upload";
  url?: string;
  masterId?: string;
  reqNumber?: string;
  resumeName?: string;
  readText?: string;
  read?: PostingRead;
};

export async function checkFit(_previous: CreateState | null, formData: FormData): Promise<CreateState> {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const mode = formMode(formData.get("mode"));
  const base: CreateState = {
    mode,
    url: String(formData.get("url") ?? ""),
    masterId,
    reqNumber: String(formData.get("reqNumber") ?? ""),
    resumeName: String(formData.get("resumeName") ?? ""),
  };
  const supabase = await createClient();
  const owned = await supabase.from("master_resumes").select("id, target_name").eq("id", masterId).eq("user_id", user.id).maybeSingle();

  if (!owned.data) {
    return { ...base, error: "Choose a master resume." };
  }

  const posting = await postingFromForm(formData);

  if (!posting.ok && "error" in posting) {
    const previous = String(formData.get("readText") ?? "");
    const kept = previous.trim() ? classifyPosting(previous) : null;

    return {
      ...base,
      error: posting.error,
      read: kept && kept.status !== "full" && kept.status !== "unreadable" ? kept : undefined,
      readText: previous,
    };
  }

  if (!posting.ok) {
    return { ...base, read: posting.read, readText: posting.text, url: posting.url ?? base.url };
  }

  let profileId = "";

  try {
    const analyzed = await analyzePosting(user.id, posting.text);
    const research = await researchCompany(user.id, analyzed.company, analyzed.about || posting.text.slice(0, 1500));
    const title = resolveJobTitle(analyzed.title, typeof owned.data.target_name === "string" ? owned.data.target_name : "");
    const inserted = await supabase
      .from("job_profiles")
      .insert({
        user_id: user.id,
        master_id: masterId,
        purpose: "application",
        source_url: posting.url,
        source_text: posting.text,
        read_status: posting.status,
        company: analyzed.company,
        title,
        req_number: base.reqNumber?.trim() ?? "",
        name: base.resumeName?.trim() ?? "",
        skills: analyzed.skills,
        themes: analyzed.themes,
        seniority: analyzed.seniority,
        likely_problems: analyzed.likelyProblems,
        company_research: research,
      })
      .select("id")
      .single();

    if (inserted.error || !inserted.data) {
      return {
        ...base,
        error: isMissingTable(inserted.error) ? jobProfilesSetupMessage : "The job profile could not be saved. Try again.",
      };
    }

    profileId = inserted.data.id;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    return {
      ...base,
      error:
        message === "Add your own model in AI settings."
          ? message
          : describeProviderFailure(error instanceof Error ? { name: error.name, message: error.message } : {}, ""),
    };
  }

  redirect(`/resumes/create/${profileId}`);
}

export async function saveJobTitle(_previous: { error?: string } | null, formData: FormData) {
  const user = await requireUser();
  const profileId = String(formData.get("profileId") ?? "");
  const resumeId = String(formData.get("resumeId") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const supabase = await createClient();

  if (!title) {
    return { error: "Enter the job title." };
  }

  const updated = await supabase
    .from("job_profiles")
    .update({ title, updated_at: new Date().toISOString() })
    .eq("id", profileId)
    .eq("user_id", user.id)
    .eq("purpose", "application");

  if (updated.error) {
    return { error: "The job title could not be saved. Try again." };
  }

  revalidatePath(`/resumes/create/${profileId}`);
  revalidatePath(`/resumes/create/${profileId}/fit`);
  revalidatePath("/resumes");

  if (resumeId) {
    revalidatePath(`/resumes/${resumeId}`);
    revalidatePath(`/resumes/${resumeId}/strengths`);
  }

  return {};
}

export async function chooseCompany(_previous: { error?: string } | null, formData: FormData) {
  const user = await requireUser();
  const profileId = String(formData.get("profileId") ?? "");
  const company = String(formData.get("company") ?? "").trim();
  const supabase = await createClient();
  const row = await supabase
    .from("job_profiles")
    .select("id, source_text")
    .eq("id", profileId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!row.data) {
    return { error: "That job profile could not be found." };
  }

  if (!company) {
    return { error: "Choose the company, or skip company research." };
  }

  try {
    const research = await researchCompany(user.id, company, String(row.data.source_text ?? "").slice(0, 1500));
    const updated = await supabase
      .from("job_profiles")
      .update({ company, company_research: research, updated_at: new Date().toISOString() })
      .eq("id", profileId)
      .eq("user_id", user.id);

    if (updated.error) {
      return { error: "The company choice could not be saved. Try again." };
    }
  } catch (error) {
    return {
      error: describeProviderFailure(error instanceof Error ? { name: error.name, message: error.message } : {}, ""),
    };
  }

  revalidatePath(`/resumes/create/${profileId}`);
  return {};
}

export async function skipCompanyResearch(formData: FormData) {
  const user = await requireUser();
  const profileId = String(formData.get("profileId") ?? "");
  const supabase = await createClient();
  await supabase
    .from("job_profiles")
    .update({
      company_research: {
        status: "skipped",
        facts: [],
        companies: [],
        note: "Company research was skipped.",
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", profileId)
    .eq("user_id", user.id);
  revalidatePath(`/resumes/create/${profileId}`);
}

async function requireUser() {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/resumes/create");
  }

  return user;
}

function formMode(value: FormDataEntryValue | null): "link" | "paste" | "upload" {
  return value === "paste" || value === "upload" ? value : "link";
}
