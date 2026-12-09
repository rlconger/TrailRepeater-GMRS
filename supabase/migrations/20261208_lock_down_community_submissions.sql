-- TrailRepeater: lock down community submissions
-- -----------------------------------------------------------------------------
-- Before this change, the "Public insert repeaters" policy let anyone holding the
-- app's public key write any row straight into community_repeaters, including
-- choosing its status. This migration:
--   1. Removes direct writes to community_repeaters from the public key.
--   2. Adds submit_community_repeater(payload), the only way the app can add a
--      repeater. It checks the values, limits each device to 20 submissions a
--      day, ignores accidental double-sends, and decides the status itself.
--   3. Tightens verify_community_repeater so it only counts approved repeaters.
--
-- Safe to run more than once. Read-only for existing rows: nothing is deleted.
-- Run this in the Supabase SQL Editor BEFORE merging the matching app update.
-- -----------------------------------------------------------------------------

begin;

-- 1. No more direct inserts/edits/deletes from the public (anon) key -----------
drop policy if exists "Public insert repeaters" on public.community_repeaters;
revoke insert, update, delete on public.community_repeaters from anon, authenticated;
-- (The existing "Public read approved repeaters" policy is kept as-is.)

-- 2. The new submission function ---------------------------------------------
create or replace function public.submit_community_repeater(payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Limits, easy to adjust:
  max_per_device_per_day constant int := 20;

  v_id        uuid;
  v_device    text := left(nullif(trim(payload->>'contributor_device_id'), ''), 100);
  v_handle    text := left(nullif(trim(payload->>'contributor_handle'), ''), 40);
  v_name      text := left(nullif(trim(payload->>'name'), ''), 80);
  v_callsign  text := left(upper(nullif(trim(payload->>'callsign'), '')), 12);
  v_region    text := left(nullif(trim(payload->>'state_region'), ''), 60);
  v_tx_tone   text := left(coalesce(nullif(trim(payload->>'tx_tone'), ''), 'None'), 12);
  v_rx_tone   text := left(coalesce(nullif(trim(payload->>'rx_tone'), ''), 'None'), 12);
  v_rx_only   boolean := coalesce((payload->>'is_rx_only')::boolean, false);
  v_freq      numeric;
  v_offset    numeric;
  v_lat       numeric;
  v_lon       numeric;
  v_elev      integer;
  v_status    text;
  v_recent    int;
begin
  begin
    v_freq   := (payload->>'frequency')::numeric;
    v_offset := coalesce((payload->>'offset_mhz')::numeric, 5.0);
    v_lat    := (payload->>'latitude')::numeric;
    v_lon    := (payload->>'longitude')::numeric;
    v_elev   := round((payload->>'elevation_ft')::numeric)::int;
  exception when others then
    raise exception 'One of the numbers in this submission is not a valid number.';
  end;

  if v_device is null then
    raise exception 'Missing device id.';
  end if;
  if v_handle is null then
    raise exception 'Please enter a contributor name or call sign.';
  end if;
  if v_name is null then
    raise exception 'Please enter a repeater name.';
  end if;
  if v_freq is null or v_freq < 136 or v_freq > 520 then
    raise exception 'Frequency must be in MHz, e.g. 462.675.';
  end if;
  if v_offset < -10 or v_offset > 10 then
    raise exception 'Offset must be in MHz, e.g. 5.0.';
  end if;
  if v_lat is null or v_lon is null or v_lat not between -90 and 90 or v_lon not between -180 and 180 then
    raise exception 'GPS coordinates are missing or out of range.';
  end if;
  if v_elev is not null and (v_elev < -1500 or v_elev > 30000) then
    v_elev := null; -- ignore an impossible elevation rather than reject the whole repeater
  end if;

  -- Accidental double-send (e.g. the offline queue retrying after a dropped
  -- connection): same device, same frequency, same spot, within the last day.
  select id into v_id
  from public.community_repeaters
  where contributor_device_id = v_device
    and frequency = v_freq
    and abs(latitude - v_lat) < 0.0005
    and abs(longitude - v_lon) < 0.0005
    and created_at > now() - interval '1 day'
  limit 1;
  if v_id is not null then
    return v_id;
  end if;

  -- Rate limit per device.
  select count(*) into v_recent
  from public.community_repeaters
  where contributor_device_id = v_device
    and created_at > now() - interval '1 day';
  if v_recent >= max_per_device_per_day then
    raise exception 'Daily submission limit reached for this device. Please try again tomorrow.';
  end if;

  -- The app may ask for a submission to be held for review ("pending", used when
  -- it looks like a possible duplicate). It can never mark its own row approved
  -- any other way: everything else gets the normal approved status set here.
  v_status := case when payload->>'status' = 'pending' then 'pending' else 'approved' end;

  insert into public.community_repeaters (
    contributor_handle, contributor_device_id, name, callsign, state_region,
    frequency, offset_mhz, tx_tone, rx_tone, latitude, longitude,
    elevation_ft, is_rx_only, status, verified_count
  ) values (
    v_handle, v_device, v_name, v_callsign, v_region,
    v_freq, case when v_rx_only then 0 else v_offset end, v_tx_tone, v_rx_tone, v_lat, v_lon,
    v_elev, v_rx_only, v_status, 1
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_community_repeater(jsonb) from public;
grant execute on function public.submit_community_repeater(jsonb) to anon, authenticated;

-- 3. Verification: same name and argument as before, now pinned to a safe
--    search path and limited to approved repeaters.
create or replace function public.verify_community_repeater(repeater_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.community_repeaters
  set verified_count = coalesce(verified_count, 1) + 1
  where id = repeater_id
    and status = 'approved';
end;
$$;

revoke all on function public.verify_community_repeater(uuid) from public;
grant execute on function public.verify_community_repeater(uuid) to anon, authenticated;

commit;
