import { lookupCorridorCoordinates } from '../data/corridorSites';
import {
  DEFAULT_ENABLED_PACKS,
  getRepeatersForPacks,
  inferPackIdFromRepeaterId,
  REGIONAL_PACKS_VERSION,
  WESTERN_US_PACKS,
} from '../data/regionalPacks';
import type {
  ChannelLabelMode,
  RegionalPackId,
  Repeater,
  RigActivityMode,
  ThemeMode,
} from '../types/repeater';
import { isGenericBaseChannelEntry } from './csvParser';

const DB_NAME = 'trailrepeater_gmrs_db';
const DB_VERSION = 1;
const STORE_NAME = 'repeaters';
const LS_REPEATERS_KEY = 'trailrepeater_repeaters_v1';
const LS_DB_INIT_KEY = 'trailrepeater_db_init_v2';
const LS_PACK_VERSION_KEY = 'trailrepeater_packs_version_v1';
const LS_PREFS_KEY = 'trailrepeater_prefs_v2';
const LS_PREFS_LEGACY_KEY = 'trailrepeater_prefs_v1';
const LS_DELETED_KEY = 'trailrepeater_recently_deleted_v1';

export interface UserPreferences {
  channelLabelMode: ChannelLabelMode;
  themeMode: ThemeMode;
  rigActivityMode: RigActivityMode;
  locationPresetId: string; // preset id or 'live-gps'
  showClosed: boolean;
  maxRangeMiles: number; // Max radius in miles for "In Range Only" mode (default 60)
  enabledPacks: RegionalPackId[];
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  channelLabelMode: 'both',
  themeMode: 'auto',
  rigActivityMode: 'mobile',
  locationPresetId: 'st-george',
  showClosed: false,
  maxRangeMiles: 60,
  enabledPacks: [...DEFAULT_ENABLED_PACKS],
};

/**
 * Purges any previously cached generic/unnamed factory base channels (slots 1..30,
 * "GMRS 462.xxx", "GMRS 467.xxx", "IMP-1".."IMP-30", "Channel 1".."Channel 30"),
 * scrubs legacy v1 dummy coordinate placeholders, re-checks the I-15 coordinate dictionary,
 * and normalizes `hasCoordinates`.
 */
function sanitizeCachedRepeaters(items: Repeater[]): {
  cleaned: Repeater[];
  didMigrate: boolean;
} {
  let didMigrate = false;

  const filtered = items.filter((r) => {
    if (isGenericBaseChannelEntry(r)) {
      didMigrate = true;
      return false;
    }
    return true;
  });

  const cleaned = filtered.map((r) => {
    let lat = typeof r.latitude === 'number' && !Number.isNaN(r.latitude) ? r.latitude : null;
    let lon = typeof r.longitude === 'number' && !Number.isNaN(r.longitude) ? r.longitude : null;
    let elev = typeof r.elevationFt === 'number' && !Number.isNaN(r.elevationFt) ? r.elevationFt : null;
    let autoMatched = Boolean(r.coordsAutoMatched);
    let region = r.region;

    // Detect legacy v1 fallback placeholder coordinates or dummy 4,500 ft elevation on imported rows
    const isLegacyDummyCoords =
      r.source === 'imported' &&
      lat !== null &&
      lon !== null &&
      Math.abs(lat - 37.0965) < 0.0005 &&
      Math.abs(lon - -113.5684) < 0.0005 &&
      (elev === 4500 || elev === null);

    if (isLegacyDummyCoords) {
      lat = null;
      lon = null;
      elev = null;
      didMigrate = true;
    }

    // Also update starter Mount Potosi & Utah Hill coordinates if cached from v1
    if (r.id === 'i15-potosi-725' && (lat !== 35.9672 || lon !== -115.5019)) {
      lat = 35.9672;
      lon = -115.5019;
      elev = 8514;
      didMigrate = true;
    }
    if (r.id === 'i15-utahhill-625' && (lat !== 37.1358 || lon !== -113.8442 || elev !== 5300)) {
      lat = 37.1358;
      lon = -113.8442;
      elev = 5300;
      didMigrate = true;
    }

    const isMobileChannel = Boolean(r.isMobileChannel);
    const isRxOnly = Boolean(r.isRxOnly);

    // For imported fixed repeater rows missing GPS (or previously auto-matched to older UtahHill/Potosi coords),
    // re-check the built-in I-15 coordinate dictionary. Never auto-match GPS onto Mobile / Trail channels.
    if (
      r.source === 'imported' &&
      !isMobileChannel &&
      (lat === null || lon === null || autoMatched)
    ) {
      const match = lookupCorridorCoordinates(r.siteName, r.region, r.notes);
      if (match) {
        if (
          lat !== match.latitude ||
          lon !== match.longitude ||
          elev !== match.elevationFt
        ) {
          lat = match.latitude;
          lon = match.longitude;
          elev = match.elevationFt;
          autoMatched = true;
          if (!region || region === 'Imported Corridor' || region === 'CSV Import') {
            region = match.region;
          }
          didMigrate = true;
        }
      }
    }

    const hasCoordinates = lat !== null && lon !== null;
    if (r.hasCoordinates !== hasCoordinates) {
      didMigrate = true;
    }

    const inferredPackId =
      r.packId ?? (r.source === 'starter' ? inferPackIdFromRepeaterId(r.id) : undefined);
    if (inferredPackId !== r.packId) {
      didMigrate = true;
    }

    const estimatedRangeMiles =
      typeof r.estimatedRangeMiles === 'number' &&
      Number.isFinite(r.estimatedRangeMiles) &&
      r.estimatedRangeMiles > 0 &&
      r.estimatedRangeMiles <= 250
        ? Math.round(r.estimatedRangeMiles * 10) / 10
        : null;

    return {
      ...r,
      latitude: lat,
      longitude: lon,
      elevationFt: elev,
      estimatedRangeMiles,
      hasCoordinates,
      isMobileChannel,
      isRxOnly,
      isInactive: Boolean(r.isInactive),
      inactiveReason: typeof r.inactiveReason === 'string' && r.inactiveReason.trim() ? r.inactiveReason.trim() : null,
      inactiveUpdatedAt: typeof r.inactiveUpdatedAt === 'string' ? r.inactiveUpdatedAt : null,
      packId: inferredPackId,
      coordsAutoMatched: autoMatched,
      region,
    };
  });

  return { cleaned, didMigrate };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function readLocalFallback(): Repeater[] | null {
  try {
    const raw = localStorage.getItem(LS_REPEATERS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as Repeater[];
    }
  } catch {
    // ignore corrupted localStorage
  }
  return null;
}

function writeLocalFallback(repeaters: Repeater[]): void {
  try {
    localStorage.setItem(LS_REPEATERS_KEY, JSON.stringify(repeaters));
    localStorage.setItem(LS_DB_INIT_KEY, 'true');
  } catch {
    // ignore storage quota errors
  }
}

function isDatabaseInitialized(): boolean {
  try {
    return localStorage.getItem(LS_DB_INIT_KEY) === 'true';
  } catch {
    return false;
  }
}

function getSavedPackVersion(): string | null {
  try {
    return localStorage.getItem(LS_PACK_VERSION_KEY);
  } catch {
    return null;
  }
}

function savePackVersion(version: string): void {
  try {
    localStorage.setItem(LS_PACK_VERSION_KEY, version);
  } catch {
    // ignore storage errors
  }
}

/**
 * Replaces built-in starter pack repeaters with the latest master pack entries
 * for all currently enabled packs while preserving every user-imported / local
 * repeater and any custom estimated range values the user set on starter sites.
 */
export function refreshEnabledStarterPacks(
  currentRepeaters: Repeater[],
  enabledPacks: RegionalPackId[]
): Repeater[] {
  const existingStarterById = new Map<string, Repeater>();
  const nonStarter: Repeater[] = [];

  for (const r of currentRepeaters) {
    if (r.source === 'starter') {
      existingStarterById.set(r.id, r);
    } else {
      nonStarter.push(r);
    }
  }

  const freshStarter = getRepeatersForPacks(enabledPacks).map((fresh) => {
    const prev = existingStarterById.get(fresh.id);
    return {
      ...fresh,
      estimatedRangeMiles:
        fresh.estimatedRangeMiles ?? prev?.estimatedRangeMiles ?? null,
    };
  });

  return [...freshStarter, ...nonStarter];
}

export async function forceRefreshEnabledStarterPacks(
  currentRepeaters: Repeater[],
  enabledPacks: RegionalPackId[]
): Promise<Repeater[]> {
  const refreshed = refreshEnabledStarterPacks(currentRepeaters, enabledPacks);
  await saveRepeaters(refreshed);
  savePackVersion(REGIONAL_PACKS_VERSION);
  return refreshed;
}

export async function loadRepeaters(): Promise<Repeater[]> {
  const prefs = loadPreferences();
  const packVersionChanged = getSavedPackVersion() !== REGIONAL_PACKS_VERSION;

  const finalizeLoaded = async (
    rawItems: Repeater[],
    persistIndexedDb: boolean
  ): Promise<Repeater[]> => {
    const { cleaned, didMigrate } = sanitizeCachedRepeaters(rawItems);
    let finalList = cleaned;
    let shouldSave = didMigrate;

    if (packVersionChanged && prefs.enabledPacks.length > 0) {
      finalList = refreshEnabledStarterPacks(cleaned, prefs.enabledPacks);
      shouldSave = true;
    }

    if (packVersionChanged) {
      savePackVersion(REGIONAL_PACKS_VERSION);
    }

    if (shouldSave) {
      if (persistIndexedDb) {
        await saveRepeaters(finalList);
      } else {
        writeLocalFallback(finalList);
      }
    } else if (persistIndexedDb) {
      writeLocalFallback(finalList);
    }

    return finalList;
  };

  try {
    const db = await openDatabase();
    const items = await new Promise<Repeater[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result as Repeater[]);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (items.length > 0) {
      return await finalizeLoaded(items, true);
    }
  } catch {
    const fallback = readLocalFallback();
    if (fallback) {
      return await finalizeLoaded(fallback, false);
    }
  }

  const fallback = readLocalFallback();
  if (fallback && fallback.length > 0) {
    return await finalizeLoaded(fallback, false);
  }

  // If the user explicitly cleared their database or turned off all packs, stay empty.
  if (isDatabaseInitialized()) {
    if (packVersionChanged) {
      savePackVersion(REGIONAL_PACKS_VERSION);
    }
    return [];
  }

  // Fresh install: seed the default enabled regional packs (Southwest: NV / AZ / UT).
  const initialRepeaters = getRepeatersForPacks(prefs.enabledPacks);
  if (initialRepeaters.length > 0) {
    await saveRepeaters(initialRepeaters);
  }
  savePackVersion(REGIONAL_PACKS_VERSION);
  return initialRepeaters;
}

export async function saveRepeaters(repeaters: Repeater[]): Promise<void> {
  writeLocalFallback(repeaters);
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const item of repeaters) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // localStorage mirror already written
  }
}

export async function resetToStarterRepeaters(
  packs: RegionalPackId[] = DEFAULT_ENABLED_PACKS
): Promise<Repeater[]> {
  const starter = getRepeatersForPacks(packs);
  await saveRepeaters(starter);
  savePackVersion(REGIONAL_PACKS_VERSION);
  return starter;
}

function migrateChannelLabelMode(raw: unknown): ChannelLabelMode {
  if (raw === 'both' || raw === 'rptr-15-22' || raw === 'ch-23-30') {
    return raw;
  }
  if (raw === 'baofeng-uv5g') return 'ch-23-30';
  if (raw === 'btech-gmrs-pro' || raw === 'rugged-g2-mini') return 'rptr-15-22';
  return 'both';
}

function isValidRigActivityMode(raw: unknown): raw is RigActivityMode {
  return (
    raw === 'mobile' ||
    raw === 'jeep' ||
    raw === 'moto' ||
    raw === 'utv' ||
    raw === 'overland' ||
    raw === 'hiking'
  );
}

export function loadPreferences(): UserPreferences {
  try {
    const raw =
      localStorage.getItem(LS_PREFS_KEY) ?? localStorage.getItem(LS_PREFS_LEGACY_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      channelLabelMode: migrateChannelLabelMode(
        parsed.channelLabelMode ?? parsed.radioProfile
      ),
      themeMode:
        parsed.themeMode === 'day' || parsed.themeMode === 'night' || parsed.themeMode === 'auto'
          ? parsed.themeMode
          : DEFAULT_PREFERENCES.themeMode,
      rigActivityMode: isValidRigActivityMode(parsed.rigActivityMode)
        ? parsed.rigActivityMode
        : DEFAULT_PREFERENCES.rigActivityMode,
      locationPresetId:
        typeof parsed.locationPresetId === 'string'
          ? parsed.locationPresetId
          : DEFAULT_PREFERENCES.locationPresetId,
      showClosed:
        typeof parsed.showClosed === 'boolean'
          ? parsed.showClosed
          : DEFAULT_PREFERENCES.showClosed,
      maxRangeMiles:
        typeof parsed.maxRangeMiles === 'number' &&
        Number.isFinite(parsed.maxRangeMiles) &&
        parsed.maxRangeMiles >= 5 &&
        parsed.maxRangeMiles <= 250
          ? Math.round(parsed.maxRangeMiles)
          : DEFAULT_PREFERENCES.maxRangeMiles,
      enabledPacks: Array.isArray(parsed.enabledPacks)
        ? parsed.enabledPacks.filter((id): id is RegionalPackId =>
            WESTERN_US_PACKS.some((p) => p.id === id)
          )
        : [...DEFAULT_PREFERENCES.enabledPacks],
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(LS_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function loadRecentlyDeleted(): Repeater[] {
  try {
    const raw = localStorage.getItem(LS_DELETED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as Repeater[];
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveRecentlyDeleted(items: Repeater[]): void {
  try {
    localStorage.setItem(LS_DELETED_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}
