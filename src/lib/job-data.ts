import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingColumn, isMissingTable } from "@/lib/database-setup";
import { createClient } from "@/lib/supabase/server";
import { resolveJobTitle } from "@/rules/job-title";
import type { GapItem } from "@/components/master/gaps-section";
import {
  likelyGaps,
  recurringGaps,
  type CompanyCandidate,
  type CompanyFact,
  type LikelyProblem,
  type ProfileLevel,
  type ProfileSkill,
  type ProfileTheme,
  type TargetProfile,
} from "@/rules/job-profile";
import type { ReadStatus } from "@/rules/read-posting";

export type StoredResearch = {
  status: "facts" | "choose" | "skipped" | "error";
  facts: CompanyFact[];
  companies: CompanyCandidate[];
  note: string | null;
};

export type StoredJobProfile = {
  id: string;
  masterId: string;
  purpose: "application" | "target";
  sourceUrl: string | null;
  sourceText: string;
  readStatus: ReadStatus;
  company: string;
  title: string;
  reqNumber: string;
  name: string;
  skills: ProfileSkill[];
  themes: ProfileTheme[];
  seniority: ProfileLevel | null;
  likelyProblems: LikelyProblem[];
  research: StoredResearch;
};

export type MasterChoice = {
  id: string;
  name: string;
  isDefault: boolean;
  skills: string[];
};

const emptyResearch: StoredResearch = { status: "skipped", facts: [], companies: [], note: null };

export async function loadMasterChoices(userId: string) {
  const supabase = await createClient();
  const [resumes, skills, targets] = await Promise.all([
    supabase.from("master_resumes").select("id, name, is_default").eq("user_id", userId).order("created_at"),
    supabase.from("skills").select("master_id, name").eq("user_id", userId),
    supabase.from("master_resumes").select("id, target_profile").eq("user_id", userId),
  ]);

  if (resumes.error) {
    return { choices: [] as MasterChoice[], setup: isMissingTable(resumes.error) };
  }

  const targetSkills = new Map<string, string[]>();

  if (!targets.error) {
    for (const row of targets.data ?? []) {
      const profile = readTarget(row.target_profile);
      targetSkills.set(
        row.id,
        profile?.skills.map((skill) => skill.name) ?? [],
      );
    }
  }

  const listed = new Map<string, string[]>();

  for (const skill of skills.data ?? []) {
    const names = listed.get(skill.master_id) ?? [];
    names.push(skill.name);
    listed.set(skill.master_id, names);
  }

  return {
    setup: false,
    choices: (resumes.data ?? []).map((resume) => ({
      id: resume.id,
      name: resume.name,
      isDefault: resume.is_default,
      skills: [...(targetSkills.get(resume.id) ?? []), ...(listed.get(resume.id) ?? [])],
    })),
  };
}

export async function loadJobProfile(userId: string, profileId: string) {
  const supabase = await createClient();
  const row = await supabase.from("job_profiles").select("*").eq("id", profileId).eq("user_id", userId).maybeSingle();

  if (row.error) {
    return { profile: null, setup: isMissingTable(row.error) || isMissingColumn(row.error) };
  }

  const profile = row.data ? toProfile(row.data) : null;

  if (profile) {
    profile.title = await fillApplicationTitle(supabase, userId, profile);
  }

  return { profile, setup: false };
}

export async function fillApplicationTitle(
  supabase: SupabaseClient,
  userId: string,
  profile: { id: string; masterId: string; purpose: string; title: string },
) {
  const current = profile.title.trim();

  if (profile.purpose !== "application" || current) {
    return current;
  }

  const master = await supabase.from("master_resumes").select("target_name").eq("id", profile.masterId).eq("user_id", userId).maybeSingle();
  const title = resolveJobTitle("", typeof master.data?.target_name === "string" ? master.data.target_name : "");

  if (!title) {
    return "";
  }

  await supabase
    .from("job_profiles")
    .update({ title, updated_at: new Date().toISOString() })
    .eq("id", profile.id)
    .eq("user_id", userId);

  return title;
}

export async function loadTargetExamples(userId: string, masterId: string) {
  const supabase = await createClient();
  const rows = await supabase
    .from("job_profiles")
    .select("*")
    .eq("user_id", userId)
    .eq("master_id", masterId)
    .eq("purpose", "target")
    .order("created_at");

  if (rows.error) {
    return { examples: [] as StoredJobProfile[], setup: isMissingTable(rows.error) || isMissingColumn(rows.error) };
  }

  return { examples: (rows.data ?? []).map(toProfile), setup: false };
}

export async function loadGaps(userId: string, masterId: string, resumeSkills: string[], bullets: string[]) {
  const supabase = await createClient();
  const [target, checks] = await Promise.all([
    supabase.from("master_resumes").select("target_name, target_level, target_profile").eq("id", masterId).eq("user_id", userId).maybeSingle(),
    supabase.from("fit_checks").select("must_haves_missing").eq("master_id", masterId).eq("user_id", userId),
  ]);

  const setup =
    Boolean(target.error && (isMissingTable(target.error) || isMissingColumn(target.error))) ||
    Boolean(checks.error && isMissingTable(checks.error));
  const profile = target.error ? null : readTarget(target.data?.target_profile);
  const gaps: GapItem[] = [];

  for (const label of profile ? likelyGaps(profile, resumeSkills, bullets) : []) {
    gaps.push({
      label,
      kind: "likely",
      detail: "A must-have in at least 2 of the example postings, with no matching bullet or skill yet.",
    });
  }

  if (!checks.error) {
    const lists = (checks.data ?? []).map((row) => (Array.isArray(row.must_haves_missing) ? row.must_haves_missing.map(String) : []));

    for (const item of recurringGaps(lists)) {
      gaps.push({
        label: item.label,
        kind: "recurring",
        detail: `Missing in ${item.count} fit checks for this master resume.`,
      });
    }
  }

  return {
    setup,
    targetName: target.data?.target_name ?? null,
    targetLevel: target.data?.target_level ?? null,
    gaps,
  };
}

function readTarget(value: unknown): TargetProfile | null {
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

function toProfile(row: Record<string, unknown>): StoredJobProfile {
  const research = row.company_research as StoredResearch | null;

  return {
    id: String(row.id),
    masterId: String(row.master_id),
    purpose: row.purpose === "target" ? "target" : "application",
    sourceUrl: typeof row.source_url === "string" ? row.source_url : null,
    sourceText: typeof row.source_text === "string" ? row.source_text : "",
    readStatus: isReadStatus(row.read_status) ? row.read_status : "full",
    company: String(row.company ?? ""),
    title: String(row.title ?? ""),
    reqNumber: String(row.req_number ?? ""),
    name: String(row.name ?? ""),
    skills: Array.isArray(row.skills) ? (row.skills as ProfileSkill[]) : [],
    themes: Array.isArray(row.themes) ? (row.themes as ProfileTheme[]) : [],
    seniority: row.seniority && typeof row.seniority === "object" ? (row.seniority as ProfileLevel) : null,
    likelyProblems: Array.isArray(row.likely_problems) ? (row.likely_problems as LikelyProblem[]) : [],
    research: research?.status ? research : emptyResearch,
  };
}

function isReadStatus(value: unknown): value is ReadStatus {
  return value === "full" || value === "partial" || value === "unreadable" || value === "wrong_page";
}
