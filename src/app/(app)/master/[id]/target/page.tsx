import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { SetTarget } from "@/components/set-target";
import { getSignedInUser } from "@/lib/auth";
import { isMissingColumn, isMissingTable, jobProfilesSetupMessage } from "@/lib/database-setup";
import { getAiSettings } from "@/lib/ai-settings";
import { loadTargetExamples } from "@/lib/job-data";
import { createClient } from "@/lib/supabase/server";
import type { TargetProfile } from "@/rules/job-profile";

export const metadata = {
  title: "Set a target · [App name]",
};

export default function TargetPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted">Loading the target…</p>}>
      <TargetContent params={props.params} />
    </Suspense>
  );
}

async function TargetContent({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSignedInUser();
  const { id } = await params;

  if (!user) {
    redirect(`/signin?next=/master/${id}/target`);
  }

  const supabase = await createClient();
  const [resume, examples, ai, skills, jobs] = await Promise.all([
    supabase.from("master_resumes").select("id, name, is_default, target_name, target_level, target_profile").eq("id", id).eq("user_id", user.id).maybeSingle(),
    loadTargetExamples(user.id, id),
    getAiSettings(user.id),
    supabase.from("skills").select("name").eq("user_id", user.id).eq("master_id", id),
    supabase.from("jobs").select("id").eq("user_id", user.id).eq("master_id", id),
  ]);
  const jobIds = (jobs.data ?? []).map((job) => job.id);
  const bulletRows =
    jobIds.length === 0
      ? { data: [] as { text: string }[] }
      : await supabase.from("bullets").select("text").in("job_id", jobIds).eq("user_id", user.id);

  if (
    examples.setup ||
    (resume.error && (isMissingTable(resume.error) || isMissingColumn(resume.error)))
  ) {
    return <p className="text-sm text-danger">{jobProfilesSetupMessage}</p>;
  }

  if (!resume.data) {
    notFound();
  }

  const profile = readProfile(resume.data.target_profile);

  return (
    <SetTarget
      masterId={resume.data.id}
      masterName={resume.data.name}
      backHref={resume.data.is_default ? "/master" : `/master/${resume.data.id}`}
      examples={examples.examples}
      target={{
        name: resume.data.target_name ?? "",
        level: resume.data.target_level ?? "",
        profile,
      }}
      hasModel={Boolean(ai.settings?.connectedLabel)}
      resumeSkills={(skills.data ?? []).map((skill) => skill.name)}
      bullets={(bulletRows.data ?? []).map((bullet) => bullet.text)}
    />
  );
}

function readProfile(value: unknown): TargetProfile | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Partial<TargetProfile>;

  if (!Array.isArray(record.skills) || !Array.isArray(record.themes)) {
    return null;
  }

  return {
    skills: record.skills,
    themes: record.themes,
    level: record.level ?? "",
    levelNote: record.levelNote ?? "",
    lessToGoOn: Boolean(record.lessToGoOn),
  };
}
