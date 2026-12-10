import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { EvidenceJob } from "@/rules/fit-check";

export async function loadFitResume(userId: string, masterId: string) {
  const supabase = await createClient();
  const [resume, jobs, skills] = await Promise.all([
    supabase.from("master_resumes").select("id, name, is_default").eq("id", masterId).eq("user_id", userId).maybeSingle(),
    supabase
      .from("jobs")
      .select("id, company, title, company_context, position, is_current")
      .eq("master_id", masterId)
      .eq("user_id", userId)
      .order("position"),
    supabase.from("skills").select("name").eq("master_id", masterId).eq("user_id", userId),
  ]);

  if (!resume.data) {
    return null;
  }

  const jobIds = (jobs.data ?? []).map((job) => job.id);
  const bulletRows =
    jobIds.length === 0
      ? []
      : (
          await supabase
            .from("bullets")
            .select("job_id, text, position, is_honor")
            .in("job_id", jobIds)
            .eq("user_id", userId)
            .order("position")
        ).data ?? [];
  const evidence: EvidenceJob[] = (jobs.data ?? []).map((job) => ({
    company: job.company ?? "",
    title: job.title ?? "",
    context: job.company_context ?? "",
    position: job.position ?? 0,
    isCurrent: Boolean(job.is_current),
    bullets: bulletRows
      .filter((bullet) => bullet.job_id === job.id)
      .map((bullet) => ({
        text: bullet.text ?? "",
        position: bullet.position ?? 0,
        isHonor: Boolean(bullet.is_honor),
      })),
  }));

  return {
    id: resume.data.id,
    name: resume.data.name,
    isDefault: resume.data.is_default,
    skills: (skills.data ?? []).map((skill) => skill.name).filter(Boolean),
    jobs: evidence,
  };
}
