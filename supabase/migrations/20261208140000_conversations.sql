-- Conversations for Talk it through.
-- Run this once in the Supabase SQL editor, after the master resume migration.
-- A person can read and change only their own conversations.

begin;

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  topic text not null,
  target_id uuid,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_topic_known check (
    topic in ('talk it through', 'brainstorm a job', 'form a plan', 'choose strengths')
  )
);

create unique index conversations_one_topic_target
  on public.conversations (user_id, topic, target_id);

alter table public.conversations enable row level security;

revoke all on public.conversations from public, anon, authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant all on public.conversations to service_role;
grant delete on public.conversations to supabase_auth_admin;

create policy "conversations_select_own"
  on public.conversations for select to authenticated
  using (user_id = (select auth.uid()));

create policy "conversations_insert_own"
  on public.conversations for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "conversations_update_own"
  on public.conversations for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "conversations_delete_own"
  on public.conversations for delete to authenticated
  using (user_id = (select auth.uid()));

commit;
