"use server";

import { revalidatePath } from "next/cache";
import { getSignedInUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readContent } from "@/lib/run-tailor";
import { editWarnings } from "@/rules/resume-edit";
import { skillNames } from "@/rules/tailor";
import type { TailoredContent } from "@/lib/tailor-types";
import { isSoftSkill } from "@/rules/ats-terms";
import { checkWholeResume } from "@/rules/whole-resume";
import type { ProfileSkill, ProfileTheme, LikelyProblem } from "@/rules/job-profile";

export async function saveTailoredEdits(_previous: { error?: string; notes?: { message: string; fix: string }[] } | null, formData: FormData) {
  const user = await getSignedInUser();
  const resumeId = String(formData.get("resumeId") ?? "");

  if (!user) {
    return { error: "You need to be signed in." };
  }

  let draft: { summary?: unknown; bullets?: unknown; skills?: unknown };

  try {
    draft = JSON.parse(String(formData.get("draft") ?? "{}")) as typeof draft;
  } catch {
    return { error: "Those edits could not be read. Try again." };
  }

  const supabase = await createClient();
  const resume = await supabase
    .from("tailored_resumes")
    .select("id, summary, content, master_id, job_profile_id")
    .eq("id", resumeId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!resume.data) {
    return { error: "This tailored resume could not be found." };
  }

  const content = readContent(resume.data.content);
  const bulletText = new Map(
    (Array.isArray(draft.bullets) ? draft.bullets : []).flatMap((bullet) => {
      if (!bullet || typeof bullet !== "object") {
        return [];
      }

      const row = bullet as { id?: unknown; text?: unknown };
      return typeof row.id === "string" && typeof row.text === "string" ? [[row.id, row.text.trim()] as const] : [];
    }),
  );

  if ([...bulletText.values()].some((text) => !text)) {
    return { error: "A bullet cannot be blank." };
  }

  const summary = typeof draft.summary === "string" ? draft.summary.trim() : resume.data.summary;
  const skills = readSkillDraft(draft.skills, content);
  const next: TailoredContent = {
    ...content,
    skills,
    jobs: content.jobs.map((job) => ({
      ...job,
      bullets: job.bullets.map((bullet) => ({ ...bullet, text: bulletText.get(bullet.id) ?? bullet.text })),
    })),
  };
  const [masterBullets, profile] = await Promise.all([
    supabase.from("bullets").select("text").eq("user_id", user.id),
    supabase.from("job_profiles").select("skills, themes, likely_problems").eq("id", resume.data.job_profile_id).eq("user_id", user.id).maybeSingle(),
  ]);
  const sources = [
    ...(masterBullets.data ?? []).map((bullet) => bullet.text),
    ...content.jobs.flatMap((job) => job.bullets.map((bullet) => bullet.sourceText)),
  ];
  const profileSkills = Array.isArray(profile.data?.skills) ? (profile.data.skills as ProfileSkill[]) : [];
  const themes = Array.isArray(profile.data?.themes) ? (profile.data.themes as ProfileTheme[]) : [];
  const problems = Array.isArray(profile.data?.likely_problems) ? (profile.data.likely_problems as LikelyProblem[]) : [];
  const flat = next.jobs.flatMap((job) =>
    job.bullets.map((bullet) => ({
      id: bullet.id,
      jobId: job.id,
      text: bullet.text,
      isHonor: bullet.isHonor,
      isCurrent: job.isCurrent,
      pinned: bullet.pinned,
      score: bullet.score,
      accomplishmentTypes: bullet.accomplishmentTypes,
    })),
  );
  const checked = checkWholeResume({
    bullets: flat,
    summary,
    skillsText: skills.flatMap((group) => group.names).join(", "),
    coveredMustNames: [],
    topMustNames: profileSkills.filter((skill) => skill.requirement === "must").slice(0, 5).map((skill) => skill.capability),
    skillNames: profileSkills.flatMap(skillNames),
    softSkillNames: profileSkills.filter((skill) => isSoftSkill(skill)).map((skill) => skill.capability),
    focusWords: [themes[0]?.work, problems[0]?.problem].filter(Boolean).join(" "),
    mostRecentJobId: next.jobs.find((job) => job.section === "experience")?.id ?? null,
    jobs: next.jobs,
    today: new Date(),
  });
  const swapped = new Map(checked.bullets.filter((bullet) => checked.synonymIds.includes(bullet.id)).map((bullet) => [bullet.id, bullet.text]));
  next.jobs = next.jobs.map((job) => ({
    ...job,
    bullets: job.bullets.map((bullet) => {
      const text = swapped.get(bullet.id);

      if (!text || text.trim() === bullet.sourceText.trim()) {
        return { ...bullet, text: text ?? bullet.text };
      }

      return { ...bullet, text, change: "synonym" as const };
    }),
  }));
  const notes = editWarnings({
    summary,
    bullets: next.jobs.flatMap((job) => job.bullets.map((bullet) => ({ source: bullet.sourceText, text: bullet.text }))),
    sources,
    issues: checked.issues,
  });
  const saved = await supabase
    .from("tailored_resumes")
    .update({ summary, content: next, remaining: notes, updated_at: new Date().toISOString() })
    .eq("id", resumeId)
    .eq("user_id", user.id);

  if (saved.error) {
    return { error: "The tailored resume could not be saved. Try again." };
  }

  revalidatePath(`/resumes/${resumeId}`);
  revalidatePath("/resumes");
  return { notes };
}

function readSkillDraft(value: unknown, content: TailoredContent) {
  if (!Array.isArray(value)) {
    return content.skills;
  }

  return content.skills.map((group, index) => {
    const draft = value[index] as { names?: unknown } | undefined;
    const names = Array.isArray(draft?.names) ? draft.names.map(String).map((name) => name.trim()).filter(Boolean) : group.names;
    return { ...group, names };
  });
}
