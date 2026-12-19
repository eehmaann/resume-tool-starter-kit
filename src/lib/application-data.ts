import "server-only";

import { isMissingTable } from "@/lib/database-setup";
import { fillApplicationTitle } from "@/lib/job-data";
import { createClient } from "@/lib/supabase/server";
import type { ApplicationStatus } from "@/rules/tracking";
import { isApplicationStatus } from "@/rules/tracking";

export type ApplicationRow = {
  id: string;
  name: string;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
  company: string;
  title: string;
  reqNumber: string;
  masterId: string;
};

export type HomeGap = {
  label: string;
  count: number;
  total: number;
  company: string;
  ideas: number;
};

export async function loadApplications(userId: string) {
  const supabase = await createClient();
  const resumes = await supabase
    .from("tailored_resumes")
    .select("id, name, status, created_at, updated_at, master_id, job_profile_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (resumes.error) {
    return { rows: [] as ApplicationRow[], missing: isMissingTable(resumes.error) };
  }

  const profileIds = [...new Set((resumes.data ?? []).map((row) => row.job_profile_id).filter(Boolean))];
  const profiles = profileIds.length
    ? await supabase.from("job_profiles").select("id, master_id, purpose, company, title, req_number").eq("user_id", userId).in("id", profileIds)
    : { data: [] };
  const filled = await Promise.all(
    (profiles.data ?? []).map(async (profile) => ({
      ...profile,
      title: await fillApplicationTitle(supabase, userId, {
        id: profile.id,
        masterId: profile.master_id,
        purpose: profile.purpose ?? "application",
        title: profile.title ?? "",
      }),
    })),
  );
  const byProfile = new Map(filled.map((profile) => [profile.id, profile]));

  return {
    missing: false,
    rows: (resumes.data ?? []).map((row) => {
      const profile = byProfile.get(row.job_profile_id);
      return {
        id: row.id,
        name: row.name ?? "",
        status: isApplicationStatus(row.status) ? row.status : "Not applied yet",
        createdAt: row.created_at ?? "",
        updatedAt: row.updated_at ?? row.created_at ?? "",
        company: profile?.company ?? "",
        title: profile?.title ?? "",
        reqNumber: profile?.req_number ?? "",
        masterId: row.master_id,
      } satisfies ApplicationRow;
    }),
  };
}

export async function loadHomeGaps(userId: string) {
  const supabase = await createClient();
  const checks = await supabase
    .from("fit_checks")
    .select("must_haves_missing, created_at, job_profile_id")
    .eq("user_id", userId);

  if (checks.error) {
    return { checks: [] as { missing: string[]; company: string; at: string }[], missing: isMissingTable(checks.error) };
  }

  const profileIds = [...new Set((checks.data ?? []).map((row) => row.job_profile_id).filter(Boolean))];
  const profiles = profileIds.length
    ? await supabase.from("job_profiles").select("id, company").eq("user_id", userId).in("id", profileIds)
    : { data: [] };
  const company = new Map((profiles.data ?? []).map((profile) => [profile.id, profile.company ?? ""]));

  return {
    missing: false,
    checks: (checks.data ?? []).map((row) => ({
      missing: Array.isArray(row.must_haves_missing) ? row.must_haves_missing.map(String) : [],
      company: company.get(row.job_profile_id) ?? "",
      at: row.created_at ?? "",
    })),
  };
}

export async function loadPlanCounts(userId: string) {
  const supabase = await createClient();
  const plans = await supabase.from("plans").select("gap_label, items").eq("user_id", userId);

  if (plans.error) {
    return { counts: new Map<string, number>(), missing: isMissingTable(plans.error) };
  }

  const counts = new Map<string, number>();

  for (const plan of plans.data ?? []) {
    const items = Array.isArray(plan.items) ? plan.items.length : 0;
    counts.set(String(plan.gap_label).toLowerCase(), items);
  }

  return { counts, missing: false };
}
