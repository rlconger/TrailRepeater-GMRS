-- TrailRepeater: "Worked" / "Not working" reports from riders
-- -----------------------------------------------------------------------------
-- Adds:
--   * repeater_checks: one row per rider (phone) per repeater per day, saying
--     whether the repeater worked. Nobody can read or write it directly with the
--     public key; the app only uses the two functions below.
--   * record_repeater_check(...): saves a tap. Retries of the same tap are
--     ignored, a later tap the same day replaces an earlier one, and each phone
--     is limited to 100 taps a day.
--   * get_repeater_health(since): per-repeater summary the app downloads:
--     when it last worked, how many riders reported it down since then, and a
--     status ('ok', 'reported', 'likely_down'). No phone IDs are ever returned.
--
-- Repeater keys: 'c:<community uuid>' for community repeaters,
--                's:<built-in id>' for the app's built-in starter repeaters.
--
-- Nothing is deleted. Safe to run more than once.
-- Run this in the Supabase SQL Editor BEFORE merging the matching app update.
-- -----------------------------------------------------------------------------

begin;

create table if not exists public.repeater_checks (
  id           uuid primary key,            -- made on the phone, so retries don't double-count
  repeater_key text not null check (repeater_key ~ '^[cs]:[A-Za-z0-9._:-]{1,100}$'),
  device_id    text not null check (length(device_id) between 1 and 100),
  result       text not null check (result in ('worked', 'not_working')),
  reason       text check (reason in ('no_response', 'no_access', 'owner_down')),
  checked_at   timestamptz not null,        -- when the rider tapped (may be hours before upload)
  check_day    date not null,
  created_at   timestamptz not null default now()  -- when it reached the server
);

create unique index if not exists repeater_checks_one_per_phone_per_day
  on public.repeater_checks (repeater_key, device_id, check_day);
create index if not exists repeater_checks_by_repeater
  on public.repeater_checks (repeater_key, checked_at desc);
create index if not exists repeater_checks_by_upload_time
  on public.repeater_checks (created_at);
create index if not exists repeater_checks_by_device_upload
  on public.repeater_checks (device_id, created_at);

alter table public.repeater_checks enable row level security;
-- No policies on purpose: the public key gets no direct access at all.
revoke all on public.repeater_checks from anon, authenticated;

-- Save a tap --------------------------------------------------------------------
create or replace function public.record_repeater_check(
  p_id uuid,
  p_repeater_key text,
  p_device_id text,
  p_result text,
  p_reason text default null,
  p_checked_at timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_taps_per_device_per_day constant int := 100;

  v_checked_at  timestamptz;
  v_day         date;
  v_prev_result text;
  v_prev_at     timestamptz;
  v_recent      int;
  v_community   uuid;
begin
  if p_id is null then
    raise exception 'Missing check id.';
  end if;
  if p_repeater_key is null or p_repeater_key !~ '^[cs]:[A-Za-z0-9._:-]{1,100}$' then
    raise exception 'Unknown repeater.';
  end if;
  if p_device_id is null or length(trim(p_device_id)) not between 1 and 100 then
    raise exception 'Missing device id.';
  end if;
  if p_result not in ('worked', 'not_working') then
    raise exception 'Result must be worked or not_working.';
  end if;
  if p_result = 'worked' then
    p_reason := null;
  elsif p_reason is not null and p_reason not in ('no_response', 'no_access', 'owner_down') then
    p_reason := null;
  end if;

  -- Retry of a tap we already have: nothing to do.
  if exists (select 1 from public.repeater_checks where id = p_id) then
    return;
  end if;

  -- Community repeaters must exist and be approved.
  if p_repeater_key like 'c:%' then
    begin
      v_community := substr(p_repeater_key, 3)::uuid;
    exception when others then
      raise exception 'Unknown repeater.';
    end;
    if not exists (
      select 1 from public.community_repeaters
      where id = v_community and status = 'approved'
    ) then
      raise exception 'Unknown repeater.';
    end if;
  end if;

  -- Taps can be made offline and uploaded later; trust the phone's time but
  -- never in the future and never more than 30 days back.
  v_checked_at := least(coalesce(p_checked_at, now()), now());
  v_checked_at := greatest(v_checked_at, now() - interval '30 days');
  v_day := (v_checked_at at time zone 'UTC')::date;

  select count(*) into v_recent
  from public.repeater_checks
  where device_id = p_device_id
    and created_at > now() - interval '1 day';
  if v_recent >= max_taps_per_device_per_day then
    raise exception 'Daily limit reached for this device. Please try again tomorrow.';
  end if;

  select result, checked_at into v_prev_result, v_prev_at
  from public.repeater_checks
  where repeater_key = p_repeater_key
    and device_id = p_device_id
    and check_day = v_day;

  if v_prev_at is null then
    insert into public.repeater_checks
      (id, repeater_key, device_id, result, reason, checked_at, check_day)
    values
      (p_id, p_repeater_key, p_device_id, p_result, p_reason, v_checked_at, v_day);
  elsif v_checked_at >= v_prev_at then
    -- Same phone, same repeater, same day: the later tap wins.
    update public.repeater_checks
    set id = p_id, result = p_result, reason = p_reason,
        checked_at = v_checked_at, created_at = now()
    where repeater_key = p_repeater_key
      and device_id = p_device_id
      and check_day = v_day;
  else
    return; -- an older tap arriving after a newer one: ignore it
  end if;

  -- Keep the existing "Verified by N riders" count meaningful: a phone's first
  -- "Worked" of the day on a community repeater adds one.
  if p_result = 'worked' and v_community is not null
     and v_prev_result is distinct from 'worked' then
    update public.community_repeaters
    set verified_count = coalesce(verified_count, 1) + 1
    where id = v_community;
  end if;
end;
$$;

revoke all on function public.record_repeater_check(uuid, text, text, text, text, timestamptz) from public;
grant execute on function public.record_repeater_check(uuid, text, text, text, text, timestamptz) to anon, authenticated;

-- Per-repeater summary -------------------------------------------------------------
-- Returns repeaters that have had any tap uploaded after p_since (all of them
-- when p_since is null). The summary itself always covers all taps.
create or replace function public.get_repeater_health(p_since timestamptz default null)
returns table (
  repeater_key   text,
  last_worked_at timestamptz,
  down_reports   int,
  last_report_at timestamptz,
  status         text,
  updated_at     timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with
  -- Easy to adjust:
  settings as (
    select 3 as likely_down_after,          -- riders reporting it down
           interval '90 days' as report_age  -- older down reports stop counting
  ),
  changed as (
    select distinct c.repeater_key
    from public.repeater_checks c
    where p_since is null or c.created_at > p_since
  ),
  summary as (
    select
      c.repeater_key,
      max(c.checked_at) filter (where c.result = 'worked') as last_worked_at,
      max(c.created_at) as updated_at
    from public.repeater_checks c
    join changed using (repeater_key)
    group by c.repeater_key
  ),
  downs as (
    select
      s.repeater_key,
      count(distinct c.device_id)::int as down_reports,
      max(c.checked_at) as last_report_at
    from summary s
    join public.repeater_checks c on c.repeater_key = s.repeater_key
    cross join settings
    where c.result = 'not_working'
      and c.checked_at > coalesce(s.last_worked_at, '-infinity'::timestamptz)
      and c.checked_at > now() - settings.report_age
    group by s.repeater_key
  )
  select
    s.repeater_key,
    s.last_worked_at,
    coalesce(d.down_reports, 0),
    d.last_report_at,
    case
      when coalesce(d.down_reports, 0) >= (select likely_down_after from settings) then 'likely_down'
      when coalesce(d.down_reports, 0) >= 1 then 'reported'
      else 'ok'
    end,
    s.updated_at
  from summary s
  left join downs d using (repeater_key)
  order by s.repeater_key;
$$;

revoke all on function public.get_repeater_health(timestamptz) from public;
grant execute on function public.get_repeater_health(timestamptz) to anon, authenticated;

commit;
