import { supabase } from '../lib/supabase';
import type { AccessType, Repeater, ToneType } from '../types/repeater';
import { isValidGmrsRepeaterFreq } from './radioTranslator';
import { getRepeaterCheckKey } from './repeaterChecks';

export interface InactiveOverrideEntry {
  key: string;
  reason: string | null;
  updatedAt: string | null;
}

export type InactiveOverrideMap = Record<string, InactiveOverrideEntry>;

export interface RepeaterFieldOverride {
  key: string;
  siteName: string | null;
  callsign: string | null;
  region: string | null;
  txTone: string | null;
  txToneType: ToneType | null;
  rxTone: string | null;
  rxToneType: ToneType | null;
  latitude: number | null;
  longitude: number | null;
  elevationFt: number | null;
  estimatedRangeMiles: number | null;
  isRxOnly: boolean | null;
  access: AccessType | null;
  notes: string | null;
  updatedAt: string | null;
}

export type RepeaterOverrideMap = Record<string, RepeaterFieldOverride>;

export interface RepeaterFieldOverrideInput {
  siteName: string;
  callsign: string;
  region: string;
  txTone: string;
  txToneType: ToneType;
  rxTone: string;
  rxToneType: ToneType;
  latitude: number | null;
  longitude: number | null;
  elevationFt: number | null;
  estimatedRangeMiles: number | null;
  isRxOnly: boolean;
  access: AccessType;
  notes: string;
}

export interface AdminSession {
  email: string;
}

const LS_INACTIVE_OVERRIDES_KEY = 'trailrepeater_inactive_overrides_v1';
const LS_FIELD_OVERRIDES_KEY = 'trailrepeater_field_overrides_v1';

function parseToneTypeOrNull(raw: unknown): ToneType | null {
  if (raw === 'CTCSS' || raw === 'DCS' || raw === 'CSQ') return raw;
  return null;
}

function parseAccessOrNull(raw: unknown): AccessType | null {
  if (raw === 'Open' || raw === 'Closed') return raw;
  return null;
}

function parseFiniteNumOrNull(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number.parseFloat(String(raw));
  return Number.isFinite(n) ? n : null;
}

export function loadCachedInactiveOverrides(): InactiveOverrideMap {
  try {
    const raw = localStorage.getItem(LS_INACTIVE_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as InactiveOverrideMap;
    }
  } catch {
    // ignore corrupted cache
  }
  return {};
}

export function saveCachedInactiveOverrides(map: InactiveOverrideMap): void {
  try {
    localStorage.setItem(LS_INACTIVE_OVERRIDES_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function loadCachedRepeaterOverrides(): RepeaterOverrideMap {
  try {
    const raw = localStorage.getItem(LS_FIELD_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as RepeaterOverrideMap;
    }
  } catch {
    // ignore corrupted cache
  }
  return {};
}

export function saveCachedRepeaterOverrides(map: RepeaterOverrideMap): void {
  try {
    localStorage.setItem(LS_FIELD_OVERRIDES_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

/**
 * Fetches the global list of inactive repeaters via the public read RPC
 * `get_inactive_repeaters` and caches it locally for offline use.
 */
export async function fetchInactiveOverridesFromSupabase(): Promise<{
  map: InactiveOverrideMap;
  fromCache: boolean;
}> {
  const cached = loadCachedInactiveOverrides();
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { map: cached, fromCache: true };
  }

  try {
    const { data, error } = await supabase.rpc('get_inactive_repeaters');
    if (error || !Array.isArray(data)) {
      return { map: cached, fromCache: true };
    }

    const nextMap: InactiveOverrideMap = {};
    for (const row of data as Array<{
      repeater_key?: string;
      reason?: string | null;
      updated_at?: string | null;
    }>) {
      if (typeof row.repeater_key === 'string' && row.repeater_key.trim()) {
        nextMap[row.repeater_key] = {
          key: row.repeater_key,
          reason: typeof row.reason === 'string' && row.reason.trim() ? row.reason.trim() : null,
          updatedAt: typeof row.updated_at === 'string' ? row.updated_at : null,
        };
      }
    }

    saveCachedInactiveOverrides(nextMap);
    return { map: nextMap, fromCache: false };
  } catch {
    return { map: cached, fromCache: true };
  }
}

/**
 * Fetches live admin-curated field overrides (tones, GPS, elevation, estimated range,
 * notes, access, site name) via `get_repeater_overrides` and caches them offline.
 */
export async function fetchRepeaterOverridesFromSupabase(): Promise<{
  map: RepeaterOverrideMap;
  fromCache: boolean;
}> {
  const cached = loadCachedRepeaterOverrides();
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { map: cached, fromCache: true };
  }

  try {
    const { data, error } = await supabase.rpc('get_repeater_overrides');
    if (error || !Array.isArray(data)) {
      return { map: cached, fromCache: true };
    }

    const nextMap: RepeaterOverrideMap = {};
    for (const row of data as Array<Record<string, unknown>>) {
      const key = typeof row.repeater_key === 'string' ? row.repeater_key.trim() : '';
      if (!key) continue;
      const lat = parseFiniteNumOrNull(row.latitude);
      const lon = parseFiniteNumOrNull(row.longitude);
      const elev = parseFiniteNumOrNull(row.elevation_ft);
      const range = parseFiniteNumOrNull(row.estimated_range_miles);

      nextMap[key] = {
        key,
        siteName: typeof row.site_name === 'string' && row.site_name.trim() ? row.site_name.trim() : null,
        callsign: typeof row.callsign === 'string' ? row.callsign.trim().toUpperCase() : null,
        region: typeof row.region === 'string' && row.region.trim() ? row.region.trim() : null,
        txTone: typeof row.tx_tone === 'string' && row.tx_tone.trim() ? row.tx_tone.trim() : null,
        txToneType: parseToneTypeOrNull(row.tx_tone_type),
        rxTone: typeof row.rx_tone === 'string' && row.rx_tone.trim() ? row.rx_tone.trim() : null,
        rxToneType: parseToneTypeOrNull(row.rx_tone_type),
        latitude: lat !== null && lon !== null ? lat : null,
        longitude: lat !== null && lon !== null ? lon : null,
        elevationFt: elev !== null ? Math.round(elev) : null,
        estimatedRangeMiles:
          range !== null && range > 0 && range <= 250 ? Math.round(range * 10) / 10 : null,
        isRxOnly: typeof row.is_rx_only === 'boolean' ? row.is_rx_only : null,
        access: parseAccessOrNull(row.access),
        notes: typeof row.notes === 'string' ? row.notes.trim() : null,
        updatedAt: typeof row.updated_at === 'string' ? row.updated_at : null,
      };
    }

    saveCachedRepeaterOverrides(nextMap);
    return { map: nextMap, fromCache: false };
  } catch {
    return { map: cached, fromCache: true };
  }
}

/**
 * Authenticates an admin using Supabase Auth (in-memory session only — never persisted
 * to localStorage) and verifies admin privilege server-side via `check_is_admin()`.
 */
export async function signInAdmin(
  email: string,
  password: string
): Promise<{ ok: true; session: AdminSession } | { ok: false; error: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    return { ok: false, error: 'Enter your admin email and password.' };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, error: 'Internet connection required for admin sign-in.' };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error || !data.user) {
      return {
        ok: false,
        error: error?.message || 'Invalid email or password.',
      };
    }

    const { data: isAdmin, error: rpcError } = await supabase.rpc('check_is_admin');
    if (rpcError) {
      await supabase.auth.signOut();
      const missingFn = /check_is_admin|function.*does not exist/i.test(rpcError.message);
      return {
        ok: false,
        error: missingFn
          ? 'Admin database migration not yet applied in Supabase (run supabase/migrations/20261209_admin_inactive_repeaters.sql).'
          : rpcError.message,
      };
    }

    if (isAdmin !== true) {
      await supabase.auth.signOut();
      return {
        ok: false,
        error: 'This account does not have admin permissions.',
      };
    }

    return {
      ok: true,
      session: { email: data.user.email || cleanEmail },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Supabase Auth.',
    };
  }
}

export async function signOutAdmin(): Promise<void> {
  try {
    await supabase.auth.signOut();
  } catch {
    // ignore sign-out network errors
  }
}

/**
 * Calls the server-enforced admin RPC `set_repeater_inactive` for shared
 * built-in ('s:...') or community ('c:...') repeaters.
 */
export async function setSharedRepeaterInactiveStatus(
  repeater: Repeater,
  isInactive: boolean,
  reason?: string
): Promise<{ ok: true; key: string } | { ok: false; error: string }> {
  const key = getRepeaterCheckKey(repeater);
  if (!key) {
    return { ok: false, error: 'This repeater is device-local only.' };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'Connect to the internet to update shared repeater status for all riders.',
    };
  }

  const cleanReason = reason?.trim() ? reason.trim().slice(0, 160) : null;

  try {
    const { error } = await supabase.rpc('set_repeater_inactive', {
      p_repeater_key: key,
      p_is_inactive: isInactive,
      p_reason: isInactive ? cleanReason : null,
    });

    if (error) {
      return { ok: false, error: error.message || 'Admin update failed.' };
    }

    return { ok: true, key };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error updating repeater status.',
    };
  }
}

/**
 * Calls the server-enforced admin RPC `upsert_repeater_override` to publish curated
 * field edits (site name, callsign, region, tones, GPS, elevation, estimated range,
 * mode, access, notes) live to all riders.
 */
export async function upsertSharedRepeaterOverride(
  repeater: Repeater,
  input: RepeaterFieldOverrideInput
): Promise<{ ok: true; override: RepeaterFieldOverride } | { ok: false; error: string }> {
  const key = getRepeaterCheckKey(repeater);
  if (!key) {
    return {
      ok: false,
      error: 'This repeater only lives on this phone. Share it to the community first to publish edits.',
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      error: 'Connect to the internet to publish repeater edits to all riders.',
    };
  }

  const cleanSiteName = input.siteName.trim().slice(0, 120) || repeater.siteName;
  const cleanCallsign = input.callsign.trim().toUpperCase().slice(0, 24);
  const cleanRegion = input.region.trim().slice(0, 100) || repeater.region;
  const cleanTxTone = input.txToneType === 'CSQ' ? 'None' : input.txTone.trim().slice(0, 16) || 'None';
  const cleanRxTone = input.rxToneType === 'CSQ' ? 'None' : input.rxTone.trim().slice(0, 16) || 'None';
  const cleanNotes = input.notes.trim().slice(0, 500);

  try {
    const { error } = await supabase.rpc('upsert_repeater_override', {
      p_repeater_key: key,
      p_site_name: cleanSiteName,
      p_callsign: cleanCallsign,
      p_region: cleanRegion,
      p_tx_tone: cleanTxTone,
      p_tx_tone_type: input.txToneType,
      p_rx_tone: cleanRxTone,
      p_rx_tone_type: input.rxToneType,
      p_latitude: input.latitude,
      p_longitude: input.longitude,
      p_elevation_ft: input.elevationFt,
      p_estimated_range_miles: input.estimatedRangeMiles,
      p_is_rx_only: input.isRxOnly,
      p_access: input.access,
      p_notes: cleanNotes,
    });

    if (error) {
      const missingFn = /upsert_repeater_override|function.*does not exist/i.test(error.message);
      return {
        ok: false,
        error: missingFn
          ? 'Live edit migration not yet applied in Supabase (run supabase/migrations/20261210_admin_repeater_overrides.sql).'
          : error.message || 'Admin update failed.',
      };
    }

    const override: RepeaterFieldOverride = {
      key,
      siteName: cleanSiteName,
      callsign: cleanCallsign,
      region: cleanRegion,
      txTone: cleanTxTone,
      txToneType: input.txToneType,
      rxTone: cleanRxTone,
      rxToneType: input.rxToneType,
      latitude: input.latitude,
      longitude: input.longitude,
      elevationFt: input.elevationFt,
      estimatedRangeMiles: input.estimatedRangeMiles,
      isRxOnly: input.isRxOnly,
      access: input.access,
      notes: cleanNotes,
      updatedAt: new Date().toISOString(),
    };

    return { ok: true, override };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error publishing repeater edit.',
    };
  }
}

/**
 * Applies any live admin override stored in Supabase on top of a built-in starter
 * or community repeater so all buddies stay in sync automatically.
 */
export function applyRepeaterFieldOverride(
  repeater: Repeater,
  overrides: RepeaterOverrideMap
): Repeater {
  const key = getRepeaterCheckKey(repeater);
  if (!key) return repeater;
  const ov = overrides[key];
  if (!ov) return repeater;

  const nextLat = ov.latitude !== null && ov.longitude !== null ? ov.latitude : repeater.latitude;
  const nextLon = ov.latitude !== null && ov.longitude !== null ? ov.longitude : repeater.longitude;
  const nextHasCoords = nextLat !== null && nextLon !== null;
  const nextIsRxOnly = ov.isRxOnly !== null ? ov.isRxOnly : Boolean(repeater.isRxOnly);
  const nextOffset = nextIsRxOnly
    ? 0
    : nextHasCoords && isValidGmrsRepeaterFreq(repeater.outputFreq) && Math.abs(repeater.offset) < 0.01
      ? 5.0
      : repeater.offset;

  return {
    ...repeater,
    siteName: ov.siteName ?? repeater.siteName,
    callsign: ov.callsign !== null ? ov.callsign : repeater.callsign,
    region: ov.region ?? repeater.region,
    txTone: ov.txTone ?? repeater.txTone,
    txToneType: ov.txToneType ?? repeater.txToneType,
    rxTone: ov.rxTone ?? repeater.rxTone,
    rxToneType: ov.rxToneType ?? repeater.rxToneType,
    latitude: nextLat,
    longitude: nextLon,
    hasCoordinates: nextHasCoords,
    elevationFt: ov.elevationFt !== null ? ov.elevationFt : repeater.elevationFt,
    estimatedRangeMiles:
      ov.estimatedRangeMiles !== null
        ? ov.estimatedRangeMiles
        : repeater.estimatedRangeMiles ?? null,
    isRxOnly: nextIsRxOnly,
    offset: nextOffset,
    access: ov.access ?? repeater.access,
    notes: ov.notes !== null ? ov.notes : repeater.notes,
    hasAdminOverride: true,
  };
}

/**
 * Resolves effective inactive status combining global Supabase admin overrides
 * (for starter/community repeaters) and local device flags (for private imports).
 */
export function resolveRepeaterInactiveInfo(
  repeater: Repeater,
  sharedOverrides: InactiveOverrideMap
): {
  isInactive: boolean;
  inactiveReason: string | null;
  inactiveUpdatedAt: string | null;
} {
  const key = getRepeaterCheckKey(repeater);
  if (key && sharedOverrides[key]) {
    return {
      isInactive: true,
      inactiveReason: sharedOverrides[key].reason,
      inactiveUpdatedAt: sharedOverrides[key].updatedAt,
    };
  }

  if (repeater.isInactive) {
    return {
      isInactive: true,
      inactiveReason: repeater.inactiveReason ?? null,
      inactiveUpdatedAt: repeater.inactiveUpdatedAt ?? null,
    };
  }

  return {
    isInactive: false,
    inactiveReason: null,
    inactiveUpdatedAt: null,
  };
}
