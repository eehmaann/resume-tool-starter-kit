-- Profiles, AI settings, and Vault helpers.
-- Run this once in the Supabase SQL editor.
-- The browser can read contact details and AI settings labels.
-- It cannot read a saved key. Only the server secret key can.

begin;

create extension if not exists supabase_vault cascade;

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  linkedin_url text,
  location text,
  portfolio_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ai_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  provider text not null,
  model text not null,
  base_url text,
  api_key_secret_id uuid,
  api_key_last4 text,
  evaluator_model text,
  search_provider text,
  search_key_secret_id uuid,
  search_key_last4 text,
  verified_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint ai_settings_provider_known check (
    provider in ('anthropic', 'openai', 'google', 'mistral', 'openai-compatible')
  ),
  constraint ai_settings_search_provider_known check (
    search_provider is null or search_provider in ('tavily', 'brave')
  ),
  constraint ai_settings_api_key_last4_len check (
    api_key_last4 is null or char_length(api_key_last4) <= 4
  ),
  constraint ai_settings_search_key_last4_len check (
    search_key_last4 is null or char_length(search_key_last4) <= 4
  )
);

alter table public.profiles enable row level security;
alter table public.ai_settings enable row level security;

revoke all on public.profiles from public, anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
grant delete on public.profiles to supabase_auth_admin;

revoke all on public.ai_settings from public, anon, authenticated;
grant select (
  user_id,
  provider,
  model,
  base_url,
  api_key_last4,
  evaluator_model,
  search_provider,
  search_key_last4,
  verified_at,
  updated_at
) on public.ai_settings to authenticated;
grant all on public.ai_settings to service_role;
grant delete on public.ai_settings to supabase_auth_admin;

create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "ai_settings_select_own"
  on public.ai_settings
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (
    user_id,
    full_name,
    email,
    linkedin_url,
    location,
    portfolio_url
  )
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, ''),
    nullif(new.raw_user_meta_data ->> 'linkedin_url', ''),
    nullif(new.raw_user_meta_data ->> 'location', ''),
    nullif(new.raw_user_meta_data ->> 'portfolio_url', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

create function public.delete_ai_settings_secrets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.api_key_secret_id is not null then
    delete from vault.secrets where id = old.api_key_secret_id;
  end if;

  if old.search_key_secret_id is not null
    and old.search_key_secret_id is distinct from old.api_key_secret_id then
    delete from vault.secrets where id = old.search_key_secret_id;
  end if;

  return old;
end;
$$;

create trigger ai_settings_delete_secrets
  before delete on public.ai_settings
  for each row
  execute function public.delete_ai_settings_secrets();

create function public.replace_ai_settings_secrets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.api_key_secret_id is not null
    and old.api_key_secret_id is distinct from new.api_key_secret_id then
    delete from vault.secrets where id = old.api_key_secret_id;
  end if;

  if old.search_key_secret_id is not null
    and old.search_key_secret_id is distinct from new.search_key_secret_id
    and old.search_key_secret_id is distinct from new.api_key_secret_id then
    delete from vault.secrets where id = old.search_key_secret_id;
  end if;

  return new;
end;
$$;

create trigger ai_settings_replace_secrets
  before update on public.ai_settings
  for each row
  execute function public.replace_ai_settings_secrets();

create function public.create_ai_secret(secret text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if secret is null or length(btrim(secret)) = 0 then
    raise exception 'missing secret';
  end if;

  select vault.create_secret(secret, null, 'AI settings key') into new_id;
  return new_id;
end;
$$;

create function public.read_ai_secret(target_user uuid, secret_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  value text;
begin
  if not exists (
    select 1
    from public.ai_settings
    where user_id = target_user
      and secret_id in (api_key_secret_id, search_key_secret_id)
  ) then
    raise exception 'not found';
  end if;

  select decrypted_secret
  into value
  from vault.decrypted_secrets
  where id = secret_id;

  if value is null then
    raise exception 'not found';
  end if;

  return value;
end;
$$;

create function public.discard_unattached_ai_secret(secret_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.ai_settings
    where secret_id in (api_key_secret_id, search_key_secret_id)
  ) then
    raise exception 'in use';
  end if;

  delete from vault.secrets where id = secret_id;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.delete_ai_settings_secrets() from public, anon, authenticated;
revoke all on function public.replace_ai_settings_secrets() from public, anon, authenticated;
revoke all on function public.create_ai_secret(text) from public, anon, authenticated;
revoke all on function public.read_ai_secret(uuid, uuid) from public, anon, authenticated;
revoke all on function public.discard_unattached_ai_secret(uuid) from public, anon, authenticated;

grant execute on function public.handle_new_user() to supabase_auth_admin;
grant execute on function public.delete_ai_settings_secrets() to service_role, supabase_auth_admin;
grant execute on function public.replace_ai_settings_secrets() to service_role;
grant execute on function public.create_ai_secret(text) to service_role;
grant execute on function public.read_ai_secret(uuid, uuid) to service_role;
grant execute on function public.discard_unattached_ai_secret(uuid) to service_role;

commit;
