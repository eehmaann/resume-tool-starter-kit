-- Uploads, inferred items, and skill evidence.
-- Run this once in the Supabase SQL editor, after the conversations migration.
-- A person can read and change only their own rows.
-- Parsed text stays on the upload until the person saves it to the master resume.

begin;

create table public.uploads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  master_id uuid not null references public.master_resumes (id) on delete cascade,
  file_path text,
  file_name text not null,
  kind text not null,
  parse_status text not null,
  parsed jsonb not null default '{}'::jsonb,
  check_after boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uploads_kind_known check (kind in ('resume', 'artifact')),
  constraint uploads_status_known check (parse_status in ('parsed', 'failed', 'saved', 'discarded'))
);

create table public.inferred_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  master_id uuid not null references public.master_resumes (id) on delete cascade,
  upload_id uuid references public.uploads (id) on delete set null,
  job_id uuid references public.jobs (id) on delete set null,
  kind text not null,
  content text not null,
  evidence text not null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint inferred_items_kind_known check (kind in ('skill', 'bullet'))
);

create table public.skill_evidence (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  bullet_id uuid references public.bullets (id) on delete set null,
  upload_id uuid references public.uploads (id) on delete set null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index uploads_master on public.uploads (master_id, created_at);
create index inferred_items_master on public.inferred_items (master_id, position);
create index skill_evidence_skill on public.skill_evidence (skill_id);

alter table public.uploads enable row level security;
alter table public.inferred_items enable row level security;
alter table public.skill_evidence enable row level security;

revoke all on public.uploads from public, anon, authenticated;
revoke all on public.inferred_items from public, anon, authenticated;
revoke all on public.skill_evidence from public, anon, authenticated;

grant select, insert, update, delete on public.uploads to authenticated;
grant select, insert, update, delete on public.inferred_items to authenticated;
grant select, insert, update, delete on public.skill_evidence to authenticated;

grant all on public.uploads to service_role;
grant all on public.inferred_items to service_role;
grant all on public.skill_evidence to service_role;

grant delete on public.uploads to supabase_auth_admin;
grant delete on public.inferred_items to supabase_auth_admin;
grant delete on public.skill_evidence to supabase_auth_admin;

create policy "uploads_select_own"
  on public.uploads for select to authenticated
  using (user_id = (select auth.uid()));

create policy "uploads_insert_own"
  on public.uploads for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "uploads_update_own"
  on public.uploads for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "uploads_delete_own"
  on public.uploads for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "inferred_items_select_own"
  on public.inferred_items for select to authenticated
  using (user_id = (select auth.uid()));

create policy "inferred_items_insert_own"
  on public.inferred_items for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "inferred_items_update_own"
  on public.inferred_items for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "inferred_items_delete_own"
  on public.inferred_items for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "skill_evidence_select_own"
  on public.skill_evidence for select to authenticated
  using (user_id = (select auth.uid()));

create policy "skill_evidence_insert_own"
  on public.skill_evidence for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "skill_evidence_update_own"
  on public.skill_evidence for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "skill_evidence_delete_own"
  on public.skill_evidence for delete to authenticated
  using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public)
values ('uploads', 'uploads', false)
on conflict (id) do nothing;

create policy "uploads_storage_select_own"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "uploads_storage_insert_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "uploads_storage_delete_own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'uploads'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

commit;
