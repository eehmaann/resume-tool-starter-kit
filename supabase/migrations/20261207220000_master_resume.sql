-- Master resumes, jobs, education, bullets, and skills.
-- Run this once in the Supabase SQL editor, after the profiles migration.
-- Each person can read and change only their own rows.
-- Exactly one master resume is the default. The default cannot be deleted
-- through the app. Clearing it removes its jobs, education, and skills.

begin;

create table public.master_resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  is_default boolean not null default false,
  target_name text,
  target_level text,
  target_profile jsonb,
  target_posting_ids uuid[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index master_resumes_one_default
  on public.master_resumes (user_id)
  where is_default;

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  master_id uuid not null references public.master_resumes (id) on delete cascade,
  company text not null default '',
  title text not null default '',
  start_date date,
  end_date date,
  is_current boolean not null default false,
  kind text not null default 'job',
  company_context text not null default '',
  is_confidential boolean,
  has_external_client boolean,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint jobs_kind_known check (kind in ('job', 'volunteer', 'project', 'research'))
);

create table public.education (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  master_id uuid not null references public.master_resumes (id) on delete cascade,
  school text not null default '',
  degree text not null default '',
  field text not null default '',
  certifications text not null default '',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bullets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete cascade,
  education_id uuid references public.education (id) on delete cascade,
  text text not null,
  is_honor boolean not null default false,
  status text not null default 'review',
  accomplishment_types jsonb,
  check_result jsonb,
  decisions jsonb,
  version integer not null default 1,
  source text not null default 'hand',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bullets_status_known check (status in ('ready', 'review', 'kept as is')),
  constraint bullets_one_parent check (
    (job_id is not null and education_id is null)
    or (job_id is null and education_id is not null)
  )
);

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  master_id uuid not null references public.master_resumes (id) on delete cascade,
  name text not null,
  state text not null default 'shown',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint skills_state_known check (state in ('shown', 'listed not yet shown'))
);

create index jobs_master_position on public.jobs (master_id, position);
create index education_master_position on public.education (master_id, position);
create index bullets_job_position on public.bullets (job_id, position);
create index bullets_education_position on public.bullets (education_id, position);
create index skills_master_position on public.skills (master_id, position);

alter table public.master_resumes enable row level security;
alter table public.jobs enable row level security;
alter table public.education enable row level security;
alter table public.bullets enable row level security;
alter table public.skills enable row level security;

revoke all on public.master_resumes from public, anon, authenticated;
revoke all on public.jobs from public, anon, authenticated;
revoke all on public.education from public, anon, authenticated;
revoke all on public.bullets from public, anon, authenticated;
revoke all on public.skills from public, anon, authenticated;

grant select, insert, update on public.master_resumes to authenticated;
grant select, insert, update, delete on public.jobs to authenticated;
grant select, insert, update, delete on public.education to authenticated;
grant select, insert, update, delete on public.bullets to authenticated;
grant select, insert, update, delete on public.skills to authenticated;

grant all on public.master_resumes to service_role;
grant all on public.jobs to service_role;
grant all on public.education to service_role;
grant all on public.bullets to service_role;
grant all on public.skills to service_role;

grant delete on public.master_resumes to supabase_auth_admin;
grant delete on public.jobs to supabase_auth_admin;
grant delete on public.education to supabase_auth_admin;
grant delete on public.bullets to supabase_auth_admin;
grant delete on public.skills to supabase_auth_admin;

create policy "master_resumes_select_own"
  on public.master_resumes for select to authenticated
  using (user_id = (select auth.uid()));

create policy "master_resumes_insert_own"
  on public.master_resumes for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "master_resumes_update_own"
  on public.master_resumes for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "jobs_select_own"
  on public.jobs for select to authenticated
  using (user_id = (select auth.uid()));

create policy "jobs_insert_own"
  on public.jobs for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.master_resumes
      where id = master_id and user_id = (select auth.uid())
    )
  );

create policy "jobs_update_own"
  on public.jobs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.master_resumes
      where id = master_id and user_id = (select auth.uid())
    )
  );

create policy "jobs_delete_own"
  on public.jobs for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "education_select_own"
  on public.education for select to authenticated
  using (user_id = (select auth.uid()));

create policy "education_insert_own"
  on public.education for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.master_resumes
      where id = master_id and user_id = (select auth.uid())
    )
  );

create policy "education_update_own"
  on public.education for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.master_resumes
      where id = master_id and user_id = (select auth.uid())
    )
  );

create policy "education_delete_own"
  on public.education for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "bullets_select_own"
  on public.bullets for select to authenticated
  using (user_id = (select auth.uid()));

create policy "bullets_insert_own"
  on public.bullets for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (
      (
        job_id is not null and exists (
          select 1 from public.jobs where id = job_id and user_id = (select auth.uid())
        )
      )
      or (
        education_id is not null and exists (
          select 1 from public.education where id = education_id and user_id = (select auth.uid())
        )
      )
    )
  );

create policy "bullets_update_own"
  on public.bullets for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "bullets_delete_own"
  on public.bullets for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "skills_select_own"
  on public.skills for select to authenticated
  using (user_id = (select auth.uid()));

create policy "skills_insert_own"
  on public.skills for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.master_resumes
      where id = master_id and user_id = (select auth.uid())
    )
  );

create policy "skills_update_own"
  on public.skills for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.master_resumes
      where id = master_id and user_id = (select auth.uid())
    )
  );

create policy "skills_delete_own"
  on public.skills for delete to authenticated
  using (user_id = (select auth.uid()));

create function public.ensure_one_default_master()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner uuid := coalesce(new.user_id, old.user_id);
  total_count integer;
  default_count integer;
begin
  select count(*) into total_count
  from public.master_resumes
  where user_id = owner;

  if total_count = 0 then
    return null;
  end if;

  select count(*) into default_count
  from public.master_resumes
  where user_id = owner and is_default;

  if default_count <> 1 then
    raise exception 'A person needs exactly one default master resume';
  end if;

  return null;
end;
$$;

create constraint trigger master_resumes_one_default
  after insert or update or delete on public.master_resumes
  deferrable initially deferred
  for each row
  execute function public.ensure_one_default_master();

create function public.set_default_master_resume(target_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.master_resumes
    where id = target_id and user_id = (select auth.uid())
  ) then
    raise exception 'not found';
  end if;

  update public.master_resumes
  set is_default = false, updated_at = now()
  where user_id = (select auth.uid()) and is_default and id <> target_id;

  update public.master_resumes
  set is_default = true, updated_at = now()
  where id = target_id and user_id = (select auth.uid());
end;
$$;

create function public.delete_master_resume(target_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid;
  is_def boolean;
begin
  select user_id, is_default into owner, is_def
  from public.master_resumes
  where id = target_id;

  if owner is null or owner <> (select auth.uid()) then
    raise exception 'not found';
  end if;

  if is_def then
    raise exception 'The default master resume cannot be deleted';
  end if;

  delete from public.master_resumes where id = target_id;
end;
$$;

create function public.clear_master_resume(target_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.master_resumes
    where id = target_id and user_id = (select auth.uid())
  ) then
    raise exception 'not found';
  end if;

  delete from public.jobs
  where master_id = target_id and user_id = (select auth.uid());

  delete from public.education
  where master_id = target_id and user_id = (select auth.uid());

  delete from public.skills
  where master_id = target_id and user_id = (select auth.uid());
end;
$$;

create function public.duplicate_master_resume(source_id uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
  source_name text;
  job_row public.jobs%rowtype;
  edu_row public.education%rowtype;
  new_job_id uuid;
  new_edu_id uuid;
begin
  select name into source_name
  from public.master_resumes
  where id = source_id and user_id = (select auth.uid());

  if source_name is null then
    raise exception 'not found';
  end if;

  insert into public.master_resumes (user_id, name, is_default)
  values ((select auth.uid()), 'Copy of ' || source_name, false)
  returning id into new_id;

  for job_row in
    select * from public.jobs
    where master_id = source_id and user_id = (select auth.uid())
    order by position
  loop
    insert into public.jobs (
      user_id, master_id, company, title, start_date, end_date, is_current,
      kind, company_context, is_confidential, has_external_client, position
    ) values (
      (select auth.uid()), new_id, job_row.company, job_row.title,
      job_row.start_date, job_row.end_date, job_row.is_current, job_row.kind,
      job_row.company_context, job_row.is_confidential, job_row.has_external_client,
      job_row.position
    ) returning id into new_job_id;

    insert into public.bullets (
      user_id, job_id, text, is_honor, status, accomplishment_types, check_result,
      decisions, version, source, position
    )
    select
      (select auth.uid()), new_job_id, text, is_honor, status, accomplishment_types,
      check_result, decisions, version, source, position
    from public.bullets
    where job_id = job_row.id and user_id = (select auth.uid());
  end loop;

  for edu_row in
    select * from public.education
    where master_id = source_id and user_id = (select auth.uid())
    order by position
  loop
    insert into public.education (
      user_id, master_id, school, degree, field, certifications, position
    ) values (
      (select auth.uid()), new_id, edu_row.school, edu_row.degree, edu_row.field,
      edu_row.certifications, edu_row.position
    ) returning id into new_edu_id;

    insert into public.bullets (
      user_id, education_id, text, is_honor, status, accomplishment_types,
      check_result, decisions, version, source, position
    )
    select
      (select auth.uid()), new_edu_id, text, is_honor, status, accomplishment_types,
      check_result, decisions, version, source, position
    from public.bullets
    where education_id = edu_row.id and user_id = (select auth.uid());
  end loop;

  insert into public.skills (user_id, master_id, name, state, position)
  select (select auth.uid()), new_id, name, state, position
  from public.skills
  where master_id = source_id and user_id = (select auth.uid());

  return new_id;
end;
$$;

revoke all on function public.ensure_one_default_master() from public, anon, authenticated;
revoke all on function public.set_default_master_resume(uuid) from public, anon, authenticated;
revoke all on function public.delete_master_resume(uuid) from public, anon, authenticated;
revoke all on function public.clear_master_resume(uuid) from public, anon, authenticated;
revoke all on function public.duplicate_master_resume(uuid) from public, anon, authenticated;

grant execute on function public.ensure_one_default_master() to authenticated, supabase_auth_admin;
grant execute on function public.set_default_master_resume(uuid) to authenticated;
grant execute on function public.delete_master_resume(uuid) to authenticated;
grant execute on function public.clear_master_resume(uuid) to authenticated;
grant execute on function public.duplicate_master_resume(uuid) to authenticated;

commit;
