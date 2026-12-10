export const databaseSetupMessage =
  "The database is not set up yet. This is a one-time step in the Supabase SQL editor, not another page in the app. Run supabase/migrations/20261207160000_profiles_and_ai_settings.sql, then supabase/migrations/20261207220000_master_resume.sql, and reload.";

export function isMissingTable(error: { code?: string } | null) {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

export function isMissingColumn(error: { code?: string } | null) {
  return error?.code === "42703" || error?.code === "PGRST204";
}

export const jobProfilesSetupMessage =
  "Job profiles are not set up yet. Run supabase/migrations/20261210160000_job_profiles.sql in the Supabase SQL editor, then reload.";

export const tailoredSetupMessage =
  "Tailored resumes are not set up yet. Run supabase/migrations/20261210190000_tailored_resumes.sql in the Supabase SQL editor, then reload.";

export const plansSetupMessage =
  "Plans are not set up yet. Run supabase/migrations/20261210200000_plans_and_standout.sql in the Supabase SQL editor, then reload.";
