"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSignedInUser } from "@/lib/auth";
import { checked, fieldErrors, type ActionState } from "@/lib/forms";
import {
  bulletSchema,
  educationSchema,
  jobSchema,
  monthValue,
  resumeNameSchema,
  skillSchema,
  yesNo,
} from "@/lib/master-forms";
import { createClient } from "@/lib/supabase/server";

async function requireUser() {
  const user = await getSignedInUser();

  if (!user) {
    redirect("/signin?next=/master");
  }

  return user;
}

function refreshMaster(resumeId?: string) {
  revalidatePath("/master");

  if (resumeId) {
    revalidatePath(`/master/${resumeId}`);
  }
}

async function resumePath(resumeId: string, jobId?: string) {
  const supabase = await createClient();
  const user = await requireUser();
  const { data } = await supabase
    .from("master_resumes")
    .select("is_default")
    .eq("id", resumeId)
    .eq("user_id", user.id)
    .maybeSingle();
  const base = data?.is_default ? "/master" : `/master/${resumeId}`;

  return jobId ? `${base}?job=${jobId}` : base;
}

async function nextPosition(
  table: "jobs" | "education" | "skills",
  masterId: string,
  userId: string,
) {
  const supabase = await createClient();
  const { data } = await supabase
    .from(table)
    .select("position")
    .eq("master_id", masterId)
    .eq("user_id", userId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (data?.position ?? -1) + 1;
}

async function moveRows(
  table: "jobs" | "education" | "skills",
  masterId: string,
  id: string,
  direction: "up" | "down",
) {
  const user = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from(table)
    .select("id, position")
    .eq("master_id", masterId)
    .eq("user_id", user.id)
    .order("position");
  const items = data ?? [];
  const index = items.findIndex((item) => item.id === id);
  const neighbor = direction === "up" ? index - 1 : index + 1;

  if (index < 0 || neighbor < 0 || neighbor >= items.length) {
    return;
  }

  const current = items[index];
  const other = items[neighbor];
  const currentPosition = current.position === other.position
    ? other.position + (direction === "up" ? -1 : 1)
    : other.position;

  await supabase.from(table).update({ position: currentPosition, updated_at: new Date().toISOString() }).eq("id", current.id);
  await supabase.from(table).update({ position: current.position, updated_at: new Date().toISOString() }).eq("id", other.id);
  refreshMaster(masterId);
}

export async function createMasterResume(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const parsed = resumeNameSchema.safeParse({ name: formData.get("name") });

  if (!parsed.success) {
    return { error: "Check the name and try again.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("master_resumes")
    .insert({ user_id: user.id, name: parsed.data.name, is_default: false })
    .select("id")
    .single();

  if (error || !data) {
    return { error: "The master resume couldn't be created. Try again." };
  }

  refreshMaster(data.id);
  redirect(`/master/${data.id}`);
}

export async function renameMasterResume(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const resumeId = String(formData.get("resumeId") ?? "");
  const parsed = resumeNameSchema.safeParse({ name: formData.get("name") });

  if (!parsed.success) {
    return { error: "Check the name and try again.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("master_resumes")
    .update({ name: parsed.data.name, updated_at: new Date().toISOString() })
    .eq("id", resumeId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "The name couldn't be saved. Try again." };
  }

  refreshMaster(resumeId);
  return { message: "Saved." };
}

export async function duplicateMasterResume(formData: FormData) {
  await requireUser();
  const resumeId = String(formData.get("resumeId") ?? "");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("duplicate_master_resume", { source_id: resumeId });

  if (error || typeof data !== "string") {
    redirect(await resumePath(resumeId));
  }

  refreshMaster(data);
  redirect(`/master/${data}`);
}

export async function setDefaultMasterResume(formData: FormData) {
  await requireUser();
  const resumeId = String(formData.get("resumeId") ?? "");
  const supabase = await createClient();
  await supabase.rpc("set_default_master_resume", { target_id: resumeId });
  refreshMaster(resumeId);
  redirect("/master");
}

export async function deleteMasterResume(formData: FormData) {
  await requireUser();
  const resumeId = String(formData.get("resumeId") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_master_resume", { target_id: resumeId });

  if (error) {
    redirect(await resumePath(resumeId));
  }

  refreshMaster();
  redirect("/master");
}

export async function clearMasterResume(formData: FormData) {
  await requireUser();
  const resumeId = String(formData.get("resumeId") ?? "");
  const supabase = await createClient();
  await supabase.rpc("clear_master_resume", { target_id: resumeId });
  refreshMaster(resumeId);
  redirect(await resumePath(resumeId));
}

export async function createJob(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const parsed = jobSchema.safeParse({
    company: formData.get("company"),
    title: formData.get("title"),
    startDate: formData.get("startDate") ?? "",
    endDate: formData.get("endDate") ?? "",
    isCurrent: checked(formData.get("isCurrent")),
    kind: formData.get("kind"),
    companyContext: "",
  });

  if (!parsed.success) {
    return { error: "Check the job and try again.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const position = await nextPosition("jobs", masterId, user.id);
  const { data, error } = await supabase
    .from("jobs")
    .insert({
      user_id: user.id,
      master_id: masterId,
      company: parsed.data.company,
      title: parsed.data.title,
      start_date: monthValue(parsed.data.startDate),
      end_date: parsed.data.isCurrent ? null : monthValue(parsed.data.endDate),
      is_current: parsed.data.isCurrent,
      kind: parsed.data.kind,
      position,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { error: "The job couldn't be added. Try again." };
  }

  refreshMaster(masterId);
  redirect(`${await resumePath(masterId, data.id)}`);
}

export async function updateJob(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const jobId = String(formData.get("jobId") ?? "");
  const masterId = String(formData.get("masterId") ?? "");
  const parsed = jobSchema.safeParse({
    company: formData.get("company"),
    title: formData.get("title"),
    startDate: formData.get("startDate") ?? "",
    endDate: formData.get("endDate") ?? "",
    isCurrent: checked(formData.get("isCurrent")),
    kind: formData.get("kind"),
    companyContext: formData.get("companyContext") ?? "",
    isConfidential: String(formData.get("isConfidential") ?? ""),
    hasExternalClient: String(formData.get("hasExternalClient") ?? ""),
  });

  if (!parsed.success) {
    return { error: "Check the job and try again.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("jobs")
    .update({
      company: parsed.data.company,
      title: parsed.data.title,
      start_date: monthValue(parsed.data.startDate),
      end_date: parsed.data.isCurrent ? null : monthValue(parsed.data.endDate),
      is_current: parsed.data.isCurrent,
      kind: parsed.data.kind,
      company_context: parsed.data.companyContext,
      is_confidential: yesNo(parsed.data.isConfidential),
      has_external_client: yesNo(parsed.data.hasExternalClient),
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "The job couldn't be saved. Try again." };
  }

  refreshMaster(masterId);
  return { message: "Saved." };
}

export async function moveJob(formData: FormData) {
  const masterId = String(formData.get("masterId") ?? "");
  const direction = formData.get("direction") === "up" ? "up" : "down";
  await moveRows("jobs", masterId, String(formData.get("jobId") ?? ""), direction);
}

export async function deleteJob(formData: FormData) {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const supabase = await createClient();
  await supabase.from("jobs").delete().eq("id", String(formData.get("jobId") ?? "")).eq("user_id", user.id);
  refreshMaster(masterId);
  redirect(await resumePath(masterId));
}

export async function createBullet(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const jobId = String(formData.get("jobId") ?? "");
  const educationId = String(formData.get("educationId") ?? "");
  const parsed = bulletSchema.safeParse({
    text: formData.get("text"),
    isHonor: checked(formData.get("isHonor")),
  });

  if (!parsed.success) {
    return { error: "Enter the bullet.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const parentColumn = jobId ? "job_id" : "education_id";
  const parentId = jobId || educationId;
  const { data: existing } = await supabase
    .from("bullets")
    .select("position")
    .eq(parentColumn, parentId)
    .eq("user_id", user.id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("bullets").insert({
    user_id: user.id,
    job_id: jobId || null,
    education_id: educationId || null,
    text: parsed.data.text,
    is_honor: educationId ? parsed.data.isHonor : false,
    status: "review",
    source: "hand",
    version: 1,
    position: (existing?.position ?? -1) + 1,
  });

  if (error) {
    return { error: "The bullet couldn't be added. Try again." };
  }

  refreshMaster(masterId);
  return { message: "Added." };
}

export async function updateBullet(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const parsed = bulletSchema.safeParse({
    text: formData.get("text"),
    isHonor: checked(formData.get("isHonor")),
  });

  if (!parsed.success) {
    return { error: "Enter the bullet.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const bulletId = String(formData.get("bulletId") ?? "");
  const current = await supabase
    .from("bullets")
    .select("text, is_honor, version")
    .eq("id", bulletId)
    .eq("user_id", user.id)
    .maybeSingle();
  const changed =
    current.data?.text !== parsed.data.text || current.data?.is_honor !== parsed.data.isHonor;
  const { error } = await supabase
    .from("bullets")
    .update({
      text: parsed.data.text,
      is_honor: parsed.data.isHonor,
      updated_at: new Date().toISOString(),
      ...(changed
        ? {
            version: (current.data?.version ?? 1) + 1,
            decisions: {},
            check_result: null,
            status: "review",
          }
        : {}),
    })
    .eq("id", bulletId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "The bullet couldn't be saved. Try again." };
  }

  refreshMaster(masterId);
  return { message: "Saved." };
}

export async function moveBullet(formData: FormData) {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const bulletId = String(formData.get("bulletId") ?? "");
  const direction = formData.get("direction") === "up" ? "up" : "down";
  const supabase = await createClient();
  const { data: bullet } = await supabase
    .from("bullets")
    .select("job_id, education_id")
    .eq("id", bulletId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!bullet) {
    return;
  }

  const parentColumn = bullet.job_id ? "job_id" : "education_id";
  const parentId = bullet.job_id ?? bullet.education_id;
  const { data } = await supabase
    .from("bullets")
    .select("id, position")
    .eq(parentColumn, parentId)
    .eq("user_id", user.id)
    .order("position");
  const items = data ?? [];
  const index = items.findIndex((item) => item.id === bulletId);
  const neighbor = direction === "up" ? index - 1 : index + 1;

  if (index < 0 || neighbor < 0 || neighbor >= items.length) {
    return;
  }

  const current = items[index];
  const other = items[neighbor];
  await supabase.from("bullets").update({ position: other.position }).eq("id", current.id);
  await supabase.from("bullets").update({ position: current.position }).eq("id", other.id);
  refreshMaster(masterId);
}

export async function deleteBullet(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.from("bullets").delete().eq("id", String(formData.get("bulletId") ?? "")).eq("user_id", user.id);
  refreshMaster(String(formData.get("masterId") ?? ""));
}

export async function createEducation(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const parsed = educationSchema.safeParse({
    school: formData.get("school"),
    degree: formData.get("degree") ?? "",
    field: formData.get("field") ?? "",
    certifications: formData.get("certifications") ?? "",
  });

  if (!parsed.success) {
    return { error: "Check the education and try again.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("education").insert({
    user_id: user.id,
    master_id: masterId,
    school: parsed.data.school,
    degree: parsed.data.degree,
    field: parsed.data.field,
    certifications: parsed.data.certifications,
    position: await nextPosition("education", masterId, user.id),
  });

  if (error) {
    return { error: "The education couldn't be added. Try again." };
  }

  refreshMaster(masterId);
  return { message: "Added." };
}

export async function updateEducation(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const parsed = educationSchema.safeParse({
    school: formData.get("school"),
    degree: formData.get("degree") ?? "",
    field: formData.get("field") ?? "",
    certifications: formData.get("certifications") ?? "",
  });

  if (!parsed.success) {
    return { error: "Check the education and try again.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("education")
    .update({
      school: parsed.data.school,
      degree: parsed.data.degree,
      field: parsed.data.field,
      certifications: parsed.data.certifications,
      updated_at: new Date().toISOString(),
    })
    .eq("id", String(formData.get("educationId") ?? ""))
    .eq("user_id", user.id);

  if (error) {
    return { error: "The education couldn't be saved. Try again." };
  }

  refreshMaster(masterId);
  return { message: "Saved." };
}

export async function moveEducation(formData: FormData) {
  const masterId = String(formData.get("masterId") ?? "");
  const direction = formData.get("direction") === "up" ? "up" : "down";
  await moveRows("education", masterId, String(formData.get("educationId") ?? ""), direction);
}

export async function deleteEducation(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase
    .from("education")
    .delete()
    .eq("id", String(formData.get("educationId") ?? ""))
    .eq("user_id", user.id);
  refreshMaster(String(formData.get("masterId") ?? ""));
}

export async function createSkill(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const masterId = String(formData.get("masterId") ?? "");
  const parsed = skillSchema.safeParse({ name: formData.get("name") });

  if (!parsed.success) {
    return { error: "Enter the skill.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("skills").insert({
    user_id: user.id,
    master_id: masterId,
    name: parsed.data.name,
    state: formData.get("state") === "listed not yet shown" ? "listed not yet shown" : "shown",
    position: await nextPosition("skills", masterId, user.id),
  });

  if (error) {
    return { error: "The skill couldn't be added. Try again." };
  }

  refreshMaster(masterId);
  return { message: "Added." };
}

export async function updateSkill(
  _previous: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const parsed = skillSchema.safeParse({ name: formData.get("name") });

  if (!parsed.success) {
    return { error: "Enter the skill.", fieldErrors: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("skills")
    .update({ name: parsed.data.name, updated_at: new Date().toISOString() })
    .eq("id", String(formData.get("skillId") ?? ""))
    .eq("user_id", user.id);

  if (error) {
    return { error: "The skill couldn't be saved. Try again." };
  }

  refreshMaster(String(formData.get("masterId") ?? ""));
  return { message: "Saved." };
}

export async function setSkillState(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const state = formData.get("state") === "listed not yet shown" ? "listed not yet shown" : "shown";
  await supabase
    .from("skills")
    .update({ state, updated_at: new Date().toISOString() })
    .eq("id", String(formData.get("skillId") ?? ""))
    .eq("user_id", user.id);
  refreshMaster(String(formData.get("masterId") ?? ""));
}

export async function moveSkill(formData: FormData) {
  const masterId = String(formData.get("masterId") ?? "");
  const direction = formData.get("direction") === "up" ? "up" : "down";
  await moveRows("skills", masterId, String(formData.get("skillId") ?? ""), direction);
}

export async function deleteSkill(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.from("skills").delete().eq("id", String(formData.get("skillId") ?? "")).eq("user_id", user.id);
  refreshMaster(String(formData.get("masterId") ?? ""));
}
