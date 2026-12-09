import { supabase } from '../lib/supabase';
import type {
  CommunitySubmission,
  DuplicateMatchCandidate,
  LeaderboardEntry,
  RawLeaderboardRow,
  VerifyRepeaterResult,
} from '../types/community';
import type { Repeater, ToneType } from '../types/repeater';
import { calculateDistanceMiles } from './geo';
import {
  buildSetupGroupKey,
  formatToneDisplay,
  normalizeToneFilterKey,
} from './radioTranslator';

const LS_DEVICE_ID_KEY = 'contributor_device_id';
const LS_CONTRIBUTOR_HANDLE_KEY = 'contributor_handle';
const LS_LEGACY_HANDLE_KEY = 'trailrepeater_contributor_handle_v1';
const LS_PENDING_SUBMISSIONS_KEY = 'pendingSubmissions';
const LS_LEGACY_PENDING_KEY = 'trailrepeater_pending_submissions_v1';
const LS_SUBMITTED_HISTORY_KEY = 'trailrepeater_submitted_history_v1';
const LS_CACHED_COMMUNITY_REPEATERS_KEY = 'cachedCommunityRepeaters';
const LS_CACHED_LEADERBOARD_KEY = 'cachedContributorLeaderboard';
const LS_LOCAL_VERIFICATIONS_KEY = 'trailrepeater_local_verifications_v1';

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Generates and persists a random anonymous device UUID in localStorage
 * so contributors never need to create an account or password.
 */
export function getOrCreateContributorDeviceId(): string {
  try {
    const existing = localStorage.getItem(LS_DEVICE_ID_KEY)?.trim();
    if (existing) return existing;
    const created = generateUuid();
    localStorage.setItem(LS_DEVICE_ID_KEY, created);
    return created;
  } catch {
    return generateUuid();
  }
}

export function loadContributorHandle(): string {
  try {
    const current = localStorage.getItem(LS_CONTRIBUTOR_HANDLE_KEY)?.trim();
    if (current) return current;
    const legacy = localStorage.getItem(LS_LEGACY_HANDLE_KEY)?.trim();
    if (legacy) {
      localStorage.setItem(LS_CONTRIBUTOR_HANDLE_KEY, legacy);
      return legacy;
    }
    return '';
  } catch {
    return '';
  }
}

export function saveContributorHandle(handle: string): void {
  try {
    const cleaned = handle.trim();
    localStorage.setItem(LS_CONTRIBUTOR_HANDLE_KEY, cleaned);
  } catch {
    // ignore storage errors
  }
}

export function loadPendingSubmissions(): CommunitySubmission[] {
  try {
    const raw =
      localStorage.getItem(LS_PENDING_SUBMISSIONS_KEY) ??
      localStorage.getItem(LS_LEGACY_PENDING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const deviceId = getOrCreateContributorDeviceId();
    return (parsed as Partial<CommunitySubmission>[]).map((item) => ({
      ...(item as CommunitySubmission),
      contributorDeviceId: item.contributorDeviceId || deviceId,
    }));
  } catch {
    return [];
  }
}

export function savePendingSubmissions(items: CommunitySubmission[]): void {
  try {
    localStorage.setItem(LS_PENDING_SUBMISSIONS_KEY, JSON.stringify(items));
    localStorage.removeItem(LS_LEGACY_PENDING_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadSubmittedHistory(): CommunitySubmission[] {
  try {
    const raw = localStorage.getItem(LS_SUBMITTED_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CommunitySubmission[]) : [];
  } catch {
    return [];
  }
}

export function saveSubmittedHistory(items: CommunitySubmission[]): void {
  try {
    localStorage.setItem(LS_SUBMITTED_HISTORY_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function loadCachedCommunityRepeaters(): Repeater[] {
  try {
    const raw = localStorage.getItem(LS_CACHED_COMMUNITY_REPEATERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Repeater[]) : [];
  } catch {
    return [];
  }
}

export function saveCachedCommunityRepeaters(repeaters: Repeater[]): void {
  try {
    localStorage.setItem(LS_CACHED_COMMUNITY_REPEATERS_KEY, JSON.stringify(repeaters));
  } catch {
    // ignore storage errors
  }
}

export function loadCachedLeaderboardRows(): RawLeaderboardRow[] {
  try {
    const raw = localStorage.getItem(LS_CACHED_LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RawLeaderboardRow[]) : [];
  } catch {
    return [];
  }
}

export function saveCachedLeaderboardRows(rows: RawLeaderboardRow[]): void {
  try {
    localStorage.setItem(LS_CACHED_LEADERBOARD_KEY, JSON.stringify(rows));
  } catch {
    // ignore storage errors
  }
}

function parseToneType(rawType: unknown, toneValue: string): ToneType {
  if (!toneValue || toneValue.toLowerCase() === 'none' || toneValue.toLowerCase() === 'csq') {
    return 'CSQ';
  }
  const normalized = String(rawType ?? '').trim().toUpperCase();
  if (normalized === 'DCS' || normalized === 'DTCS') return 'DCS';
  if (normalized === 'CSQ' || normalized === 'NONE') return 'CSQ';
  if (normalized === 'CTCSS' || normalized === 'PL' || normalized === 'TONE') return 'CTCSS';
  if (/^D?\d{3}[NR]?$/i.test(toneValue.trim())) return 'DCS';
  return 'CTCSS';
}

function parseNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = typeof val === 'number' ? val : Number.parseFloat(String(val));
  return Number.isFinite(num) ? num : null;
}

/**
 * Maps a row returned from Supabase `public.community_repeaters` into our app's `Repeater` model.
 * Tolerates common snake_case column name variations safely.
 */
export function mapSupabaseRowToRepeater(row: Record<string, unknown>, index: number): Repeater | null {
  const outputFreq = parseNullableNumber(
    row.output_freq ?? row.frequency ?? row.output_frequency ?? row.rx_freq
  );
  if (outputFreq === null || outputFreq < 100 || outputFreq > 999) {
    return null;
  }

  const rawName = String(
    row.repeater_name ?? row.name ?? row.site_name ?? row.title ?? ''
  ).trim();
  if (!rawName) return null;

  const rawRegion = String(
    row.state_region ?? row.region ?? row.primary_region ?? row.state ?? 'Community'
  ).trim();

  const rawAccess = String(row.access_status ?? row.access ?? 'open').trim().toLowerCase();
  const isRxOnly =
    Boolean(row.is_rx_only) ||
    rawAccess === 'rx-only' ||
    rawAccess === 'rx_only' ||
    rawAccess === 'rx only' ||
    rawAccess === 'listen-only';

  const rawOffset = parseNullableNumber(row.offset_mhz ?? row.freq_offset ?? row.offset);
  const offset = isRxOnly ? 0 : rawOffset !== null ? rawOffset : 5.0;

  const rawTxTone = String(row.tx_tone ?? row.tone ?? row.ctcss ?? 'None').trim() || 'None';
  const rawRxTone = String(row.rx_tone ?? rawTxTone).trim() || 'None';
  const txToneType = parseToneType(row.tx_tone_type ?? row.tone_type, rawTxTone);
  const rxToneType = parseToneType(row.rx_tone_type ?? row.tone_type, rawRxTone);

  const latitude = parseNullableNumber(row.latitude ?? row.lat);
  const longitude = parseNullableNumber(row.longitude ?? row.lon ?? row.lng);
  const elevationFt = parseNullableNumber(row.elevation_ft ?? row.elevation);
  const hasCoordinates = latitude !== null && longitude !== null;

  const handle = String(row.contributor_handle ?? row.callsign ?? 'COMMUNITY').trim();
  const rawDbId =
    row.id !== undefined && row.id !== null && String(row.id).trim() !== ''
      ? String(row.id).trim()
      : undefined;
  const rowId = rawDbId ?? `${rawName}-${outputFreq}-${index}`;
  const verifiedRaw = parseNullableNumber(row.verified_count);
  const verifiedCount = verifiedRaw !== null ? Math.max(0, Math.round(verifiedRaw)) : undefined;

  return {
    id: `community-${rowId}`,
    communityId: rawDbId,
    verifiedCount,
    callsign: String(row.callsign ?? handle).slice(0, 16).toUpperCase() || 'COMMUNITY',
    siteName: rawName,
    region: rawRegion || 'Community',
    outputFreq: Number(outputFreq.toFixed(4)),
    offset: Number(offset.toFixed(2)),
    txTone: txToneType === 'CSQ' ? 'None' : rawTxTone,
    txToneType,
    rxTone: rxToneType === 'CSQ' ? 'None' : rawRxTone,
    rxToneType,
    latitude,
    longitude,
    elevationFt: elevationFt !== null ? Math.round(elevationFt) : null,
    hasCoordinates,
    isMobileChannel: false,
    isRxOnly,
    access: rawAccess === 'closed' ? 'Closed' : 'Open',
    notes:
      typeof row.notes === 'string' && row.notes.trim()
        ? row.notes.trim()
        : `Community submission by ${handle || 'Trail Contributor'}.`,
    source: 'community',
  };
}

export async function fetchCommunityRepeatersFromSupabase(): Promise<{
  repeaters: Repeater[];
  fromCache: boolean;
  error?: string;
}> {
  const cached = loadCachedCommunityRepeaters();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { repeaters: cached, fromCache: true };
  }

  try {
    // Supabase returns at most 1,000 rows per request, so load the table in
    // pages until a short page comes back. Ordering by created_at + id keeps the
    // pages stable while new submissions arrive.
    const PAGE_SIZE = 1000;
    const MAX_PAGES = 100; // safety stop at 100,000 repeaters
    const rows: Record<string, unknown>[] = [];

    for (let page = 0; page < MAX_PAGES; page++) {
      const from = page * PAGE_SIZE;
      const { data, error } = await supabase
        .from('community_repeaters')
        .select('*')
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (error) {
        return { repeaters: cached, fromCache: true, error: error.message };
      }

      const pageRows = (data ?? []) as Record<string, unknown>[];
      rows.push(...pageRows);
      if (pageRows.length < PAGE_SIZE) break;
    }

    const mapped = rows
      .map((row, idx) => mapSupabaseRowToRepeater(row as Record<string, unknown>, idx))
      .filter((r): r is Repeater => r !== null);

    saveCachedCommunityRepeaters(mapped);
    return { repeaters: mapped, fromCache: false };
  } catch (err) {
    return {
      repeaters: cached,
      fromCache: true,
      error: err instanceof Error ? err.message : 'Network error loading community repeaters',
    };
  }
}

function sanitizeFloat(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  const cleaned = String(val)
    .replace(/mhz|°|deg|,|\s+/gi, '')
    .trim();
  if (!cleaned) return null;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

function sanitizeInt(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.round(val) : null;
  }
  const cleaned = String(val)
    .replace(/ft|feet|,|\s+/gi, '')
    .trim();
  if (!cleaned) return null;
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) ? num : null;
}

function formatSupabaseError(error: {
  message?: string | null;
  details?: string | null;
  hint?: string | null;
  code?: string | null;
}): string {
  const parts: string[] = [];
  if (error.message) parts.push(error.message);
  if (error.details) parts.push(`Details: ${error.details}`);
  if (error.hint) parts.push(`Hint: ${error.hint}`);
  const combined = parts.join(' — ');
  if (combined && error.code) {
    return `${combined} (Code: ${error.code})`;
  }
  return combined || 'Unknown Supabase error';
}

/**
 * Sends a community submission to Supabase through the `submit_community_repeater` function,
 * sanitizing all numeric fields and matching the exact table schema.
 */
export async function insertSubmissionToSupabase(
  submission: CommunitySubmission
): Promise<{ ok: boolean; error?: string }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, error: 'Device is offline. Connect to the internet and tap Sync Now.' };
  }

  const deviceId = submission.contributorDeviceId || getOrCreateContributorDeviceId();
  const isRxOnly = submission.accessStatus === 'rx-only';

  const frequency = sanitizeFloat(submission.outputFreq);
  if (frequency === null) {
    return { ok: false, error: 'Invalid frequency value — must be a numeric MHz value (e.g. 462.675).' };
  }

  const offsetMhz = isRxOnly ? 0 : sanitizeFloat(submission.offset) ?? 5.0;
  const latitude = sanitizeFloat(submission.latitude);
  const longitude = sanitizeFloat(submission.longitude);
  const elevationFt = sanitizeInt(submission.elevationFt);

  const cleanedHandle = String(submission.contributorHandle ?? '').trim();
  const cleanedCallsign = String(submission.callsign ?? cleanedHandle)
    .trim()
    .toUpperCase();

  const txTone =
    submission.txToneType === 'CSQ' || !String(submission.txTone ?? '').trim()
      ? 'None'
      : String(submission.txTone).trim();
  const rxTone =
    submission.rxToneType === 'CSQ' || !String(submission.rxTone ?? '').trim()
      ? 'None'
      : String(submission.rxTone).trim();

  const payload: Record<string, unknown> = {
    contributor_handle: cleanedHandle,
    contributor_device_id: deviceId,
    name: String(submission.repeaterName ?? '').trim(),
    callsign: cleanedCallsign || null,
    state_region: String(submission.stateRegion ?? '').trim(),
    frequency,
    offset_mhz: offsetMhz,
    tx_tone: txTone,
    rx_tone: rxTone,
    latitude,
    longitude,
    elevation_ft: elevationFt,
    is_rx_only: isRxOnly,
  };

  // Only 'pending' (hold for review) is honored by the server; it decides
  // everything else itself.
  if (submission.status === 'pending') {
    payload.status = 'pending';
  }

  try {
    // Submissions go through a database function that checks the values,
    // rate-limits each device and sets the status. Direct inserts into the
    // table are no longer allowed from the app.
    const { error } = await supabase.rpc('submit_community_repeater', { payload });

    if (!error) {
      return { ok: true };
    }

    return { ok: false, error: formatSupabaseError(error) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error submitting to Supabase',
    };
  }
}

/**
 * Attempts to flush all locally queued offline submissions to Supabase.
 * Successfully uploaded rows are removed from the queue; failures remain queued
 * and return the exact Supabase error message for on-screen diagnostics.
 */
export async function flushPendingSubmissionsToSupabase(
  pending: CommunitySubmission[]
): Promise<{
  synced: CommunitySubmission[];
  remaining: CommunitySubmission[];
  lastError?: string;
}> {
  if (pending.length === 0) {
    return { synced: [], remaining: [] };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      synced: [],
      remaining: pending,
      lastError: 'Device is offline. Connect to the internet and tap Sync Now.',
    };
  }

  const synced: CommunitySubmission[] = [];
  const remaining: CommunitySubmission[] = [];
  let lastError: string | undefined;

  for (const item of pending) {
    const res = await insertSubmissionToSupabase(item);
    if (res.ok) {
      synced.push({ ...item, syncStatus: 'synced' });
    } else {
      lastError = res.error;
      remaining.push(item);
    }
  }

  return { synced, remaining, lastError };
}

export function mapRawLeaderboardToEntries(
  rows: RawLeaderboardRow[],
  currentHandle: string
): LeaderboardEntry[] {
  const cleanedHandle = currentHandle.trim().toLowerCase();
  const sorted = [...rows].sort((a, b) => (b.total_submissions || 0) - (a.total_submissions || 0));

  return sorted.map((row, idx) => {
    const handle = String(row.handle ?? '').trim() || 'Anonymous';
    return {
      id: `lb-${handle.toLowerCase()}-${idx}`,
      rank: idx + 1,
      handle,
      primaryRegion: String(row.primary_region ?? '').trim() || 'Western US',
      totalSubmissions: Number(row.total_submissions) || 0,
      isCurrentUser: Boolean(cleanedHandle) && handle.toLowerCase() === cleanedHandle,
    };
  });
}

export function loadCachedLeaderboardEntries(currentHandle: string): LeaderboardEntry[] {
  return mapRawLeaderboardToEntries(loadCachedLeaderboardRows(), currentHandle);
}

/**
 * Queries live `public.contributor_leaderboard` from Supabase and caches it in localStorage
 * so the leaderboard remains viewable 100% offline.
 */
export async function fetchContributorLeaderboardFromSupabase(currentHandle: string): Promise<{
  entries: LeaderboardEntry[];
  fromCache: boolean;
  error?: string;
}> {
  const cachedEntries = loadCachedLeaderboardEntries(currentHandle);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { entries: cachedEntries, fromCache: true };
  }

  try {
    const { data, error } = await supabase
      .from('contributor_leaderboard')
      .select('handle, primary_region, total_submissions')
      .order('total_submissions', { ascending: false })
      .limit(50);

    if (error) {
      return { entries: cachedEntries, fromCache: true, error: error.message };
    }

    const rawRows: RawLeaderboardRow[] = (data ?? []).map((r) => ({
      handle: String((r as Record<string, unknown>).handle ?? '').trim(),
      primary_region:
        (r as Record<string, unknown>).primary_region !== null &&
        (r as Record<string, unknown>).primary_region !== undefined
          ? String((r as Record<string, unknown>).primary_region)
          : null,
      total_submissions: Number((r as Record<string, unknown>).total_submissions) || 0,
    }));

    saveCachedLeaderboardRows(rawRows);
    return {
      entries: mapRawLeaderboardToEntries(rawRows, currentHandle),
      fromCache: false,
    };
  } catch (err) {
    return {
      entries: cachedEntries,
      fromCache: true,
      error: err instanceof Error ? err.message : 'Network error loading leaderboard',
    };
  }
}

function normalizeSiteKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Merges cached/live community repeaters with built-in starter packs and imported CSV channels,
 * deduplicating identical frequency + tone + site setups cleanly.
 */
export function mergeCommunityRepeaters(
  localRepeaters: Repeater[],
  communityRepeaters: Repeater[]
): Repeater[] {
  if (communityRepeaters.length === 0) return localRepeaters;

  const merged = [...localRepeaters];

  for (const incoming of communityRepeaters) {
    const incomingSetup = buildSetupGroupKey(incoming);
    const incomingNameKey = normalizeSiteKey(incoming.siteName);

    const existingIdx = merged.findIndex((existing) => {
      if (existing.id === incoming.id) return true;
      if (buildSetupGroupKey(existing) !== incomingSetup) return false;

      const existingNameKey = normalizeSiteKey(existing.siteName);
      if (existingNameKey === incomingNameKey) return true;

      // Deduplicate identical frequency + tone setups within 1.5 miles
      if (
        existing.latitude !== null &&
        existing.longitude !== null &&
        incoming.latitude !== null &&
        incoming.longitude !== null
      ) {
        const dist = calculateDistanceMiles(
          existing.latitude,
          existing.longitude,
          incoming.latitude,
          incoming.longitude
        );
        if (dist < 1.5) return true;
      }

      // If either entry lacks GPS coordinates on the exact same freq+tone setup, avoid duplicates
      if (!existing.hasCoordinates && !incoming.hasCoordinates) return true;

      return false;
    });

    if (existingIdx !== -1) {
      const existing = merged[existingIdx];
      const mergedVerifiedCount = Math.max(
        existing.verifiedCount ?? 0,
        incoming.verifiedCount ?? 0
      );
      merged[existingIdx] = {
        ...existing,
        communityId: existing.communityId ?? incoming.communityId,
        verifiedCount: mergedVerifiedCount > 0 ? mergedVerifiedCount : existing.verifiedCount,
        // Enrich local entry if it was missing GPS and community entry supplies coordinates
        latitude: !existing.hasCoordinates && incoming.hasCoordinates ? incoming.latitude : existing.latitude,
        longitude: !existing.hasCoordinates && incoming.hasCoordinates ? incoming.longitude : existing.longitude,
        elevationFt:
          !existing.hasCoordinates && incoming.hasCoordinates
            ? incoming.elevationFt ?? existing.elevationFt
            : existing.elevationFt,
        estimatedRangeMiles:
          existing.estimatedRangeMiles ?? incoming.estimatedRangeMiles ?? null,
        isInactive: existing.isInactive ?? incoming.isInactive,
        inactiveReason: existing.inactiveReason ?? incoming.inactiveReason,
        inactiveUpdatedAt: existing.inactiveUpdatedAt ?? incoming.inactiveUpdatedAt,
        hasCoordinates: existing.hasCoordinates || incoming.hasCoordinates,
        coordsAutoMatched:
          !existing.hasCoordinates && incoming.hasCoordinates ? false : existing.coordsAutoMatched,
      };
    } else {
      merged.push(incoming);
    }
  }

  return merged;
}

/**
 * Strips common mountain/repeater filler tokens ("Mt.", "Mtn", "Mount", "Peak", "Repeater", "RPTR")
 * so typos like "Mt. Potisi" and "Mount Potosi" compare directly via Levenshtein distance.
 */
export function normalizeRepeaterNameForFuzzy(name: string): string {
  const stripped = name
    .toLowerCase()
    .replace(/\b(mt\.?|mtn\.?|mount|peak|repeater|rptr)\b/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');

  if (stripped.length >= 2) {
    return stripped;
  }

  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    const chA = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = chA === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) {
      prev[j] = curr[j];
    }
  }

  return prev[b.length];
}

/**
 * Detects potential duplicate or misspelled repeaters before inserting into Supabase:
 * 1. Physical + RF Match: Same frequency + same TX tone/DTCS + within 2.0 miles (regardless of name).
 * 2. Fuzzy Name + Frequency Match: Same frequency + normalized names within Levenshtein distance <= 2
 *    within 15 miles (or when GPS is omitted on either side).
 */
export function findDuplicateRepeaterMatch(
  draft: {
    repeaterName: string;
    outputFreq: number;
    txTone: string;
    txToneType: ToneType;
    latitude: number | null;
    longitude: number | null;
  },
  existingRepeaters: Repeater[]
): DuplicateMatchCandidate | null {
  const draftToneKey = normalizeToneFilterKey(draft.txTone, draft.txToneType);
  const draftNormName = normalizeRepeaterNameForFuzzy(draft.repeaterName);
  const seenIds = new Set<string>();
  const matches: DuplicateMatchCandidate[] = [];

  for (const existing of existingRepeaters) {
    if (seenIds.has(existing.id)) continue;
    seenIds.add(existing.id);

    if (Math.abs(existing.outputFreq - draft.outputFreq) >= 0.0015) {
      continue;
    }

    const distanceMiles =
      draft.latitude !== null &&
      draft.longitude !== null &&
      existing.hasCoordinates &&
      existing.latitude !== null &&
      existing.longitude !== null
        ? calculateDistanceMiles(
            draft.latitude,
            draft.longitude,
            existing.latitude,
            existing.longitude
          )
        : null;

    const existingToneKey = normalizeToneFilterKey(existing.txTone, existing.txToneType);
    const sameTxTone = draftToneKey === existingToneKey;

    // 1. Physical + RF Match (within 2.0 miles, same freq & TX tone, regardless of name spelling)
    if (sameTxTone && distanceMiles !== null && distanceMiles <= 2.0) {
      matches.push({
        repeater: existing,
        matchType: 'physical-rf',
        distanceMiles,
        editDistance: null,
        reason: `Same frequency & TX tone within ${distanceMiles < 0.1 ? '<0.1' : distanceMiles.toFixed(1)} mi`,
      });
      continue;
    }

    // 2. Fuzzy Name + Frequency Match (Levenshtein <= 2 within 15 miles)
    const existingNormName = normalizeRepeaterNameForFuzzy(existing.siteName);
    if (draftNormName.length >= 2 && existingNormName.length >= 2) {
      const editDistance = levenshteinDistance(draftNormName, existingNormName);
      const minLen = Math.min(draftNormName.length, existingNormName.length);
      // Allow up to 2 character edits for normal names (4+ chars), and prevent 2-char unrelated codes colliding
      const maxAllowedEdits = minLen >= 4 ? 2 : minLen === 3 ? 1 : 0;

      if (editDistance <= maxAllowedEdits && (distanceMiles === null || distanceMiles <= 15.0)) {
        matches.push({
          repeater: existing,
          matchType: 'fuzzy-name',
          distanceMiles,
          editDistance,
          reason:
            editDistance === 0
              ? 'Matching repeater name on the same frequency'
              : `Very similar name (${editDistance} ${editDistance === 1 ? 'character' : 'characters'} apart) on the same frequency`,
        });
      }
    }
  }

  if (matches.length === 0) return null;

  matches.sort((a, b) => {
    // Prefer Physical + RF matches first
    if (a.matchType !== b.matchType) {
      return a.matchType === 'physical-rf' ? -1 : 1;
    }
    // Prefer community repeaters when tied so RPC verification increments live DB count
    const aIsCommunity = Boolean(a.repeater.communityId);
    const bIsCommunity = Boolean(b.repeater.communityId);
    if (aIsCommunity !== bIsCommunity && a.distanceMiles === b.distanceMiles) {
      return aIsCommunity ? -1 : 1;
    }
    const distA = a.distanceMiles ?? 9999;
    const distB = b.distanceMiles ?? 9999;
    if (Math.abs(distA - distB) > 0.05) {
      return distA - distB;
    }
    return (a.editDistance ?? 0) - (b.editDistance ?? 0);
  });

  return matches[0];
}

export function loadLocalVerificationCounts(): Record<string, number> {
  try {
    const raw = localStorage.getItem(LS_LOCAL_VERIFICATIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, number>;
    }
    return {};
  } catch {
    return {};
  }
}

export function recordLocalVerification(repeaterId: string, baseCount = 1): Record<string, number> {
  const current = loadLocalVerificationCounts();
  const nextCount = Math.max(current[repeaterId] ?? baseCount, baseCount) + 1;
  const updated = { ...current, [repeaterId]: nextCount };
  try {
    localStorage.setItem(LS_LOCAL_VERIFICATIONS_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
  return updated;
}

export function applyLocalVerifications(
  repeaters: Repeater[],
  localCounts: Record<string, number>
): Repeater[] {
  if (Object.keys(localCounts).length === 0) return repeaters;
  return repeaters.map((r) => {
    const localCount = localCounts[r.id];
    if (!localCount) return r;
    const mergedCount = Math.max(r.verifiedCount ?? 0, localCount);
    return mergedCount !== r.verifiedCount ? { ...r, verifiedCount: mergedCount } : r;
  });
}

/**
 * Confirms an existing repeater is active instead of inserting a duplicate.
 * Calls Supabase RPC `verify_community_repeater(id)` for community repeaters,
 * or logs a local verification for built-in/offline repeaters.
 */
export async function verifyExistingRepeater(
  repeater: Repeater
): Promise<VerifyRepeaterResult> {
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

  if (repeater.communityId && isOnline) {
    const targetId = repeater.communityId;
    const paramCandidates: Record<string, unknown>[] = [
      { id: targetId },
      { repeater_id: targetId },
      { p_id: targetId },
    ];

    let lastError: string | undefined;

    for (const args of paramCandidates) {
      try {
        const { error } = await supabase.rpc('verify_community_repeater', args);
        if (!error) {
          const updatedLocal = recordLocalVerification(
            repeater.id,
            Math.max(1, repeater.verifiedCount ?? 1)
          );
          return {
            ok: true,
            source: 'supabase-rpc',
            verifiedCount: updatedLocal[repeater.id],
          };
        }

        // Only try alternate parameter names if PostgREST says signature mismatch (PGRST202)
        if (error.code === 'PGRST202') {
          lastError = formatSupabaseError(error);
          continue;
        }

        return {
          ok: false,
          source: 'supabase-rpc',
          errorMessage: formatSupabaseError(error),
        };
      } catch (err) {
        return {
          ok: false,
          source: 'supabase-rpc',
          errorMessage: err instanceof Error ? err.message : 'Network error verifying repeater',
        };
      }
    }

    return {
      ok: false,
      source: 'supabase-rpc',
      errorMessage: lastError ?? 'Could not invoke verify_community_repeater RPC',
    };
  }

  // Built-in starter repeater or offline: record local on-air verification
  const updatedLocal = recordLocalVerification(
    repeater.id,
    Math.max(1, repeater.verifiedCount ?? 1)
  );
  return {
    ok: true,
    source: 'local',
    verifiedCount: updatedLocal[repeater.id],
  };
}

/**
 * Formats a human-readable + JSON payload for clipboard copy, email, or GitHub fallback.
 */
export function formatSubmissionPayload(submissions: CommunitySubmission[]): string {
  const header =
    submissions.length === 1
      ? `TrailRepeater GMRS Community Submission (${submissions[0].kind === 'gps-fix' ? 'GPS Fix' : 'New Repeater'})`
      : `TrailRepeater GMRS Community Batch Submission (${submissions.length} items)`;

  const readableLines = submissions.map((s, idx) => {
    const toneStr = formatToneDisplay(s.txTone, s.txToneType);
    const rxToneStr = formatToneDisplay(s.rxTone, s.rxToneType);
    const toneLine = toneStr === rxToneStr ? toneStr : `TX ${toneStr} / RX ${rxToneStr}`;
    const coords =
      s.latitude !== null && s.longitude !== null
        ? `${s.latitude.toFixed(5)}, ${s.longitude.toFixed(5)}`
        : 'Not provided';
    const elev = s.elevationFt !== null ? `${s.elevationFt.toLocaleString()} ft` : 'Unknown';

    return [
      `${idx + 1}. ${s.repeaterName} (${s.stateRegion})`,
      `   Type: ${s.kind === 'gps-fix' ? 'GPS Coordinate / Site Fix' : 'New Repeater'}`,
      `   Contributor: ${s.contributorHandle || 'Anonymous'}`,
      `   Frequency: ${s.outputFreq.toFixed(4)} MHz (${s.accessStatus === 'rx-only' ? 'RX Only / Duplex Off' : `+${s.offset.toFixed(1)} MHz`})`,
      `   Tone: ${toneLine}`,
      `   GPS: ${coords} · Elev: ${elev}`,
      `   Access: ${s.accessStatus === 'rx-only' ? 'RX Only (Listen Only)' : 'Open (TX / RX)'}`,
      s.notes ? `   Notes: ${s.notes}` : null,
    ]
      .filter(Boolean)
      .join('\n');
  });

  const jsonBlock = JSON.stringify(
    {
      schema: 'trailrepeater-community-submission-v1',
      exportedAt: new Date().toISOString(),
      submissions,
    },
    null,
    2
  );

  return `${header}\n\n${readableLines.join('\n\n')}\n\n--- JSON Payload (for Database Sync) ---\n${jsonBlock}`;
}

export function buildSubmissionMailtoHref(submissions: CommunitySubmission[]): string {
  const subject =
    submissions.length === 1
      ? `[TrailRepeater GMRS] ${submissions[0].kind === 'gps-fix' ? 'GPS Fix' : 'New Repeater'}: ${submissions[0].repeaterName} (${submissions[0].stateRegion})`
      : `[TrailRepeater GMRS] ${submissions.length} Community Repeater Submissions`;

  const body = formatSubmissionPayload(submissions);
  return `mailto:submissions@trailrepeater.app?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildGitHubIssueHref(submissions: CommunitySubmission[]): string {
  const title =
    submissions.length === 1
      ? `${submissions[0].kind === 'gps-fix' ? '[GPS Fix]' : '[New Repeater]'} ${submissions[0].repeaterName} (${submissions[0].stateRegion})`
      : `[Community Batch] ${submissions.length} GMRS Repeater Submissions`;
  const body = formatSubmissionPayload(submissions);
  return `https://github.com/trailrepeater-gmrs/repeater-directory/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}
