-- TrailRepeater: Admin-only live repeater field overrides
-- -----------------------------------------------------------------------------
-- Lets verified app admins edit any built-in starter ('s:<id>') or community
-- ('c:<uuid>') repeater (site name, region, callsign, tones, GPS, elevation,
-- estimated range, RX-only mode, access, notes) directly from the app and sync
-- those curated updates live to all riders (cached offline automatically).
--
-- Security model:
--   * Reuses public.app_admins + public.is_app_admin() (confirmed auth user).
--   * repeater_field_overrides: zero direct client access (RLS + REVOKE ALL).
--   * get_repeater_overrides(): public read RPC (omits admin email metadata).
--   * upsert_repeater_override(...) & clear_repeater_override(...): callable
--     ONLY by authenticated app admins verified server-side.
--
-- Safe to run more than once. Nothing is deleted.
-- Run this in the Supabase SQL Editor.
-- -----------------------------------------------------------------------------

begin;

-- Ensure admin allowlist and confirmed-email admin check exist (idempotent)
create table if not exists public.app_admins (
  email      text primary key check (length(trim(email)) between 3 and 254),
  created_at timestamptz not null default now()
);

alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated;

insert into public.app_admins (email)
values ('rlconger@gmail.com')
on conflict (email) do nothing;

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

-- 1. Live curated repeater field overrides table ------------------------------
create table if not exists public.repeater_field_overrides (
  repeater_key          text primary key check (repeater_key ~ '^[cs]:[A-Za-z0-9._:-]{1,100}$'),
  site_name             text check (site_name is null or length(site_name) between 1 and 120),
  callsign              text check (callsign is null or length(callsign) <= 24),
  region                text check (region is null or length(region) <= 100),
  tx_tone               text check (tx_tone is null or length(tx_tone) <= 16),
  tx_tone_type          text check (tx_tone_type is null or tx_tone_type in ('CTCSS', 'DCS', 'CSQ')),
  rx_tone               text check (rx_tone is null or length(rx_tone) <= 16),
  rx_tone_type          text check (rx_tone_type is null or rx_tone_type in ('CTCSS', 'DCS', 'CSQ')),
  latitude              double precision check (latitude is null or (latitude between -90 and 90)),
  longitude             double precision check (longitude is null or (longitude between -180 and 180)),
  elevation_ft          integer check (elevation_ft is null or (elevation_ft between -500 and 25000)),
  estimated_range_miles numeric(5,1) check (estimated_range_miles is null or (estimated_range_miles > 0 and estimated_range_miles <= 250)),
  is_rx_only            boolean,
  access                text check (access is null or access in ('Open', 'Closed')),
  notes                 text check (notes is null or length(notes) <= 500),
  updated_at            timestamptz not null default now(),
  updated_by            text
);

alter table public.repeater_field_overrides enable row level security;
revoke all on public.repeater_field_overrides from anon, authenticated;

-- 2. Public read RPC (excludes updated_by email) ------------------------------
create or replace function public.get_repeater_overrides()
returns table (
  repeater_key          text,
  site_name             text,
  callsign              text,
  region                text,
  tx_tone               text,
  tx_tone_type          text,
  rx_tone               text,
  rx_tone_type          text,
  latitude              double precision,
  longitude             double precision,
  elevation_ft          integer,
  estimated_range_miles numeric,
  is_rx_only            boolean,
  access                text,
  notes                 text,
  updated_at            timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    o.repeater_key,
    o.site_name,
    o.callsign,
    o.region,
    o.tx_tone,
    o.tx_tone_type,
    o.rx_tone,
    o.rx_tone_type,
    o.latitude,
    o.longitude,
    o.elevation_ft,
    o.estimated_range_miles,
    o.is_rx_only,
    o.access,
    o.notes,
    o.updated_at
  from public.repeater_field_overrides o
  order by o.updated_at desc;
$$;

revoke all on function public.get_repeater_overrides() from public;
grant execute on function public.get_repeater_overrides() to anon, authenticated;

-- 3. Admin-only upsert RPC ----------------------------------------------------
create or replace function public.upsert_repeater_override(
  p_repeater_key          text,
  p_site_name             text default null,
  p_callsign              text default null,
  p_region                text default null,
  p_tx_tone               text default null,
  p_tx_tone_type          text default null,
  p_rx_tone               text default null,
  p_rx_tone_type          text default null,
  p_latitude              double precision default null,
  p_longitude             double precision default null,
  p_elevation_ft          integer default null,
  p_estimated_range_miles numeric default null,
  p_is_rx_only            boolean default null,
  p_access                text default null,
  p_notes                 text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_site_name    text := left(nullif(trim(coalesce(p_site_name, '')), ''), 120);
  v_callsign     text := upper(left(trim(coalesce(p_callsign, '')), 24));
  v_region       text := left(nullif(trim(coalesce(p_region, '')), ''), 100);
  v_tx_tone      text := left(nullif(trim(coalesce(p_tx_tone, '')), ''), 16);
  v_tx_tone_type text := upper(nullif(trim(coalesce(p_tx_tone_type, '')), ''));
  v_rx_tone      text := left(nullif(trim(coalesce(p_rx_tone, '')), ''), 16);
  v_rx_tone_type text := upper(nullif(trim(coalesce(p_rx_tone_type, '')), ''));
  v_access       text := case
    when lower(trim(coalesce(p_access, ''))) = 'closed' then 'Closed'
    when lower(trim(coalesce(p_access, ''))) = 'open' then 'Open'
    else null
  end;
  v_notes        text := left(trim(coalesce(p_notes, '')), 500);
  v_range        numeric(5,1) := case
    when p_estimated_range_miles is null then null
    else round(p_estimated_range_miles::numeric, 1)
  end;
  v_actor        text := lower(trim(coalesce(auth.jwt()->>'email', '')));
begin
  if not public.is_app_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_repeater_key is null or p_repeater_key !~ '^[cs]:[A-Za-z0-9._:-]{1,100}$' then
    raise exception 'Invalid repeater key.';
  end if;

  if v_tx_tone_type is not null and v_tx_tone_type not in ('CTCSS', 'DCS', 'CSQ') then
    raise exception 'Invalid TX tone type.';
  end if;

  if v_rx_tone_type is not null and v_rx_tone_type not in ('CTCSS', 'DCS', 'CSQ') then
    raise exception 'Invalid RX tone type.';
  end if;

  if (p_latitude is null) <> (p_longitude is null) then
    raise exception 'Latitude and longitude must both be provided or both empty.';
  end if;

  if p_latitude is not null and (p_latitude < -90 or p_latitude > 90) then
    raise exception 'Latitude out of range.';
  end if;

  if p_longitude is not null and (p_longitude < -180 or p_longitude > 180) then
    raise exception 'Longitude out of range.';
  end if;

  if p_elevation_ft is not null and (p_elevation_ft < -500 or p_elevation_ft > 25000) then
    raise exception 'Elevation out of range.';
  end if;

  if v_range is not null and (v_range <= 0 or v_range > 250) then
    raise exception 'Estimated range out of range.';
  end if;

  insert into public.repeater_field_overrides (
    repeater_key,
    site_name,
    callsign,
    region,
    tx_tone,
    tx_tone_type,
    rx_tone,
    rx_tone_type,
    latitude,
    longitude,
    elevation_ft,
    estimated_range_miles,
    is_rx_only,
    access,
    notes,
    updated_at,
    updated_by
  ) values (
    p_repeater_key,
    v_site_name,
    v_callsign,
    v_region,
    v_tx_tone,
    v_tx_tone_type,
    v_rx_tone,
    v_rx_tone_type,
    p_latitude,
    p_longitude,
    p_elevation_ft,
    v_range,
    p_is_rx_only,
    v_access,
    v_notes,
    now(),
    v_actor
  )
  on conflict (repeater_key) do update
  set
    site_name             = excluded.site_name,
    callsign              = excluded.callsign,
    region                = excluded.region,
    tx_tone               = excluded.tx_tone,
    tx_tone_type          = excluded.tx_tone_type,
    rx_tone               = excluded.rx_tone,
    rx_tone_type          = excluded.rx_tone_type,
    latitude              = excluded.latitude,
    longitude             = excluded.longitude,
    elevation_ft          = excluded.elevation_ft,
    estimated_range_miles = excluded.estimated_range_miles,
    is_rx_only            = excluded.is_rx_only,
    access                = excluded.access,
    notes                 = excluded.notes,
    updated_at            = now(),
    updated_by            = excluded.updated_by;
end;
$$;

revoke all on function public.upsert_repeater_override(
  text, text, text, text, text, text, text, text,
  double precision, double precision, integer, numeric, boolean, text, text
) from public, anon;

grant execute on function public.upsert_repeater_override(
  text, text, text, text, text, text, text, text,
  double precision, double precision, integer, numeric, boolean, text, text
) to authenticated;

-- 4. Admin-only clear override RPC --------------------------------------------
create or replace function public.clear_repeater_override(
  p_repeater_key text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_repeater_key is null or p_repeater_key !~ '^[cs]:[A-Za-z0-9._:-]{1,100}$' then
    raise exception 'Invalid repeater key.';
  end if;

  delete from public.repeater_field_overrides
  where repeater_key = p_repeater_key;
end;
$$;

revoke all on function public.clear_repeater_override(text) from public, anon;
grant execute on function public.clear_repeater_override(text) to authenticated;

commit;
