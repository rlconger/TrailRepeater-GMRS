import { supabase } from '../lib/supabase';
import type {
  CommunitySubmission,
  LeaderboardEntry,
  RawLeaderboardRow,
} from '../types/community';
import type { Repeater, ToneType } from '../types/repeater';
import { calculateDistanceMiles } from './geo';
import { buildSetupGroupKey, formatToneDisplay } from './radioTranslator';

const LS_DEVICE_ID_KEY = 'contributor_device_id';
const LS_CONTRIBUTOR_HANDLE_KEY = 'contributor_handle';
const LS_LEGACY_HANDLE_KEY = 'trailrepeater_contributor_handle_v1';
const LS_PENDING_SUBMISSIONS_KEY = 'pendingSubmissions';
const LS_LEGACY_PENDING_KEY = 'trailrepeater_pending_submissions_v1';
const LS_SUBMITTED_HISTORY_KEY = 'trailrepeater_submitted_history_v1';
const LS_CACHED_COMMUNITY_REPEATERS_KEY = 'cachedCommunityRepeaters';
const LS_CACHED_LEADERBOARD_KEY = 'cachedContributorLeaderboard';

function generateUuid(): string {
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
  const rowId = String(row.id ?? `${rawName}-${outputFreq}-${index}`);

  return {
    id: `community-${rowId}`,
    callsign: handle.slice(0, 16).toUpperCase() || 'COMMUNITY',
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
    const { data, error } = await supabase
      .from('community_repeaters')
      .select('*')
      .limit(1000);

    if (error) {
      return { repeaters: cached, fromCache: true, error: error.message };
    }

    const mapped = (data ?? [])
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

const COLUMN_FALLBACK_ALIASES: Record<string, string[]> = {
  repeater_name: ['name', 'site_name'],
  state_region: ['region', 'primary_region', 'state'],
  output_freq: ['frequency', 'output_frequency'],
  offset_mhz: ['offset', 'freq_offset'],
  tx_tone: ['tone'],
  tx_tone_type: ['tone_type'],
  submission_kind: ['kind', 'submission_type'],
  access_status: ['access'],
  elevation_ft: ['elevation'],
};

const OPTIONAL_OMITTABLE_COLUMNS = new Set([
  'tx_tone_type',
  'rx_tone_type',
  'rx_tone',
  'tone_type',
  'is_rx_only',
  'submission_kind',
  'kind',
  'submission_type',
  'access_status',
  'access',
  'offset_mhz',
  'offset',
  'freq_offset',
  'notes',
  'elevation_ft',
  'elevation',
]);

/**
 * Inserts a community submission directly into `public.community_repeaters` in Supabase.
 * Automatically adapts if minor snake_case column aliases differ in the target schema.
 */
export async function insertSubmissionToSupabase(
  submission: CommunitySubmission
): Promise<{ ok: boolean; error?: string }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, error: 'Offline' };
  }

  const deviceId = submission.contributorDeviceId || getOrCreateContributorDeviceId();

  const payload: Record<string, unknown> = {
    contributor_device_id: deviceId,
    contributor_handle: submission.contributorHandle,
    repeater_name: submission.repeaterName,
    state_region: submission.stateRegion,
    output_freq: submission.outputFreq,
    offset_mhz: submission.accessStatus === 'rx-only' ? 0 : submission.offset,
    tx_tone: submission.txTone,
    tx_tone_type: submission.txToneType,
    rx_tone: submission.rxTone,
    rx_tone_type: submission.rxToneType,
    latitude: submission.latitude,
    longitude: submission.longitude,
    elevation_ft: submission.elevationFt,
    access_status: submission.accessStatus,
    is_rx_only: submission.accessStatus === 'rx-only',
    notes: submission.notes ?? null,
    submission_kind: submission.kind,
  };

  const triedAliases = new Set<string>();

  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      const { error } = await supabase.from('community_repeaters').insert(payload);

      if (!error) {
        return { ok: true };
      }

      // If PostgREST reports a specific unknown column (PGRST204), try known alias or drop optional field
      const missingColMatch =
        error.code === 'PGRST204'
          ? error.message.match(/Could not find the '([^']+)' column/i)
          : null;

      if (missingColMatch && missingColMatch[1]) {
        const missingCol = missingColMatch[1];
        if (missingCol in payload) {
          const val = payload[missingCol];
          delete payload[missingCol];

          const aliases = COLUMN_FALLBACK_ALIASES[missingCol] ?? [];
          const nextAlias = aliases.find((a) => !triedAliases.has(a) && !(a in payload));
          if (nextAlias) {
            triedAliases.add(nextAlias);
            payload[nextAlias] = val;
            continue;
          }

          if (OPTIONAL_OMITTABLE_COLUMNS.has(missingCol)) {
            continue;
          }
        }
      }

      return { ok: false, error: error.message };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network error submitting to Supabase',
      };
    }
  }

  return { ok: false, error: 'Unable to match community_repeaters schema' };
}

/**
 * Attempts to flush all locally queued offline submissions to Supabase.
 * Successfully uploaded rows are removed from the queue; failures remain queued safely.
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
    return { synced: [], remaining: pending, lastError: 'Offline' };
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
      // Enrich local entry if it was missing GPS and community entry supplies coordinates
      if (!existing.hasCoordinates && incoming.hasCoordinates) {
        merged[existingIdx] = {
          ...existing,
          latitude: incoming.latitude,
          longitude: incoming.longitude,
          elevationFt: incoming.elevationFt ?? existing.elevationFt,
          hasCoordinates: true,
          coordsAutoMatched: false,
        };
      }
    } else {
      merged.push(incoming);
    }
  }

  return merged;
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
