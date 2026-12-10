import "server-only";

import { isMissingTable } from "@/lib/database-setup";
import type { Job } from "@/lib/master-types";
import { createClient } from "@/lib/supabase/server";
import type { ProfileTheme } from "@/rules/job-profile";
import { standoutSuggestions, type StandoutSuggestion } from "@/rules/standout";

export async function loadStandout(userId: string, masterId: string, jobs: Job[]) {
  const supabase = await createClient();
  const resumes = await supabase
    .from("tailored_resumes")
    .select("id, content, job_profile_id")
    .eq("user_id", userId)
    .eq("master_id", masterId);

  if (resumes.error) {
    return { suggestions: [] as StandoutSuggestion[], missing: isMissingTable(resumes.error) };
  }

  const rows = resumes.data ?? [];
  const profileIds = [...new Set(rows.map((row) => row.job_profile_id).filter(Boolean))];
  const [profiles, decisions] = await Promise.all([
    profileIds.length
      ? supabase.from("job_profiles").select("id, themes").eq("user_id", userId).in("id", profileIds)
      : Promise.resolve({ data: [] as { id: string; themes: unknown }[] }),
    supabase.from("standout_decisions").select("suggestion_id").eq("user_id", userId).eq("master_id", masterId).eq("decision", "declined"),
  ]);
  const labels = new Map<string, string>();

  for (const job of jobs) {
    job.bullets.forEach((bullet, index) => {
      labels.set(bullet.id, `${job.company || "This role"}, bullet ${index + 1}`);
    });
  }

  const texts = new Map(jobs.flatMap((job) => job.bullets.map((bullet) => [bullet.id, bullet.text])));
  const picks = rows.flatMap((row) => {
    const jobsInResume = readJobs(row.content);
    return jobsInResume.flatMap((job) =>
      job.bullets.flatMap((bullet) => {
        const masterText = texts.get(bullet.id);

        if (!masterText) {
          return [];
        }

        return [
          {
            bulletId: bullet.id,
            resumeId: row.id,
            masterText,
            adapted: bullet.text.trim() !== bullet.sourceText.trim(),
            label: labels.get(bullet.id) ?? "This bullet",
          },
        ];
      }),
    );
  });
  const themesByResume = new Map<string, string[]>();

  for (const profile of profiles.data ?? []) {
    const names = (Array.isArray(profile.themes) ? (profile.themes as ProfileTheme[]) : [])
      .map((theme) => theme.work)
      .filter(Boolean);
    themesByResume.set(profile.id, names);
  }

  const themeResumes = new Map<string, string[]>();

  for (const row of rows) {
    for (const theme of themesByResume.get(row.job_profile_id) ?? []) {
      const list = themeResumes.get(theme) ?? [];
      list.push(row.id);
      themeResumes.set(theme, list);
    }
  }

  return {
    missing: false,
    suggestions: standoutSuggestions({
      picks,
      themes: [...themeResumes.entries()].map(([theme, resumeIds]) => ({ theme, resumeIds })),
      resumeCount: rows.length,
      declined: decisions.error ? [] : (decisions.data ?? []).map((row) => row.suggestion_id),
    }),
  };
}

function readJobs(content: unknown) {
  if (!content || typeof content !== "object" || !Array.isArray((content as { jobs?: unknown }).jobs)) {
    return [] as { bullets: { id: string; text: string; sourceText: string }[] }[];
  }

  return (content as { jobs: unknown[] }).jobs.flatMap((job) => {
    if (!job || typeof job !== "object" || !Array.isArray((job as { bullets?: unknown }).bullets)) {
      return [];
    }

    return [
      {
        bullets: (job as { bullets: unknown[] }).bullets.flatMap((bullet) => {
          if (!bullet || typeof bullet !== "object") {
            return [];
          }

          const row = bullet as { id?: unknown; text?: unknown; sourceText?: unknown };
          return typeof row.id === "string"
            ? [{ id: row.id, text: typeof row.text === "string" ? row.text : "", sourceText: typeof row.sourceText === "string" ? row.sourceText : "" }]
            : [];
        }),
      },
    ];
  });
}
