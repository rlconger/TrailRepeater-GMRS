import { useSyncExternalStore } from 'react';
import { supabase } from '../lib/supabase';
import type { Repeater } from '../types/repeater';
import { generateUuid, getOrCreateContributorDeviceId } from './communityService';

/**
 * "Worked" / "Not working" reports from riders.
 *
 * How it works:
 * - A tap is saved on the phone right away (outbox) and shown immediately.
 * - The outbox uploads through the Supabase function `record_repeater_check`
 *   whenever there's signal: on app open, when signal returns, every few
 *   minutes, and on "Sync Now". Each tap has its own id, so a retry after a
 *   dropped connection is never counted twice.
 * - A per-repeater summary (last worked, how many riders reported it down) is
 *   downloaded from `get_repeater_health` and kept on the phone for offline use.
 *
 * Status rules live in the database (3 riders = likely down; one "Worked"
 * clears earlier reports). The phone mirrors them for its own pending taps.
 */

export type CheckResult = 'worked' | 'not_working';
export type CheckReason = 'no_response' | 'no_access' | 'owner_down';
export type HealthStatus = 'ok' | 'reported' | 'likely_down';

export const CHECK_REASON_LABELS: Record<CheckReason, string> = {
  no_response: 'No response at all',
  no_access: "Heard it, couldn't get in",
  owner_down: 'Owner says it’s down',
};

/** Must match likely_down_after in the database function. */
export const LIKELY_DOWN_AFTER = 3;

export interface RepeaterHealth {
  key: string;
  lastWorkedAt: string | null;
  downReports: number;
  lastReportAt: string | null;
  status: HealthStatus;
  updatedAt: string | null;
}

interface QueuedCheck {
  id: string;
  key: string;
  result: CheckResult;
  reason: CheckReason | null;
  checkedAt: string;
}

/** This phone's most recent tap per repeater, so the card can say "You: worked today". */
interface MyCheck {
  result: CheckResult;
  checkedAt: string;
  uploaded: boolean;
}

interface CheckState {
  health: Record<string, RepeaterHealth>;
  mine: Record<string, MyCheck>;
  outbox: QueuedCheck[];
}

const LS_OUTBOX = 'trailrepeater_check_outbox_v1';
const LS_HEALTH = 'trailrepeater_repeater_health_v1';
const LS_MINE = 'trailrepeater_my_checks_v1';
const LS_LAST_FULL_SYNC = 'trailrepeater_health_full_sync_at_v1';
const LS_LAST_UPDATED = 'trailrepeater_health_updated_at_v1';

const FULL_SYNC_EVERY_MS = 24 * 60 * 60 * 1000;
const BACKGROUND_SYNC_EVERY_MS = 5 * 60 * 1000;
const PAGE_SIZE = 1000;

// ---------------------------------------------------------------------------
// Keys

/**
 * Stable key the database uses for a repeater, or null for repeaters that only
 * exist on this phone (e.g. a private CSV import), which can't be reported.
 * Built-in repeaters keep their built-in key even after matching a community
 * entry, so reports don't split between two keys.
 */
export function getRepeaterCheckKey(repeater: Repeater): string | null {
  if (repeater.source === 'starter' && /^[A-Za-z0-9._:-]{1,100}$/.test(repeater.id)) {
    return `s:${repeater.id}`;
  }
  if (repeater.communityId) {
    return `c:${repeater.communityId}`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Local storage

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the app keeps working from memory this session.
  }
}

let state: CheckState = {
  health: readJson<Record<string, RepeaterHealth>>(LS_HEALTH, {}),
  mine: readJson<Record<string, MyCheck>>(LS_MINE, {}),
  outbox: readJson<QueuedCheck[]>(LS_OUTBOX, []),
};

const listeners = new Set<() => void>();

function setState(next: Partial<CheckState>): void {
  state = { ...state, ...next };
  if (next.health) writeJson(LS_HEALTH, state.health);
  if (next.mine) writeJson(LS_MINE, state.mine);
  if (next.outbox) writeJson(LS_OUTBOX, state.outbox);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): CheckState {
  return state;
}

// ---------------------------------------------------------------------------
// What to show for a repeater

export interface RepeaterCheckView {
  key: string;
  health: RepeaterHealth | null; // server summary with this phone's pending taps folded in
  mine: MyCheck | null;
}

function sameUtcDay(a: string, b: string): boolean {
  return a.slice(0, 10) === b.slice(0, 10);
}

/**
 * Server summary plus this phone's own tap if it hasn't been counted yet,
 * so a tap shows up immediately, even with no signal.
 */
function effectiveHealth(key: string, s: CheckState): RepeaterHealth | null {
  const server = s.health[key] ?? null;
  const mine = s.mine[key];
  if (!mine || mine.uploaded) return server;

  const base: RepeaterHealth = server ?? {
    key,
    lastWorkedAt: null,
    downReports: 0,
    lastReportAt: null,
    status: 'ok',
    updatedAt: null,
  };

  if (mine.result === 'worked') {
    if (base.lastWorkedAt && base.lastWorkedAt >= mine.checkedAt) return base;
    return { ...base, lastWorkedAt: mine.checkedAt, downReports: 0, lastReportAt: null, status: 'ok' };
  }

  // not_working: counts only if it's newer than the last "worked".
  if (base.lastWorkedAt && base.lastWorkedAt >= mine.checkedAt) return base;
  const alreadyCounted = base.lastReportAt !== null && sameUtcDay(base.lastReportAt, mine.checkedAt);
  const downReports = alreadyCounted ? base.downReports : base.downReports + 1;
  return {
    ...base,
    downReports,
    lastReportAt: mine.checkedAt,
    status: downReports >= LIKELY_DOWN_AFTER ? 'likely_down' : 'reported',
  };
}

/** React hook: live check info for one repeater (null key → null). */
export function useRepeaterCheck(key: string | null): RepeaterCheckView | null {
  const s = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (!key) return null;
  return { key, health: effectiveHealth(key, s), mine: s.mine[key] ?? null };
}

/** React hook: a lookup of status by repeater, for sorting likely-down sites last. */
export function useHealthStatusLookup(): (repeater: Repeater) => HealthStatus {
  const s = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return (repeater: Repeater) => {
    const key = getRepeaterCheckKey(repeater);
    return (key && effectiveHealth(key, s)?.status) || 'ok';
  };
}

export function useQueuedCheckCount(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot).outbox.length;
}

/** "today", "yesterday", "5 days ago", "3 months ago". */
export function formatHowLongAgo(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  const days = Math.floor(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(then.getFullYear(), then.getMonth(), then.getDate())) /
      86_400_000
  );
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 45) return `${days} days ago`;
  const months = Math.round(days / 30);
  if (months < 18) return `${months} months ago`;
  return `${Math.round(days / 365)} years ago`;
}

// ---------------------------------------------------------------------------
// Recording a tap

export function recordRepeaterCheck(
  key: string,
  result: CheckResult,
  reason: CheckReason | null = null
): void {
  const checkedAt = new Date().toISOString();
  const item: QueuedCheck = {
    id: generateUuid(),
    key,
    result,
    reason: result === 'worked' ? null : reason,
    checkedAt,
  };
  setState({
    outbox: [...state.outbox, item],
    mine: { ...state.mine, [key]: { result, checkedAt, uploaded: false } },
  });
  void syncRepeaterChecksNow();
}

// ---------------------------------------------------------------------------
// Syncing

function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

/**
 * The database deliberately said no (bad data, limit reached, unknown
 * repeater): retrying won't help, so the tap is dropped. Everything else (no
 * signal, server busy, database update not installed yet) keeps the tap queued.
 */
function isPermanentError(error: { code?: string | null }): boolean {
  const code = error.code ?? '';
  return code === 'P0001' || /^2[23]/.test(code);
}

async function flushOutbox(): Promise<void> {
  if (state.outbox.length === 0 || !isOnline()) return;
  const deviceId = getOrCreateContributorDeviceId();

  for (const item of [...state.outbox]) {
    const { error } = await supabase.rpc('record_repeater_check', {
      p_id: item.id,
      p_repeater_key: item.key,
      p_device_id: deviceId,
      p_result: item.result,
      p_reason: item.reason,
      p_checked_at: item.checkedAt,
    });

    if (error && !isPermanentError(error)) {
      return; // probably lost signal: keep this and the rest for next time
    }
    if (error) {
      console.warn('[TrailRepeater] Check not accepted:', error.message);
    }

    const mine = state.mine[item.key];
    const isLatestTap = mine && mine.checkedAt === item.checkedAt;
    setState({
      outbox: state.outbox.filter((q) => q.id !== item.id),
      // A rejected tap is dropped from the display too.
      mine: isLatestTap
        ? error
          ? Object.fromEntries(Object.entries(state.mine).filter(([k]) => k !== item.key))
          : { ...state.mine, [item.key]: { ...mine, uploaded: true } }
        : state.mine,
    });
  }
}

interface HealthRow {
  repeater_key: string;
  last_worked_at: string | null;
  down_reports: number | null;
  last_report_at: string | null;
  status: string | null;
  updated_at: string | null;
}

function toHealth(row: HealthRow): RepeaterHealth {
  const status: HealthStatus =
    row.status === 'likely_down' || row.status === 'reported' ? row.status : 'ok';
  return {
    key: row.repeater_key,
    lastWorkedAt: row.last_worked_at,
    downReports: row.down_reports ?? 0,
    lastReportAt: row.last_report_at,
    status,
    updatedAt: row.updated_at,
  };
}

async function downloadHealth(): Promise<void> {
  if (!isOnline()) return;

  // Once a day, download everything so old reports age out; otherwise only
  // repeaters with new taps since the last download.
  const lastFull = Number(readJson<number>(LS_LAST_FULL_SYNC, 0)) || 0;
  const isFull = Date.now() - lastFull > FULL_SYNC_EVERY_MS;
  const since = isFull ? null : readJson<string | null>(LS_LAST_UPDATED, null);

  const rows: HealthRow[] = [];
  for (let page = 0; page < 100; page++) {
    const from = page * PAGE_SIZE;
    const { data, error } = await supabase
      .rpc('get_repeater_health', { p_since: since })
      .range(from, from + PAGE_SIZE - 1);
    if (error) return; // keep what we have; try again later
    const pageRows = (data ?? []) as HealthRow[];
    rows.push(...pageRows);
    if (pageRows.length < PAGE_SIZE) break;
  }

  const health = isFull ? {} : { ...state.health };
  let newest = since;
  for (const row of rows) {
    health[row.repeater_key] = toHealth(row);
    if (row.updated_at && (!newest || row.updated_at > newest)) newest = row.updated_at;
  }

  setState({ health });
  if (isFull) writeJson(LS_LAST_FULL_SYNC, Date.now());
  if (newest) writeJson(LS_LAST_UPDATED, newest);
}

let syncInFlight: Promise<void> | null = null;

/** Upload queued taps, then refresh the summaries. Safe to call any time. */
export function syncRepeaterChecksNow(): Promise<void> {
  if (!syncInFlight) {
    syncInFlight = (async () => {
      try {
        await flushOutbox();
        await downloadHealth();
      } catch (err) {
        console.warn('[TrailRepeater] Repeater check sync failed:', err);
      } finally {
        syncInFlight = null;
      }
    })();
  }
  return syncInFlight;
}

let started = false;

/** Call once when the app starts. */
export function startRepeaterCheckSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  void syncRepeaterChecksNow();
  window.addEventListener('online', () => void syncRepeaterChecksNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncRepeaterChecksNow();
  });
  window.setInterval(() => void syncRepeaterChecksNow(), BACKGROUND_SYNC_EVERY_MS);
}
