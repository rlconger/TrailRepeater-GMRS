import { supabase } from '../lib/supabase';
import type { Repeater } from '../types/repeater';
import { getRepeaterCheckKey } from './repeaterChecks';

export interface InactiveOverrideEntry {
  key: string;
  reason: string | null;
  updatedAt: string | null;
}

export type InactiveOverrideMap = Record<string, InactiveOverrideEntry>;

export interface AdminSession {
  email: string;
}

const LS_INACTIVE_OVERRIDES_KEY = 'trailrepeater_inactive_overrides_v1';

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
