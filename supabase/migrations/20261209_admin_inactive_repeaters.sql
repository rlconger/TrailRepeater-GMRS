-- TrailRepeater: Admin-only inactive repeater management
-- -----------------------------------------------------------------------------
-- Lets verified app admins mark any built-in starter ('s:<id>') or community
-- ('c:<uuid>') repeater as inactive (e.g., removed from myGMRS / RepeaterBook)
-- and reactivate it later without deleting the repeater record.
--
-- Security model:
--   * app_admins: holds admin email addresses (no public read/write access).
--   * is_app_admin() / check_is_admin(): verifies the signed-in Supabase Auth
--     user's email against app_admins on the server.
--   * repeater_status_overrides: stores inactive flags & optional notes (no
--     direct table access from anon or authenticated roles).
--   * get_inactive_repeaters(): read-only list of currently inactive keys so
--     all riders automatically hide inactive repeaters (and cache offline).
--   * set_repeater_inactive(...): callable ONLY by authenticated app admins.
--
-- Safe to run more than once. Nothing is deleted.
-- Run this in the Supabase SQL Editor, then ensure your admin user exists in
-- Supabase Dashboard -> Authentication -> Users with email rlconger@gmail.com.
-- -----------------------------------------------------------------------------

begin;

-- 1. Admin allowlist table (server-side only; zero direct client access) ------
create table if not exists public.app_admins (
  email      text primary key check (length(trim(email)) between 3 and 254),
  created_at timestamptz not null default now()
);

alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

-- Seed initial app owner admin (safe to re-run)
insert into public.app_admins (email)
values ('rlconger@gmail.com')
on conflict (email) do nothing;

-- 2. Server-side admin check helpers ------------------------------------------
create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    auth.uid() is not null
    and exists (
      select 1
      from auth.users u
      join public.app_admins a
        on lower(trim(a.email)) = lower(trim(u.email))
      where u.id = auth.uid()
        and u.email_confirmed_at is not null
    );
$$;

revoke all on function public.is_app_admin() from public;
grant execute on function public.is_app_admin() to authenticated;

create or replace function public.check_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_app_admin();
$$;

revoke all on function public.check_is_admin() from public;
grant execute on function public.check_is_admin() to anon, authenticated;

-- 3. Repeater inactive overrides table ----------------------------------------
create table if not exists public.repeater_status_overrides (
  repeater_key text primary key check (repeater_key ~ '^[cs]:[A-Za-z0-9._:-]{1,100}$'),
  is_inactive  boolean not null default true,
  reason       text check (reason is null or length(reason) <= 160),
  updated_at   timestamptz not null default now(),
  updated_by   text
);

alter table public.repeater_status_overrides enable row level security;
revoke all on public.repeater_status_overrides from anon, authenticated;

-- 4. Public read RPC: currently inactive repeaters ----------------------------
create or replace function public.get_inactive_repeaters()
returns table (
  repeater_key text,
  reason       text,
  updated_at   timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.repeater_key,
    o.reason,
    o.updated_at
  from public.repeater_status_overrides o
  where o.is_inactive = true
  order by o.updated_at desc;
$$;

revoke all on function public.get_inactive_repeaters() from public;
grant execute on function public.get_inactive_repeaters() to anon, authenticated;

-- 5. Admin-only mutation RPC: mark inactive or reactivate ---------------------
create or replace function public.set_repeater_inactive(
  p_repeater_key text,
  p_is_inactive boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := left(nullif(trim(coalesce(p_reason, '')), ''), 160);
  v_actor  text := lower(trim(coalesce(auth.jwt()->>'email', '')));
begin
  if not public.is_app_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_repeater_key is null or p_repeater_key !~ '^[cs]:[A-Za-z0-9._:-]{1,100}$' then
    raise exception 'Invalid repeater key.';
  end if;

  insert into public.repeater_status_overrides (
    repeater_key, is_inactive, reason, updated_at, updated_by
  ) values (
    p_repeater_key,
    coalesce(p_is_inactive, false),
    case when coalesce(p_is_inactive, false) then v_reason else null end,
    now(),
    v_actor
  )
  on conflict (repeater_key) do update
  set
    is_inactive = excluded.is_inactive,
    reason      = excluded.reason,
    updated_at  = now(),
    updated_by  = excluded.updated_by;
end;
$$;

revoke all on function public.set_repeater_inactive(text, boolean, text) from public, anon;
grant execute on function public.set_repeater_inactive(text, boolean, text) to authenticated;

commit;
