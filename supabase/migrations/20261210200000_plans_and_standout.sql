-- Plans for recurring gaps, and declined or accepted standout suggestions.
-- Run this once in the Supabase SQL editor, after the tailored resumes migration.
-- A person can read and change only their own rows.
-- Accepting a suggestion updates a bullet only after the person says yes.

begin;

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  gap_label text not null,
  messages jsonb not null default '[]'::jsonb,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index plans_one_gap
  on public.plans (user_id, gap_label);

create table public.standout_decisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  master_id uuid not null references public.master_resumes (id) on delete cascade,
  suggestion_id text not null,
  decision text not null,
  created_at timestamptz not null default now(),
  constraint standout_decisions_known check (decision in ('declined', 'accepted'))
);

create unique index standout_decisions_one
  on public.standout_decisions (user_id, suggestion_id);

alter table public.plans enable row level security;
alter table public.standout_decisions enable row level security;

revoke all on public.plans from public, anon, authenticated;
revoke all on public.standout_decisions from public, anon, authenticated;

grant select, insert, update, delete on public.plans to authenticated;
grant select, insert, update, delete on public.standout_decisions to authenticated;

grant all on public.plans to service_role;
grant all on public.standout_decisions to service_role;

grant delete on public.plans to supabase_auth_admin;
grant delete on public.standout_decisions to supabase_auth_admin;

create policy "plans_select_own"
  on public.plans for select to authenticated
  using (user_id = (select auth.uid()));

create policy "plans_insert_own"
  on public.plans for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "plans_update_own"
  on public.plans for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "plans_delete_own"
  on public.plans for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "standout_decisions_select_own"
  on public.standout_decisions for select to authenticated
  using (user_id = (select auth.uid()));

create policy "standout_decisions_insert_own"
  on public.standout_decisions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.master_resumes
      where id = master_id and user_id = (select auth.uid())
    )
  );

create policy "standout_decisions_update_own"
  on public.standout_decisions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "standout_decisions_delete_own"
  on public.standout_decisions for delete to authenticated
  using (user_id = (select auth.uid()));

commit;
