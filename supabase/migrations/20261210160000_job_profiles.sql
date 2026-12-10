-- Job profiles, fit checks, and a target on each master resume.
-- Run this once in the Supabase SQL editor, after the uploads migration.
-- A person can read and change only their own rows.
-- A target is never shown on a resume. Recurring gaps are counted from fit checks, not stored.

begin;

alter table public.master_resumes
  add column target_name text,
  add column target_level text,
  add column target_profile jsonb,
  add column target_posting_ids uuid[] not null default '{}';

create table public.job_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  master_id uuid not null references public.master_resumes (id) on delete cascade,
  purpose text not null default 'application',
  source_url text,
  source_text text not null default '',
  read_status text not null,
  company text not null default '',
  title text not null default '',
  req_number text not null default '',
  name text not null default '',
  skills jsonb not null default '[]'::jsonb,
  themes jsonb not null default '[]'::jsonb,
  seniority jsonb not null default '{}'::jsonb,
  likely_problems jsonb not null default '[]'::jsonb,
  company_research jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint job_profiles_purpose_known check (purpose in ('application', 'target')),
  constraint job_profiles_read_status_known check (read_status in ('full', 'partial', 'unreadable', 'wrong_page'))
);

create table public.fit_checks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  master_id uuid not null references public.master_resumes (id) on delete cascade,
  job_profile_id uuid not null references public.job_profiles (id) on delete cascade,
  tier text not null,
  must_haves_missing jsonb not null default '[]'::jsonb,
  must_haves_covered_pct numeric,
  level_note text not null default '',
  field_note text not null default '',
  reason text not null default '',
  created_at timestamptz not null default now(),
  constraint fit_checks_tier_known check (tier in ('great', 'good', 'weaker'))
);

create index job_profiles_master on public.job_profiles (master_id, created_at);
create index fit_checks_master on public.fit_checks (master_id, created_at);

alter table public.job_profiles enable row level security;
alter table public.fit_checks enable row level security;

revoke all on public.job_profiles from public, anon, authenticated;
revoke all on public.fit_checks from public, anon, authenticated;

grant select, insert, update, delete on public.job_profiles to authenticated;
grant select, insert, update, delete on public.fit_checks to authenticated;

grant all on public.job_profiles to service_role;
grant all on public.fit_checks to service_role;

grant delete on public.job_profiles to supabase_auth_admin;
grant delete on public.fit_checks to supabase_auth_admin;

create policy "job_profiles_select_own"
  on public.job_profiles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "job_profiles_insert_own"
  on public.job_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "job_profiles_update_own"
  on public.job_profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "job_profiles_delete_own"
  on public.job_profiles for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "fit_checks_select_own"
  on public.fit_checks for select to authenticated
  using (user_id = (select auth.uid()));

create policy "fit_checks_insert_own"
  on public.fit_checks for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "fit_checks_update_own"
  on public.fit_checks for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "fit_checks_delete_own"
  on public.fit_checks for delete to authenticated
  using (user_id = (select auth.uid()));

commit;
