-- Tailored resumes and the tailoring progress log.
-- Run this once in the Supabase SQL editor, after the job profiles migration.
-- A person can read and change only their own rows.
-- The master resume is never written by tailoring.

begin;

create type public.application_status as enum (
  'Not applied yet',
  'Applied',
  'Interviewing',
  'Offer',
  'Rejected',
  'Withdrawn',
  'No response'
);

create table public.tailored_resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  master_id uuid not null references public.master_resumes (id) on delete cascade,
  job_profile_id uuid not null references public.job_profiles (id) on delete cascade,
  name text not null default '',
  status public.application_status not null default 'Not applied yet',
  summary text not null default '',
  strengths jsonb not null default '[]'::jsonb,
  content jsonb not null default '{}'::jsonb,
  score numeric,
  ats_pct numeric,
  remaining jsonb not null default '[]'::jsonb,
  provider text not null default '',
  model text not null default '',
  run_state text not null default 'idle',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tailored_resumes_run_state_known check (run_state in ('idle', 'running', 'done', 'error', 'stopped'))
);

create unique index tailored_resumes_one_profile
  on public.tailored_resumes (job_profile_id);

create table public.tailoring_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tailored_resume_id uuid not null references public.tailored_resumes (id) on delete cascade,
  stage text not null,
  round integer not null default 0,
  area_scores jsonb not null default '{}'::jsonb,
  state text not null,
  detail text not null default '',
  provider text not null default '',
  model text not null default '',
  created_at timestamptz not null default now(),
  constraint tailoring_runs_state_known check (state in ('running', 'done', 'error', 'stopped'))
);

create unique index tailoring_runs_one_stage
  on public.tailoring_runs (tailored_resume_id, stage);

alter table public.tailored_resumes enable row level security;
alter table public.tailoring_runs enable row level security;

revoke all on public.tailored_resumes from public, anon, authenticated;
revoke all on public.tailoring_runs from public, anon, authenticated;

grant select, insert, update, delete on public.tailored_resumes to authenticated;
grant select, insert, update, delete on public.tailoring_runs to authenticated;

grant all on public.tailored_resumes to service_role;
grant all on public.tailoring_runs to service_role;

grant delete on public.tailored_resumes to supabase_auth_admin;
grant delete on public.tailoring_runs to supabase_auth_admin;

create policy "tailored_resumes_select_own"
  on public.tailored_resumes for select to authenticated
  using (user_id = (select auth.uid()));

create policy "tailored_resumes_insert_own"
  on public.tailored_resumes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.master_resumes
      where id = master_id and user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.job_profiles
      where id = job_profile_id and user_id = (select auth.uid())
    )
  );

create policy "tailored_resumes_update_own"
  on public.tailored_resumes for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "tailored_resumes_delete_own"
  on public.tailored_resumes for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "tailoring_runs_select_own"
  on public.tailoring_runs for select to authenticated
  using (user_id = (select auth.uid()));

create policy "tailoring_runs_insert_own"
  on public.tailoring_runs for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.tailored_resumes
      where id = tailored_resume_id and user_id = (select auth.uid())
    )
  );

create policy "tailoring_runs_update_own"
  on public.tailoring_runs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "tailoring_runs_delete_own"
  on public.tailoring_runs for delete to authenticated
  using (user_id = (select auth.uid()));

commit;
