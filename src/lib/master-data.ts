import "server-only";

import { redirect } from "next/navigation";
import { getSignedInUser } from "@/lib/auth";
import { isMissingTable } from "@/lib/database-setup";
import { getProfile } from "@/lib/profile";
import type { InferredItem } from "@/components/master/inferred-section";
import type {
  Bullet,
  EducationItem,
  Job,
  JobKind,
  MasterContact,
  ResumeSummary,
  Skill,
  SkillState,
} from "@/lib/master-types";
import { jobKinds } from "@/lib/master-types";
import { readCheck, readDecisions } from "@/lib/bullet-record";
import { getAiSettings } from "@/lib/ai-settings";
import { jobProfilesSetupMessage } from "@/lib/database-setup";
import { loadGaps } from "@/lib/job-data";
import { loadStandout } from "@/lib/standout-data";
import type { StandoutSuggestion } from "@/rules/standout";
import { createClient } from "@/lib/supabase/server";
import type { GapItem } from "@/components/master/gaps-section";

export type ReadyMaster = {
  status: "ready";
  contact: MasterContact;
  resumes: ResumeSummary[];
  resume: ResumeSummary;
  jobs: Job[];
  education: EducationItem[];
  skills: Skill[];
  inferred: InferredItem[];
  inferredFailed: boolean;
  selectedJobId: string | null;
  hasModel: boolean;
  target: { name: string; level: string } | null;
  gaps: GapItem[];
  gapsSetup: string | null;
  standout: StandoutSuggestion[];
  keptPortfolios: { id: string; fileName: string }[];
};

export type MasterLoad =
  | { status: "unavailable"; contact: MasterContact; reason: "setup" | "connection" }
  | { status: "jobs-error"; contact: MasterContact; resumes: ResumeSummary[]; resume: ResumeSummary }
  | ReadyMaster;

function contactFrom(
  profile: {
    fullName: string;
    email: string;
    linkedinUrl: string;
    location: string;
    portfolioUrl: string;
  } | null,
  email: string,
): MasterContact {
  if (!profile) {
    return { name: email, line: "" };
  }

  return {
    name: profile.fullName || email,
    line: [profile.email, profile.linkedinUrl, profile.location, profile.portfolioUrl]
      .filter(Boolean)
      .join(" · "),
  };
}

function isJobKind(value: string): value is JobKind {
  return jobKinds.some((kind) => kind === value);
}

function isSkillState(value: string): value is SkillState {
  return value === "shown" || value === "listed not yet shown";
}

export async function loadMaster(requestedId: string | null, requestedJobId: string | null): Promise<MasterLoad> {
  const user = await getSignedInUser();

  if (!user) {
    redirect(requestedId ? `/signin?next=/master/${requestedId}` : "/signin?next=/master");
  }

  const { profile } = await getProfile(user.id);
  const contact = contactFrom(profile, user.email);
  const supabase = await createClient();
  const listed = await supabase
    .from("master_resumes")
    .select("id, name, is_default")
    .eq("user_id", user.id)
    .order("created_at");

  if (listed.error) {
    return {
      status: "unavailable",
      contact,
      reason: isMissingTable(listed.error) ? "setup" : "connection",
    };
  }

  let rows = listed.data ?? [];

  if (rows.length === 0) {
    const created = await supabase
      .from("master_resumes")
      .insert({ user_id: user.id, name: "My master resume", is_default: true })
      .select("id, name, is_default")
      .single();

    if (created.error || !created.data) {
      const again = await supabase
        .from("master_resumes")
        .select("id, name, is_default")
        .eq("user_id", user.id)
        .order("created_at");

      if (again.error || !again.data?.length) {
        return {
          status: "unavailable",
          contact,
          reason: isMissingTable(created.error) || isMissingTable(again.error) ? "setup" : "connection",
        };
      }

      rows = again.data;
    } else {
      rows = [created.data];
    }
  }

  const resumes: ResumeSummary[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    isDefault: row.is_default,
  }));
  const resume = requestedId
    ? resumes.find((item) => item.id === requestedId)
    : (resumes.find((item) => item.isDefault) ?? resumes[0]);

  if (!resume) {
    redirect("/master");
  }

  const [jobsResult, educationResult, skillsResult, inferredResult, portfolioResult] = await Promise.all([
    supabase
      .from("jobs")
      .select(
        "id, company, title, start_date, end_date, is_current, kind, company_context, is_confidential, has_external_client, position",
      )
      .eq("master_id", resume.id)
      .eq("user_id", user.id)
      .order("position"),
    supabase
      .from("education")
      .select("id, school, degree, field, certifications, position")
      .eq("master_id", resume.id)
      .eq("user_id", user.id)
      .order("position"),
    supabase
      .from("skills")
      .select("id, name, state, position")
      .eq("master_id", resume.id)
      .eq("user_id", user.id)
      .order("position"),
    supabase
      .from("inferred_items")
      .select("id, kind, content, evidence, job_id")
      .eq("master_id", resume.id)
      .eq("user_id", user.id)
      .order("position"),
    supabase
      .from("uploads")
      .select("id, file_name")
      .eq("master_id", resume.id)
      .eq("user_id", user.id)
      .eq("kind", "artifact")
      .order("created_at"),
  ]);

  if (jobsResult.error || educationResult.error || skillsResult.error) {
    return { status: "jobs-error", contact, resumes, resume };
  }

  const jobIds = (jobsResult.data ?? []).map((job) => job.id);
  const educationIds = (educationResult.data ?? []).map((item) => item.id);
  const bulletRows: {
    id: string;
    job_id: string | null;
    education_id: string | null;
    text: string;
    is_honor: boolean;
    position: number;
    status: string;
    version: number;
    check_result: unknown;
    decisions: unknown;
  }[] = [];

  if (jobIds.length > 0) {
    const jobBullets = await supabase
      .from("bullets")
      .select("id, job_id, education_id, text, is_honor, position, status, version, check_result, decisions")
      .in("job_id", jobIds)
      .eq("user_id", user.id)
      .order("position");

    if (jobBullets.error) {
      return { status: "jobs-error", contact, resumes, resume };
    }

    bulletRows.push(...(jobBullets.data ?? []));
  }

  if (educationIds.length > 0) {
    const educationBullets = await supabase
      .from("bullets")
      .select("id, job_id, education_id, text, is_honor, position, status, version, check_result, decisions")
      .in("education_id", educationIds)
      .eq("user_id", user.id)
      .order("position");

    if (educationBullets.error) {
      return { status: "jobs-error", contact, resumes, resume };
    }

    bulletRows.push(...(educationBullets.data ?? []));
  }

  const bulletsFor = (parent: "job_id" | "education_id", id: string): Bullet[] =>
    bulletRows
      .filter((bullet) => bullet[parent] === id)
      .map((bullet) => ({
        id: bullet.id,
        text: bullet.text,
        position: bullet.position,
        isHonor: bullet.is_honor,
        status: bullet.status === "ready" || bullet.status === "kept as is" ? bullet.status : "review",
        version: bullet.version,
        check: readCheck(bullet.check_result),
        decisions: readDecisions(bullet.decisions),
      }));

  const jobs: Job[] = (jobsResult.data ?? []).map((job) => ({
    id: job.id,
    company: job.company,
    title: job.title,
    startDate: job.start_date,
    endDate: job.end_date,
    isCurrent: job.is_current,
    kind: isJobKind(job.kind) ? job.kind : "job",
    companyContext: job.company_context,
    isConfidential: job.is_confidential,
    hasExternalClient: job.has_external_client,
    position: job.position,
    bullets: bulletsFor("job_id", job.id),
  }));
  const education: EducationItem[] = (educationResult.data ?? []).map((item) => ({
    id: item.id,
    school: item.school,
    degree: item.degree,
    field: item.field,
    certifications: item.certifications,
    position: item.position,
    bullets: bulletsFor("education_id", item.id),
  }));
  const skills: Skill[] = (skillsResult.data ?? []).flatMap((skill) =>
    isSkillState(skill.state)
      ? [{ id: skill.id, name: skill.name, state: skill.state, position: skill.position }]
      : [],
  );
  const selectedJobId = jobs.some((job) => job.id === requestedJobId) ? requestedJobId : null;

  const ai = await getAiSettings(user.id);
  const gapLoad = await loadGaps(
    user.id,
    resume.id,
    skills.map((skill) => skill.name),
    [
      ...jobs.flatMap((job) => job.bullets.map((bullet) => bullet.text)),
      ...education.flatMap((item) => item.bullets.map((bullet) => bullet.text)),
    ],
  );

  return {
    status: "ready",
    contact,
    resumes,
    resume,
    jobs,
    education,
    skills,
    selectedJobId,
    inferred: inferredResult.error
      ? []
      : (inferredResult.data ?? []).flatMap((item) =>
          item.kind === "skill" || item.kind === "bullet"
            ? [
                {
                  id: item.id,
                  kind: item.kind,
                  content: item.content,
                  evidence: item.evidence,
                  jobId: item.job_id,
                },
              ]
            : [],
        ),
    inferredFailed: Boolean(inferredResult.error) && !isMissingTable(inferredResult.error),
    hasModel: Boolean(ai.settings?.connectedLabel),
    target: gapLoad.targetName ? { name: gapLoad.targetName, level: gapLoad.targetLevel ?? "" } : null,
    gaps: gapLoad.gaps,
    gapsSetup: gapLoad.setup ? jobProfilesSetupMessage : null,
    keptPortfolios: portfolioResult.error
      ? []
      : (portfolioResult.data ?? []).map((item) => ({ id: item.id, fileName: item.file_name })),
    standout: (await loadStandout(user.id, resume.id, jobs)).suggestions,
  };
}
