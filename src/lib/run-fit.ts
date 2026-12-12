import "server-only";

import { judgeFieldFit } from "@/agent/fieldFit";
import { judgeShownForUser } from "@/agent/shown";
import { createClient } from "@/lib/supabase/server";
import { loadFitResume } from "@/lib/fit-data";
import type { StoredJobProfile } from "@/lib/job-data";
import { covered } from "@/rules/job-profile";
import {
  coverFromEvidence,
  coveredPercent,
  levelFromTitle,
  levelGap,
  lowerTier,
  mustHaveRows,
  recentTitle,
  resumeBullets,
  topThemes,
  type FitTier,
  type MustHaveRow,
} from "@/rules/fit-check";

export type FitResult = {
  masterId: string;
  masterHref: string;
  tier: FitTier;
  covered: number;
  total: number;
  coveredPct: number;
  rows: MustHaveRow[];
  missing: MustHaveRow[];
  recurring: { label: string; count: number; total: number }[];
  level: { steps: number; evidence: string[] } | null;
  field: { themes: string[]; explanation: string } | null;
  fieldSkipped: boolean;
  reason: string;
};

export async function runFit(userId: string, profile: StoredJobProfile): Promise<FitResult | null> {
  const resume = await loadFitResume(userId, profile.masterId);

  if (!resume) {
    return null;
  }

  const literalRows = mustHaveRows(profile.skills, profile.themes, { skills: resume.skills, jobs: resume.jobs });
  const bulletList = resumeBullets(resume.jobs);
  const rows = await withShown(userId, profile, literalRows, bulletList, resume.skills, resume.jobs);
  const missing = rows.filter((row) => !row.covered);
  const coveredCount = rows.length - missing.length;
  const coveredPct = coveredPercent(coveredCount, rows.length);
  const tier = lowerTier(missing.length, coveredPct);
  const person = levelFromTitle(recentTitle(resume.jobs));
  const gap = levelGap(person, profile.seniority?.level ?? null);
  const level = gap
    ? { steps: gap.steps, evidence: (profile.seniority?.evidence ?? []).map((item) => item.trim()).filter(Boolean).slice(0, 3) }
    : null;
  const bulletTexts = resumeBullets(resume.jobs).map((bullet) => bullet.text);
  const themes = topThemes(profile.themes);
  const uncoveredThemes = themes.filter((theme) => !covered(theme.work, resume.skills, bulletTexts));
  const missingNames = missing.map((row) => row.name);
  const previous = await previousFit(userId, profile.id);
  const sameMissing = previous !== null && sameList(previous.missing, missingNames);
  let field: FitResult["field"] = null;
  let fieldSkipped = false;
  let fieldNote = "";

  if (sameMissing && previous?.fieldNote === "same") {
    fieldNote = "same";
  } else if (sameMissing && previous?.fieldNote) {
    field = { themes: [], explanation: previous.fieldNote };
    fieldNote = previous.fieldNote;
  } else if (coveredPct >= 60 && rows.length > 0 && uncoveredThemes.length > 0) {
    try {
      const judged = await judgeFieldFit(
        userId,
        uncoveredThemes.map((theme) => ({ work: theme.work, postingWords: theme.postingWords })),
        bulletTexts,
      );

      if (judged.differentField) {
        field = { themes: judged.themes, explanation: judged.explanation };
        fieldNote = judged.explanation || judged.themes.join(", ");
      } else {
        fieldNote = "same";
      }
    } catch {
      fieldSkipped = true;
      fieldNote = previous?.fieldNote ?? "";
    }
  }

  const reason = await saveFit(userId, profile, {
    tier,
    coveredPct,
    missing: missingNames,
    levelNote: level ? `${level.steps} levels above recent work. ${level.evidence.join(" ")}`.trim() : "",
    fieldNote,
    previousId: previous?.id ?? null,
  });
  const recurring = await recurringLines(userId, profile.masterId, missing.map((row) => row.name));

  return {
    masterId: resume.id,
    masterHref: resume.isDefault ? "/master" : `/master/${resume.id}`,
    tier,
    covered: coveredCount,
    total: rows.length,
    coveredPct,
    rows,
    missing,
    recurring,
    level,
    field,
    fieldSkipped,
    reason,
  };
}

async function withShown(
  userId: string,
  profile: StoredJobProfile,
  rows: MustHaveRow[],
  bullets: ReturnType<typeof resumeBullets>,
  skills: string[],
  jobs: { company: string; title: string; context: string }[],
) {
  const uncovered = rows.filter((row) => !row.covered);

  if (uncovered.length === 0) {
    return rows;
  }

  const previous = await previousFit(userId, profile.id);
  const literalNames = uncovered.map((row) => row.name);

  if (previous && !sameList(previous.missing, literalNames)) {
    return rows.map((row) =>
      row.covered || previous.missing.some((name) => name.toLowerCase() === row.name.toLowerCase())
        ? row
        : { ...row, covered: true, where: row.where === "Not in your master resume" ? "Shown in your work" : row.where },
    );
  }

  try {
    const resumeText = [
      ...jobs.map((job) => [job.title, job.company, job.context].filter(Boolean).join(". ")),
      ...skills,
      ...bullets.map((bullet) => bullet.text),
    ].join("\n");
    const shown = await judgeShownForUser(
      userId,
      resumeText,
      uncovered.map((row) => `${row.kind}: ${row.name}`).join("\n"),
    );
    return coverFromEvidence(rows, shown, bullets, skills, jobs);
  } catch {
    return rows;
  }
}

async function previousFit(userId: string, profileId: string) {
  const supabase = await createClient();
  const existing = await supabase
    .from("fit_checks")
    .select("id, reason, field_note, must_haves_missing")
    .eq("user_id", userId)
    .eq("job_profile_id", profileId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!existing.data) {
    return null;
  }

  return {
    id: existing.data.id as string,
    reason: String(existing.data.reason ?? ""),
    fieldNote: String(existing.data.field_note ?? ""),
    missing: Array.isArray(existing.data.must_haves_missing) ? existing.data.must_haves_missing.map(String) : [],
  };
}

async function saveFit(
  userId: string,
  profile: StoredJobProfile,
  input: { tier: FitTier; coveredPct: number; missing: string[]; levelNote: string; fieldNote: string; previousId: string | null },
) {
  const supabase = await createClient();
  const payload = {
    user_id: userId,
    master_id: profile.masterId,
    job_profile_id: profile.id,
    tier: input.tier,
    must_haves_missing: input.missing,
    must_haves_covered_pct: Math.round(input.coveredPct * 10) / 10,
    level_note: input.levelNote,
    field_note: input.fieldNote,
  };

  if (input.previousId) {
    const updated = await supabase.from("fit_checks").update(payload).eq("id", input.previousId).eq("user_id", userId).select("reason").maybeSingle();
    await supabase.from("fit_checks").delete().eq("user_id", userId).eq("job_profile_id", profile.id).neq("id", input.previousId);
    return String(updated.data?.reason ?? "");
  }

  await supabase.from("fit_checks").insert({ ...payload, reason: "" });
  return "";
}

function sameList(left: string[], right: string[]) {
  if (left.length !== right.length) {
    return false;
  }

  return left.every((item, index) => item.toLowerCase() === right[index]?.toLowerCase());
}

async function recurringLines(userId: string, masterId: string, missing: string[]) {
  const supabase = await createClient();
  const checks = await supabase.from("fit_checks").select("must_haves_missing").eq("user_id", userId).eq("master_id", masterId);

  if (checks.error) {
    return [];
  }

  const lists = (checks.data ?? []).map((row) => (Array.isArray(row.must_haves_missing) ? row.must_haves_missing.map(String) : []));

  return missing.flatMap((label) => {
    const count = lists.filter((list) => list.some((item) => item.toLowerCase() === label.toLowerCase())).length;

    return count >= 2 ? [{ label, count, total: lists.length }] : [];
  });
}
