import "server-only";

import { isMissingTable } from "@/lib/database-setup";
import { createClient } from "@/lib/supabase/server";
import { fillApplicationTitle } from "@/lib/job-data";
import { readContent, readStrengths, repairContent } from "@/lib/run-tailor";
import type { RemainingItem, RunScores, RunState, TailoredContent, TailoredStrength } from "@/lib/tailor-types";
import { isApplicationStatus, type ApplicationStatus } from "@/rules/tracking";

export type TailorRunRow = {
  stage: string;
  state: string;
  detail: string;
  round: number;
  scores: RunScores;
  model: string;
  provider: string;
};

export type TailoredRecord = {
  id: string;
  name: string;
  status: ApplicationStatus;
  reqNumber: string;
  createdAt: string;
  masterId: string;
  masterName: string;
  profileId: string;
  title: string;
  company: string;
  summary: string;
  strengths: TailoredStrength[];
  content: TailoredContent;
  score: number | null;
  atsPct: number | null;
  remaining: RemainingItem[];
  provider: string;
  model: string;
  runState: RunState;
  updatedAt: string;
  runs: TailorRunRow[];
  error: string | null;
};

export async function loadTailored(userId: string, resumeId: string) {
  const supabase = await createClient();
  const resume = await supabase.from("tailored_resumes").select("*").eq("id", resumeId).eq("user_id", userId).maybeSingle();

  if (resume.error) {
    return { record: null, setup: isMissingTable(resume.error) };
  }

  if (!resume.data) {
    return { record: null, setup: false };
  }

  const [runs, master, profile] = await Promise.all([
    supabase.from("tailoring_runs").select("stage, state, detail, round, area_scores, model, provider").eq("tailored_resume_id", resumeId).eq("user_id", userId),
    supabase.from("master_resumes").select("name").eq("id", resume.data.master_id).eq("user_id", userId).maybeSingle(),
    supabase.from("job_profiles").select("id, master_id, purpose, title, company, req_number").eq("id", resume.data.job_profile_id).eq("user_id", userId).maybeSingle(),
  ]);
  const errorRun = (runs.data ?? []).find((run) => run.stage === "error" && run.state === "error");
  const title = profile.data
    ? await fillApplicationTitle(supabase, userId, {
        id: profile.data.id,
        masterId: profile.data.master_id,
        purpose: profile.data.purpose ?? "application",
        title: profile.data.title ?? "",
      })
    : "";

  return {
    setup: false,
    record: {
      id: resume.data.id,
      name: resume.data.name ?? "",
      status: isApplicationStatus(resume.data.status) ? resume.data.status : "Not applied yet",
      reqNumber: profile.data?.req_number ?? "",
      createdAt: resume.data.created_at ?? "",
      masterId: resume.data.master_id,
      masterName: master.data?.name ?? "Master resume",
      profileId: resume.data.job_profile_id,
      title,
      company: profile.data?.company ?? "",
      summary: resume.data.summary ?? "",
      strengths: readStrengths(resume.data.strengths),
      content: await repairedContent(supabase, userId, resume.data.id, readContent(resume.data.content)),
      score: typeof resume.data.score === "number" ? resume.data.score : null,
      atsPct: typeof resume.data.ats_pct === "number" ? resume.data.ats_pct : null,
      remaining: Array.isArray(resume.data.remaining) ? (resume.data.remaining as RemainingItem[]) : [],
      provider: resume.data.provider ?? "",
      model: resume.data.model ?? "",
      runState: isRunState(resume.data.run_state) ? resume.data.run_state : "idle",
      updatedAt: resume.data.updated_at ?? "",
      runs: (runs.data ?? []).map((run) => ({
        stage: run.stage,
        state: run.state,
        detail: run.detail ?? "",
        round: run.round ?? 0,
        scores: run.area_scores && typeof run.area_scores === "object" ? (run.area_scores as RunScores) : {},
        model: run.model ?? "",
        provider: run.provider ?? "",
      })),
      error: errorRun?.detail ?? null,
    } satisfies TailoredRecord,
  };
}

async function repairedContent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  resumeId: string,
  content: TailoredContent,
) {
  const repaired = repairContent(content);
  const filled = await fillJobContext(supabase, userId, resumeId, repaired.content);

  if (repaired.changed || filled.changed) {
    await supabase.from("tailored_resumes").update({ content: filled.content }).eq("id", resumeId).eq("user_id", userId);
  }

  return filled.content;
}

async function fillJobContext(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  resumeId: string,
  content: TailoredContent,
) {
  const missing = content.jobs.filter((job) => typeof job.context !== "string");

  if (missing.length === 0) {
    return { content, changed: false };
  }

  const resume = await supabase.from("tailored_resumes").select("master_id").eq("id", resumeId).eq("user_id", userId).maybeSingle();
  const masterId = resume.data?.master_id;
  const jobs = masterId
    ? await supabase.from("jobs").select("id, company_context").eq("master_id", masterId).eq("user_id", userId)
    : { data: [] };
  const contextById = new Map((jobs.data ?? []).map((job) => [job.id, job.company_context ?? ""]));

  return {
    changed: true,
    content: {
      ...content,
      jobs: content.jobs.map((job) => ({
        ...job,
        context: typeof job.context === "string" ? job.context : (contextById.get(job.id) ?? ""),
      })),
    },
  };
}

function isRunState(value: unknown): value is RunState {
  return value === "idle" || value === "running" || value === "done" || value === "error" || value === "stopped";
}
