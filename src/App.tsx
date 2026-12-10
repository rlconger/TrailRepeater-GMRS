import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudRain, Compass, List, Map as MapIcon, MapPin, Plus, RotateCcw, Upload } from 'lucide-react';
import { CommunityLeaderboardModal } from './components/CommunityLeaderboardModal';
import { CommunitySubmissionModal } from './components/CommunitySubmissionModal';
import { CsvImportModal } from './components/CsvImportModal';
import { EditSiteGpsModal, type SiteGpsUpdate } from './components/EditSiteGpsModal';
import { FrequencyFilterBar } from './components/FrequencyFilterBar';
import { GmrsGlossaryModal } from './components/GmrsGlossaryModal';
import { HeaderBar } from './components/HeaderBar';
import { OfflineBanner } from './components/OfflineBanner';
import { OfflineShareModal } from './components/OfflineShareModal';
import {
  loadHasCompletedOnboarding,
  OnboardingWizardModal,
} from './components/OnboardingWizardModal';
import { RadioProfileBar } from './components/RadioProfileBar';
import { RepeaterMapView } from './components/RepeaterMapView';
import { SettingsModal } from './components/SettingsModal';
import { TrailRepeaterCard } from './components/TrailRepeaterCard';
import { WeatherTabView } from './components/WeatherTabView';
import type { GmrsTermId } from './data/gmrsGlossary';
import {
  getPackById,
  inferPackIdFromRepeaterId,
  WESTERN_US_PACKS,
} from './data/regionalPacks';
import { LOCATION_PRESETS } from './data/starterRepeaters';
import { useThemeEngine } from './hooks/useThemeEngine';
import type {
  CommunitySubmission,
  CommunitySubmitResult,
  LeaderboardEntry,
  OutboxSyncResult,
  SubmissionDraftPrefill,
  VerifyRepeaterResult,
} from './types/community';
import type {
  ChannelLabelMode,
  ChannelSetupGroup,
  ChannelTypeFilter,
  RegionalPackId,
  Repeater,
  RepeaterWithDistance,
  RigActivityMode,
  ThemeMode,
  UserCoordinates,
} from './types/repeater';
import {
  applyLocalVerifications,
  fetchCommunityRepeatersFromSupabase,
  fetchContributorLeaderboardFromSupabase,
  flushPendingSubmissionsToSupabase,
  getOrCreateContributorDeviceId,
  insertSubmissionToSupabase,
  loadCachedCommunityRepeaters,
  loadCachedLeaderboardEntries,
  loadContributorHandle,
  loadLocalVerificationCounts,
  loadPendingSubmissions,
  loadSubmittedHistory,
  mergeCommunityRepeaters,
  saveContributorHandle,
  savePendingSubmissions,
  saveSubmittedHistory,
  verifyExistingRepeater,
} from './utils/communityService';
import {
  type AdminSession,
  type InactiveOverrideMap,
  type RepeaterOverrideMap,
  applyRepeaterFieldOverride,
  fetchInactiveOverridesFromSupabase,
  fetchRepeaterOverridesFromSupabase,
  loadCachedInactiveOverrides,
  loadCachedRepeaterOverrides,
  resolveRepeaterInactiveInfo,
  saveCachedInactiveOverrides,
  saveCachedRepeaterOverrides,
  setSharedRepeaterInactiveStatus,
  signInAdmin,
  signOutAdmin,
  upsertSharedRepeaterOverride,
} from './utils/adminStatus';
import {
  getRepeaterCheckKey,
  startRepeaterCheckSync,
  syncRepeaterChecksNow,
} from './utils/repeaterChecks';
import {
  calculateBearingDegrees,
  calculateDistanceMiles,
  degreesToCardinal,
  formatDistance,
} from './utils/geo';
import { calculateLosEstimate, isSiteInRange } from './utils/los';
import {
  buildNoaaWeatherShareGroup,
  buildSetupGroupKey,
  findGmrsChannel,
  findGmrsSimplexInterstitial,
  groupRepeatersByChannelSetup,
  isStandardPairRepeater,
  isValidGmrs462Freq,
  isValidGmrsRepeaterFreq,
  normalizeToneFilterKey,
} from './utils/radioTranslator';
import {
  forceRefreshEnabledStarterPacks,
  loadPreferences,
  loadRecentlyDeleted,
  loadRepeaters,
  resetToStarterRepeaters,
  savePreferences,
  saveRecentlyDeleted,
  saveRepeaters,
} from './utils/storage';

function presetToCoordinates(presetId: string): UserCoordinates {
  const preset =
    LOCATION_PRESETS.find((p) => p.id === presetId) ?? LOCATION_PRESETS[2]; // Default St. George, UT
  return {
    latitude: preset.latitude,
    longitude: preset.longitude,
    altitudeFt: preset.elevationFt,
    source: 'simulated',
    label: preset.label,
    updatedAt: Date.now(),
  };
}

function normalizeSiteKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export default function App() {
  const initialPrefs = useMemo(() => loadPreferences(), []);

  const [repeaters, setRepeaters] = useState<Repeater[]>([]);
  const [dbLoaded, setDbLoaded] = useState(false);

  const [activeView, setActiveView] = useState<'list' | 'map' | 'weather'>('list');

  const [channelLabelMode, setChannelLabelMode] = useState<ChannelLabelMode>(
    initialPrefs.channelLabelMode
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialPrefs.themeMode);
  const [rigActivityMode, setRigActivityMode] = useState<RigActivityMode>(
    initialPrefs.rigActivityMode
  );
  const [showClosed, setShowClosed] = useState<boolean>(initialPrefs.showClosed);
  const [maxRangeMiles, setMaxRangeMiles] = useState<number>(initialPrefs.maxRangeMiles);
  const [enabledPacks, setEnabledPacks] = useState<RegionalPackId[]>(initialPrefs.enabledPacks);
  const [locationPresetId, setLocationPresetId] = useState<string>(
    initialPrefs.locationPresetId
  );

  const initialCoords = useMemo(
    () =>
      presetToCoordinates(
        initialPrefs.locationPresetId === 'live-gps'
          ? 'st-george'
          : initialPrefs.locationPresetId
      ),
    [initialPrefs.locationPresetId]
  );

  const [userCoords, setUserCoords] = useState<UserCoordinates>(initialCoords);
  const [userElevationFt, setUserElevationFt] = useState<number>(
    initialCoords.altitudeFt ?? 2860
  );
  const [elevationSourceLabel, setElevationSourceLabel] = useState<'Preset' | 'Live GPS' | 'Manual'>('Preset');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isGpsTracking, setIsGpsTracking] = useState(false);
  const [lastGpsUpdatedAt, setLastGpsUpdatedAt] = useState<number | null>(null);
  const [gpsRestartToken, setGpsRestartToken] = useState(0);

  const watchIdRef = useRef<number | null>(null);
  const lastAppliedGpsRef = useRef<{ lat: number; lon: number; timestamp: number } | null>(null);

  // "What Am I Hearing?" Filter state
  const [selectedChannelKey, setSelectedChannelKey] = useState<string>('all');
  const [selectedTone, setSelectedTone] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [inRangeOnly, setInRangeOnly] = useState<boolean>(true);
  const [needsGpsOnly, setNeedsGpsOnly] = useState<boolean>(false);
  const [hideRxOnly, setHideRxOnly] = useState<boolean>(false);
  const [channelTypeFilter, setChannelTypeFilter] = useState<ChannelTypeFilter>('all');

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [submissionDraft, setSubmissionDraft] = useState<SubmissionDraftPrefill | null>(null);
  const [contributorHandle, setContributorHandle] = useState<string>(() =>
    loadContributorHandle()
  );
  const [pendingSubmissions, setPendingSubmissions] = useState<CommunitySubmission[]>(() =>
    loadPendingSubmissions()
  );
  const [submittedHistory, setSubmittedHistory] = useState<CommunitySubmission[]>(() =>
    loadSubmittedHistory()
  );
  const [communityRepeaters, setCommunityRepeaters] = useState<Repeater[]>(() =>
    loadCachedCommunityRepeaters()
  );
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>(() =>
    loadCachedLeaderboardEntries(loadContributorHandle())
  );
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardFromCache, setLeaderboardFromCache] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [syncingOutbox, setSyncingOutbox] = useState(false);
  const [syncBannerMessage, setSyncBannerMessage] = useState<string | null>(null);
  const [outboxSyncError, setOutboxSyncError] = useState<string | null>(null);
  const [localVerificationCounts, setLocalVerificationCounts] = useState<Record<string, number>>(
    () => loadLocalVerificationCounts()
  );
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const [sharedInactiveOverrides, setSharedInactiveOverrides] = useState<InactiveOverrideMap>(() =>
    loadCachedInactiveOverrides()
  );
  const [sharedFieldOverrides, setSharedFieldOverrides] = useState<RepeaterOverrideMap>(() =>
    loadCachedRepeaterOverrides()
  );
  const isAdmin = adminSession !== null;

  const pendingSubmissionsRef = useRef<CommunitySubmission[]>(pendingSubmissions);
  const isFlushingOutboxRef = useRef(false);

  useEffect(() => {
    pendingSubmissionsRef.current = pendingSubmissions;
  }, [pendingSubmissions]);

  const [recentlyDeleted, setRecentlyDeleted] = useState<Repeater[]>(() =>
    loadRecentlyDeleted()
  );
  const [editingSite, setEditingSite] = useState<Repeater | null>(null);
  const [sharingGroup, setSharingGroup] = useState<ChannelSetupGroup | null>(null);
  const [activeGlossaryTerm, setActiveGlossaryTerm] = useState<GmrsTermId | null>(null);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(
    () => !loadHasCompletedOnboarding()
  );

  const { resolvedTheme } = useThemeEngine(themeMode);

  // Ensure persistent anonymous contributor_device_id UUID exists on this device
  useEffect(() => {
    getOrCreateContributorDeviceId();
  }, []);

  // Upload queued "Worked" / "Not working" taps and download riders' reports
  // (on open, when signal returns, and every few minutes).
  useEffect(() => {
    startRepeaterCheckSync();
  }, []);

  // Re-highlight current user row whenever contributor handle changes
  useEffect(() => {
    const cleaned = contributorHandle.trim().toLowerCase();
    setLeaderboardEntries((prev) =>
      prev.map((row) => ({
        ...row,
        isCurrentUser: Boolean(cleaned) && row.handle.toLowerCase() === cleaned,
      }))
    );
  }, [contributorHandle]);

  const refreshCommunityData = useCallback(async (handleOverride?: string) => {
    const activeHandle = handleOverride ?? contributorHandle;
    setLeaderboardLoading(true);
    try {
      const [repeatersRes, leaderboardRes, inactiveRes, fieldOverridesRes] = await Promise.all([
        fetchCommunityRepeatersFromSupabase(),
        fetchContributorLeaderboardFromSupabase(activeHandle),
        fetchInactiveOverridesFromSupabase(),
        fetchRepeaterOverridesFromSupabase(),
      ]);
      setCommunityRepeaters(repeatersRes.repeaters);
      setLeaderboardEntries(leaderboardRes.entries);
      setLeaderboardFromCache(leaderboardRes.fromCache);
      setSharedInactiveOverrides(inactiveRes.map);
      setSharedFieldOverrides(fieldOverridesRes.map);
    } finally {
      setLeaderboardLoading(false);
    }
  }, [contributorHandle]);

  const flushOfflineOutbox = useCallback(async (): Promise<OutboxSyncResult> => {
    // "Sync Now" also sends any queued Worked / Not working taps.
    void syncRepeaterChecksNow();
    if (isFlushingOutboxRef.current) {
      return {
        syncedCount: 0,
        remainingCount: pendingSubmissionsRef.current.length,
      };
    }

    const queued = pendingSubmissionsRef.current;
    if (queued.length === 0) {
      setOutboxSyncError(null);
      return { syncedCount: 0, remainingCount: 0 };
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const offlineMsg = 'Device is offline. Connect to the internet and tap Sync Now.';
      setOutboxSyncError(offlineMsg);
      return {
        syncedCount: 0,
        remainingCount: queued.length,
        errorMessage: offlineMsg,
      };
    }

    isFlushingOutboxRef.current = true;
    setSyncingOutbox(true);
    setOutboxSyncError(null);
    try {
      const { synced, remaining, lastError } = await flushPendingSubmissionsToSupabase(queued);

      if (synced.length > 0) {
        setPendingSubmissions(remaining);
        savePendingSubmissions(remaining);

        setSubmittedHistory((prev) => {
          const syncedIds = new Set(synced.map((s) => s.id));
          const updated = [
            ...synced,
            ...prev.filter((item) => !syncedIds.has(item.id)),
          ];
          saveSubmittedHistory(updated);
          return updated;
        });

        await refreshCommunityData();

        setSyncBannerMessage(
          `Synced ${synced.length} ${synced.length === 1 ? 'submission' : 'submissions'}! +${synced.length} Leaderboard ${synced.length === 1 ? 'Point' : 'Points'}`
        );
        window.setTimeout(() => setSyncBannerMessage(null), 6000);
      }

      if (remaining.length > 0 && lastError) {
        setOutboxSyncError(lastError);
      } else {
        setOutboxSyncError(null);
      }

      return {
        syncedCount: synced.length,
        remainingCount: remaining.length,
        errorMessage: lastError,
      };
    } finally {
      isFlushingOutboxRef.current = false;
      setSyncingOutbox(false);
    }
  }, [refreshCommunityData]);

  // Load offline-first repeater database (automatically scrubs legacy dummy coordinates)
  useEffect(() => {
    let active = true;
    loadRepeaters().then((loaded) => {
      if (active) {
        setRepeaters(loaded);
        setDbLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // On app load when online: flush any queued offline submissions, then refresh community repeaters & leaderboard.
  // Also auto-flush & refresh whenever connectivity returns (`window.addEventListener('online')`).
  useEffect(() => {
    const syncWhenOnline = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      if (pendingSubmissionsRef.current.length > 0) {
        await flushOfflineOutbox();
      }
      await refreshCommunityData();
    };

    void syncWhenOnline();

    const handleOnline = () => {
      void syncWhenOnline();
    };

    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [flushOfflineOutbox, refreshCommunityData]);

  // Persist user preferences locally
  useEffect(() => {
    savePreferences({
      channelLabelMode,
      themeMode,
      rigActivityMode,
      locationPresetId,
      showClosed,
      maxRangeMiles,
      enabledPacks,
    });
  }, [
    channelLabelMode,
    themeMode,
    rigActivityMode,
    locationPresetId,
    showClosed,
    maxRangeMiles,
    enabledPacks,
  ]);

  const clearGpsWatcher = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsGpsTracking(false);
  }, []);

  const requestLiveGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported in this browser. Using simulated preset.');
      return;
    }

    // Reset last applied fix so an explicit GPS button tap applies the next reading immediately
    lastAppliedGpsRef.current = null;
    setGpsError(null);
    setLocationPresetId('live-gps');
    setGpsRestartToken((prev) => prev + 1);
  }, []);

  // Continuous, battery-friendly watchPosition when Live GPS mode is active
  useEffect(() => {
    if (locationPresetId !== 'live-gps') {
      clearGpsWatcher();
      lastAppliedGpsRef.current = null;
      setLastGpsUpdatedAt(null);
      setGpsLoading(false);
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported in this browser. Using simulated preset.');
      setGpsLoading(false);
      setIsGpsTracking(false);
      return;
    }

    const MIN_DISTANCE_FEET = 500;
    const MIN_INTERVAL_MS = 120_000; // 2 minutes

    setGpsLoading(lastAppliedGpsRef.current === null);
    setGpsError(null);
    setIsGpsTracking(true);

    const handlePosition = (pos: GeolocationPosition) => {
      const now = Date.now();
      const nextLat = pos.coords.latitude;
      const nextLon = pos.coords.longitude;
      const last = lastAppliedGpsRef.current;

      if (last !== null) {
        const movedMiles = calculateDistanceMiles(last.lat, last.lon, nextLat, nextLon);
        const movedFeet = movedMiles * 5280;
        const elapsedMs = now - last.timestamp;

        // Battery-friendly throttle: only recalculate UI if moved > 500 ft OR >= 2 min elapsed
        if (movedFeet <= MIN_DISTANCE_FEET && elapsedMs < MIN_INTERVAL_MS) {
          return;
        }
      }

      lastAppliedGpsRef.current = {
        lat: nextLat,
        lon: nextLon,
        timestamp: now,
      };

      const rawAltitude = pos.coords.altitude;
      const hasValidAltitude =
        rawAltitude !== null &&
        typeof rawAltitude === 'number' &&
        !Number.isNaN(rawAltitude) &&
        Number.isFinite(rawAltitude);

      const gpsAltFt = hasValidAltitude ? Math.round(rawAltitude * 3.28084) : null;

      setUserCoords((prev) => ({
        latitude: nextLat,
        longitude: nextLon,
        altitudeFt: gpsAltFt !== null ? gpsAltFt : prev.altitudeFt,
        accuracyMeters: pos.coords.accuracy,
        source: 'gps',
        label: 'Live Satellite GPS',
        updatedAt: now,
      }));

      if (gpsAltFt !== null) {
        setUserElevationFt(gpsAltFt);
        setElevationSourceLabel('Live GPS');
      }

      setLastGpsUpdatedAt(now);
      setGpsLoading(false);
      setGpsError(null);
    };

    const handleError = (err: GeolocationPositionError) => {
      setGpsLoading(false);
      if (err.code === err.PERMISSION_DENIED) {
        clearGpsWatcher();
        setGpsError('GPS permission denied — select a demo location preset or retry outdoors.');
        return;
      }

      if (lastAppliedGpsRef.current === null) {
        setGpsError(
          'Unable to acquire GPS fix indoors — retry outdoors or select a demo location.'
        );
      }
    };

    const id = navigator.geolocation.watchPosition(handlePosition, handleError, {
      enableHighAccuracy: true,
      maximumAge: 15000,
      timeout: 15000,
    });
    watchIdRef.current = id;

    const handlePageHide = () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };

    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsGpsTracking(false);
    };
  }, [locationPresetId, gpsRestartToken, clearGpsWatcher]);

  const handleSelectLocationPreset = (presetId: string) => {
    clearGpsWatcher();
    lastAppliedGpsRef.current = null;
    setLastGpsUpdatedAt(null);
    setLocationPresetId(presetId);
    setGpsError(null);
    setGpsLoading(false);
    const coords = presetToCoordinates(presetId);
    setUserCoords(coords);
    if (coords.altitudeFt !== null) {
      setUserElevationFt(coords.altitudeFt);
      setElevationSourceLabel('Preset');
    }
  };

  // Merge built-in starter packs + user's CHIRP CSV channels + cached/live Supabase community repeaters,
  // apply live admin field overrides + inactive status, and apply on-air verification counts.
  const allMergedRepeaters = useMemo(() => {
    const merged = applyLocalVerifications(
      mergeCommunityRepeaters(repeaters, communityRepeaters),
      localVerificationCounts
    );
    return merged.map((r) => {
      const withFields = applyRepeaterFieldOverride(r, sharedFieldOverrides);
      const inactiveInfo = resolveRepeaterInactiveInfo(withFields, sharedInactiveOverrides);
      return {
        ...withFields,
        isInactive: inactiveInfo.isInactive,
        inactiveReason: inactiveInfo.inactiveReason,
        inactiveUpdatedAt: inactiveInfo.inactiveUpdatedAt,
      };
    });
  }, [
    repeaters,
    communityRepeaters,
    localVerificationCounts,
    sharedFieldOverrides,
    sharedInactiveOverrides,
  ]);

  // Comprehensive pool (all built-in Western US packs + active local repeaters + cachedCommunityRepeaters)
  // used to detect duplicate/misspelled repeaters before inserting into Supabase
  const allKnownRepeatersForDuplicateCheck = useMemo(() => {
    const allBuiltInStarter = WESTERN_US_PACKS.flatMap((pack) => pack.repeaters);
    return applyLocalVerifications(
      mergeCommunityRepeaters(
        mergeCommunityRepeaters(allMergedRepeaters, allBuiltInStarter),
        communityRepeaters
      ),
      localVerificationCounts
    );
  }, [allMergedRepeaters, communityRepeaters, localVerificationCounts]);

  // Compute distance, bearing, and UHF Line-of-Sight viability
  const enrichedRepeaters: RepeaterWithDistance[] = useMemo(() => {
    return allMergedRepeaters.map((r) => {
      const hasCoords = r.hasCoordinates && r.latitude !== null && r.longitude !== null;
      const distanceMiles = hasCoords
        ? calculateDistanceMiles(
            userCoords.latitude,
            userCoords.longitude,
            r.latitude!,
            r.longitude!
          )
        : null;
      const bearingDeg = hasCoords
        ? calculateBearingDegrees(
            userCoords.latitude,
            userCoords.longitude,
            r.latitude!,
            r.longitude!
          )
        : null;
      const cardinal = bearingDeg !== null ? degreesToCardinal(bearingDeg) : null;
      const chSpec = findGmrsChannel(r.outputFreq);
      const simplexSpec = !chSpec ? findGmrsSimplexInterstitial(r.outputFreq) : null;

      const los =
        distanceMiles !== null && r.elevationFt !== null
          ? calculateLosEstimate(distanceMiles, r.elevationFt, userElevationFt)
          : null;

      const hasEstimatedRange =
        typeof r.estimatedRangeMiles === 'number' &&
        Number.isFinite(r.estimatedRangeMiles) &&
        r.estimatedRangeMiles > 0;
      const isWithinEstimatedRange =
        hasEstimatedRange && distanceMiles !== null
          ? distanceMiles <= r.estimatedRangeMiles!
          : null;

      const isInRange = isSiteInRange(
        {
          isMobileChannel: r.isMobileChannel,
          isRxOnly: r.isRxOnly,
          hasCoordinates: hasCoords,
          distanceMiles,
          los,
          estimatedRangeMiles: r.estimatedRangeMiles,
        },
        isValidGmrs462Freq(r.outputFreq),
        maxRangeMiles
      );

      const inactiveInfo = resolveRepeaterInactiveInfo(r, sharedInactiveOverrides);

      return {
        ...r,
        hasCoordinates: hasCoords,
        distanceMiles,
        bearingDeg,
        cardinal,
        standardChannelNumber: chSpec?.standardChannel ?? simplexSpec?.channel ?? null,
        bankChannelNumber: chSpec?.bankChannel ?? null,
        isStandardPair: isStandardPairRepeater(r),
        los,
        isWithinEstimatedRange,
        isInRange,
        isInactive: inactiveInfo.isInactive,
        inactiveReason: inactiveInfo.inactiveReason,
        inactiveUpdatedAt: inactiveInfo.inactiveUpdatedAt,
      };
    });
  }, [allMergedRepeaters, userCoords, userElevationFt, maxRangeMiles, sharedInactiveOverrides]);

  const availableTones = useMemo(() => {
    const toneSet = new Set<string>();
    for (const r of allMergedRepeaters) {
      toneSet.add(normalizeToneFilterKey(r.txTone, r.txToneType));
      toneSet.add(normalizeToneFilterKey(r.rxTone, r.rxToneType));
    }
    return Array.from(toneSet).sort((a, b) => {
      if (a === 'CSQ') return 1;
      if (b === 'CSQ') return -1;
      const aIsDtcs = a.startsWith('DTCS');
      const bIsDtcs = b.startsWith('DTCS');
      if (aIsDtcs !== bIsDtcs) return aIsDtcs ? 1 : -1;
      const aNum = Number.parseFloat(a);
      const bNum = Number.parseFloat(b);
      if (!Number.isNaN(aNum) && !Number.isNaN(bNum)) return aNum - bNum;
      return a.localeCompare(b);
    });
  }, [allMergedRepeaters]);

  const inactiveCount = useMemo(
    () => enrichedRepeaters.filter((r) => Boolean(r.isInactive)).length,
    [enrichedRepeaters]
  );

  // Regular riders never see inactive repeaters; admins can toggle them on to review or reactivate.
  const activeOrVisibleRepeaters = useMemo(
    () =>
      isAdmin && showInactive
        ? enrichedRepeaters
        : enrichedRepeaters.filter((r) => !r.isInactive),
    [enrichedRepeaters, isAdmin, showInactive]
  );

  const closedCount = useMemo(
    () => activeOrVisibleRepeaters.filter((r) => r.access === 'Closed').length,
    [activeOrVisibleRepeaters]
  );

  const missingGpsCount = useMemo(
    () =>
      activeOrVisibleRepeaters.filter(
        (r) =>
          (showClosed || r.access !== 'Closed') &&
          !r.hasCoordinates &&
          !r.isMobileChannel &&
          !(Boolean(r.isRxOnly) && !isValidGmrs462Freq(r.outputFreq))
      ).length,
    [activeOrVisibleRepeaters, showClosed]
  );

  const mobileChannelCount = useMemo(
    () =>
      activeOrVisibleRepeaters.filter(
        (r) => (showClosed || r.access !== 'Closed') && Boolean(r.isMobileChannel)
      ).length,
    [activeOrVisibleRepeaters, showClosed]
  );

  const rxOnlyCount = useMemo(
    () =>
      activeOrVisibleRepeaters.filter(
        (r) => (showClosed || r.access !== 'Closed') && Boolean(r.isRxOnly)
      ).length,
    [activeOrVisibleRepeaters, showClosed]
  );

  useEffect(() => {
    if (needsGpsOnly && missingGpsCount === 0) {
      setNeedsGpsOnly(false);
    }
  }, [needsGpsOnly, missingGpsCount]);

  // Filter sites first, then merge/deduplicate into Unified Channel Setup Cards
  const filteredRepeaters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeOrVisibleRepeaters.filter((r) => {
      if (!showClosed && r.access === 'Closed') return false;
      if (
        needsGpsOnly &&
        (r.hasCoordinates ||
          r.isMobileChannel ||
          (Boolean(r.isRxOnly) && !isValidGmrs462Freq(r.outputFreq)))
      ) {
        return false;
      }
      if (channelTypeFilter === 'repeaters' && r.isMobileChannel) return false;
      if (channelTypeFilter === 'mobile' && !r.isMobileChannel) return false;
      if (channelTypeFilter === 'rx-only' && !r.isRxOnly) return false;
      if (hideRxOnly && channelTypeFilter !== 'rx-only' && r.isRxOnly) return false;

      if (selectedChannelKey !== 'all') {
        const key =
          r.standardChannelNumber && r.bankChannelNumber
            ? `${r.standardChannelNumber}/${r.bankChannelNumber}`
            : null;
        if (key !== selectedChannelKey) return false;
      }

      if (selectedTone !== 'all') {
        const txKey = normalizeToneFilterKey(r.txTone, r.txToneType);
        const rxKey = normalizeToneFilterKey(r.rxTone, r.rxToneType);
        if (txKey !== selectedTone && rxKey !== selectedTone) return false;
      }

      if (q) {
        const memStr =
          typeof r.memoryChannel === 'number'
            ? `ch ${r.memoryChannel} ${r.memoryChannel}`
            : '';
        const mobileStr = r.isMobileChannel ? 'mobile trail simplex' : 'repeater';
        const rxStr = r.isRxOnly ? 'rx only listen monitor' : 'tx rx two-way';
        const inactiveStr = r.isInactive ? `inactive offline ${r.inactiveReason ?? ''}` : '';
        const hay = `${r.siteName} ${r.callsign} ${r.region} ${r.notes} ${r.outputFreq.toFixed(4)} ${normalizeToneFilterKey(r.txTone, r.txToneType)} ${normalizeToneFilterKey(r.rxTone, r.rxToneType)} ${memStr} ${mobileStr} ${rxStr} ${inactiveStr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    activeOrVisibleRepeaters,
    showClosed,
    needsGpsOnly,
    hideRxOnly,
    channelTypeFilter,
    selectedChannelKey,
    selectedTone,
    searchQuery,
  ]);

  const allGroupedSetups = useMemo(
    () => groupRepeatersByChannelSetup(filteredRepeaters),
    [filteredRepeaters]
  );

  // When "In Range Only" is active (and not inspecting missing-GPS sites), show only in-range
  // sites on each card, tucking any out-of-range sites sharing that setup into `outOfRangeSites`,
  // and hiding cards that have zero sites in range. When an admin enables Show Inactive, always
  // surface inactive repeaters so they can be reviewed or reactivated from anywhere.
  const groupedSetups = useMemo(() => {
    if (!inRangeOnly || needsGpsOnly) {
      return allGroupedSetups.map((g) => ({ ...g, outOfRangeSites: [] }));
    }

    const visible: ChannelSetupGroup[] = [];
    for (const g of allGroupedSetups) {
      const shouldShowSite = (s: RepeaterWithDistance) =>
        Boolean(s.isInRange) || (isAdmin && showInactive && Boolean(s.isInactive));
      const inRangeSites = g.sites.filter(shouldShowSite);
      const outOfRangeSites = g.sites.filter((s) => !shouldShowSite(s));
      if (inRangeSites.length === 0) continue;

      const knownDistances = inRangeSites
        .map((s) => s.distanceMiles)
        .filter((d): d is number => d !== null);
      const closestDistanceMiles =
        knownDistances.length > 0 ? Math.min(...knownDistances) : null;

      const siteNeedsFixedGps = (s: RepeaterWithDistance) =>
        !s.hasCoordinates &&
        !s.isMobileChannel &&
        !(Boolean(s.isRxOnly) && !isValidGmrs462Freq(s.outputFreq));

      const allMobileChannels = inRangeSites.every((s) => Boolean(s.isMobileChannel));
      const allRxOnly = inRangeSites.every((s) => Boolean(s.isRxOnly));

      visible.push({
        ...g,
        sites: inRangeSites,
        outOfRangeSites,
        closestDistanceMiles,
        hasClosedOnly: inRangeSites.every((s) => s.access === 'Closed'),
        allMissingGps:
          !allMobileChannels &&
          !(allRxOnly && !isValidGmrs462Freq(g.outputFreq)) &&
          inRangeSites.every(siteNeedsFixedGps),
        hasAnyMissingGps: inRangeSites.some(siteNeedsFixedGps),
      });
    }
    return visible;
  }, [allGroupedSetups, inRangeOnly, needsGpsOnly, isAdmin, showInactive]);

  const displayedRepeaters = useMemo(
    () => groupedSetups.flatMap((g) => g.sites),
    [groupedSetups]
  );

  const totalSetupCount = useMemo(
    () => groupRepeatersByChannelSetup(activeOrVisibleRepeaters).length,
    [activeOrVisibleRepeaters]
  );

  const nearestKnownRepeater = useMemo(() => {
    let best: RepeaterWithDistance | null = null;
    for (const r of activeOrVisibleRepeaters) {
      if (r.isInactive) continue;
      if (!r.hasCoordinates || r.distanceMiles === null || !r.cardinal) continue;
      if (best === null || r.distanceMiles < best.distanceMiles!) {
        best = r;
      }
    }
    return best;
  }, [activeOrVisibleRepeaters]);

  const handleImportMerge = async (imported: Repeater[]) => {
    const next = [...repeaters];
    for (const incoming of imported) {
      const incomingSetup = buildSetupGroupKey(incoming);
      const incomingNameKey = normalizeSiteKey(incoming.siteName);
      const existingIdx = next.findIndex((existing) => {
        if (existing.id === incoming.id) return true;
        if (buildSetupGroupKey(existing) !== incomingSetup) return false;
        const existingNameKey = normalizeSiteKey(existing.siteName);
        if (existingNameKey === incomingNameKey) return true;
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
          return dist < 0.5;
        }
        return false;
      });

      if (existingIdx !== -1) {
        const existing = next[existingIdx];
        const preferIncomingGps = incoming.hasCoordinates && (!existing.hasCoordinates || !incoming.coordsAutoMatched);
        next[existingIdx] = {
          ...existing,
          latitude: preferIncomingGps ? incoming.latitude : existing.latitude,
          longitude: preferIncomingGps ? incoming.longitude : existing.longitude,
          elevationFt: preferIncomingGps
            ? incoming.elevationFt ?? existing.elevationFt
            : existing.elevationFt,
          estimatedRangeMiles:
            incoming.estimatedRangeMiles ?? existing.estimatedRangeMiles ?? null,
          hasCoordinates: preferIncomingGps ? true : existing.hasCoordinates,
          coordsAutoMatched: preferIncomingGps
            ? Boolean(incoming.coordsAutoMatched)
            : existing.coordsAutoMatched,
          callsign: incoming.callsign || existing.callsign,
          notes: incoming.notes || existing.notes,
          memoryChannel: incoming.memoryChannel ?? existing.memoryChannel,
          isRxOnly: incoming.isRxOnly ?? existing.isRxOnly,
        };
      } else {
        next.push(incoming);
      }
    }
    setRepeaters(next);
    await saveRepeaters(next);
  };

  const handleImportReplace = async (imported: Repeater[]) => {
    setRepeaters(imported);
    await saveRepeaters(imported);
  };

  const handleResetStarter = async () => {
    const packsToUse: RegionalPackId[] =
      enabledPacks.length > 0 ? enabledPacks : ['southwest'];
    setEnabledPacks(packsToUse);
    const starter = await resetToStarterRepeaters(packsToUse);
    setRepeaters(starter);
  };

  const handleToggleRegionalPack = async (packId: RegionalPackId) => {
    const pack = getPackById(packId);
    if (!pack) return;

    const currentlyEnabled = enabledPacks.includes(packId);
    if (currentlyEnabled) {
      const nextPacks = enabledPacks.filter((id) => id !== packId);
      setEnabledPacks(nextPacks);
      const updated = repeaters.filter(
        (r) =>
          !(
            r.source === 'starter' &&
            (r.packId === packId || inferPackIdFromRepeaterId(r.id) === packId)
          )
      );
      setRepeaters(updated);
      await saveRepeaters(updated);
    } else {
      const nextPacks = [...enabledPacks, packId];
      setEnabledPacks(nextPacks);
      await handleImportMerge(pack.repeaters);
    }
  };

  const handleClearDatabase = async () => {
    setEnabledPacks([]);
    setRepeaters([]);
    await saveRepeaters([]);
  };

  const handleSaveContributorHandle = (nextHandle: string) => {
    setContributorHandle(nextHandle);
    saveContributorHandle(nextHandle);
  };

  const handleCommunitySubmit = async (
    submission: CommunitySubmission,
    alsoAddLocally: boolean
  ): Promise<CommunitySubmitResult> => {
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    let syncedToSupabase = false;
    let errorMessage: string | undefined;

    if (isOnline) {
      const insertRes = await insertSubmissionToSupabase(submission);
      syncedToSupabase = insertRes.ok;
      errorMessage = insertRes.error;
    } else {
      errorMessage = 'Offline';
    }

    const finalizedSubmission: CommunitySubmission = {
      ...submission,
      syncStatus: syncedToSupabase ? 'synced' : 'queued-offline',
    };

    const nextHistory = [finalizedSubmission, ...submittedHistory];
    setSubmittedHistory(nextHistory);
    saveSubmittedHistory(nextHistory);

    if (!syncedToSupabase) {
      const nextPending = [finalizedSubmission, ...pendingSubmissions];
      setPendingSubmissions(nextPending);
      savePendingSubmissions(nextPending);
      if (errorMessage) {
        setOutboxSyncError(errorMessage);
      }
    } else {
      setOutboxSyncError(null);
      setSyncBannerMessage('Submitted! +1 Leaderboard Point');
      window.setTimeout(() => setSyncBannerMessage(null), 6000);
    }

    if (alsoAddLocally) {
      const hasCoords = submission.latitude !== null && submission.longitude !== null;
      const localRepeater: Repeater = {
        id: `community-${submission.id}`,
        callsign: (
          submission.callsign?.trim() || submission.contributorHandle.slice(0, 12)
        ).toUpperCase(),
        siteName: submission.repeaterName,
        region: submission.stateRegion,
        outputFreq: submission.outputFreq,
        offset: submission.accessStatus === 'rx-only' ? 0 : submission.offset,
        txTone: submission.txTone,
        txToneType: submission.txToneType,
        rxTone: submission.rxTone,
        rxToneType: submission.rxToneType,
        latitude: submission.latitude,
        longitude: submission.longitude,
        elevationFt: submission.elevationFt,
        estimatedRangeMiles: submission.estimatedRangeMiles ?? null,
        hasCoordinates: hasCoords,
        isMobileChannel: false,
        isRxOnly: submission.accessStatus === 'rx-only',
        access: 'Open',
        notes: submission.notes ?? `Community submission by ${submission.contributorHandle}.`,
        source: syncedToSupabase ? 'community' : 'imported',
      };
      await handleImportMerge([localRepeater]);
    }

    if (syncedToSupabase) {
      await refreshCommunityData(submission.contributorHandle);
    }

    return {
      submission: finalizedSubmission,
      syncedToSupabase,
      errorMessage,
    };
  };

  const handleSaveLocalOnlyRepeater = async (localRepeater: Repeater) => {
    await handleImportMerge([localRepeater]);
    setSyncBannerMessage(`Saved "${localRepeater.siteName}" locally to this device`);
    window.setTimeout(() => setSyncBannerMessage(null), 5000);
  };

  const handleClearPendingSubmission = (id: string) => {
    const nextPending = pendingSubmissions.filter((item) => item.id !== id);
    setPendingSubmissions(nextPending);
    savePendingSubmissions(nextPending);
    if (nextPending.length === 0) {
      setOutboxSyncError(null);
    }
  };

  const handleClearAllPendingSubmissions = () => {
    setPendingSubmissions([]);
    savePendingSubmissions([]);
    setOutboxSyncError(null);
    setSyncBannerMessage('Cleared queued submissions from this device');
    window.setTimeout(() => setSyncBannerMessage(null), 4000);
  };

  const handleRefreshBuiltInPacks = async () => {
    const refreshed = await forceRefreshEnabledStarterPacks(repeaters, enabledPacks);
    setRepeaters(refreshed);
    setSyncBannerMessage('Refreshed built-in regional packs');
    window.setTimeout(() => setSyncBannerMessage(null), 4500);
  };

  const handleShareLocalToCommunity = (site: Repeater) => {
    setSubmissionDraft({
      kind: 'new-repeater',
      callsign: site.callsign,
      repeaterName: site.siteName,
      stateRegion: site.region,
      outputFreq: site.outputFreq,
      offset: site.isRxOnly ? 0 : site.offset,
      txTone: site.txTone,
      txToneType: site.txToneType,
      rxTone: site.rxTone,
      rxToneType: site.rxToneType,
      latitude: site.latitude,
      longitude: site.longitude,
      elevationFt: site.elevationFt,
      estimatedRangeMiles: site.estimatedRangeMiles ?? null,
      accessStatus: site.isRxOnly ? 'rx-only' : 'open',
      notes: site.notes,
    });
  };

  const handleVerifyExistingRepeater = async (
    repeater: Repeater,
    handle: string
  ): Promise<VerifyRepeaterResult> => {
    const res = await verifyExistingRepeater(repeater);
    if (res.ok) {
      setLocalVerificationCounts(loadLocalVerificationCounts());
      setSyncBannerMessage('Verified! Thanks for keeping the database clean');
      window.setTimeout(() => setSyncBannerMessage(null), 6000);
      if (res.source === 'supabase-rpc' && (typeof navigator === 'undefined' || navigator.onLine)) {
        await refreshCommunityData(handle);
      }
    }
    return res;
  };

  const handleDeleteImported = async (id: string) => {
    const target = repeaters.find((r) => r.id === id);
    const updated = repeaters.filter((r) => r.id !== id);
    setRepeaters(updated);
    await saveRepeaters(updated);
    if (target) {
      const nextDeleted = [
        target,
        ...recentlyDeleted.filter((item) => item.id !== target.id),
      ].slice(0, 25);
      setRecentlyDeleted(nextDeleted);
      saveRecentlyDeleted(nextDeleted);
    }
  };

  const handleRestoreRecentlyDeleted = async () => {
    if (recentlyDeleted.length === 0) return;
    await handleImportMerge(recentlyDeleted);
    setRecentlyDeleted([]);
    saveRecentlyDeleted([]);
  };

  const handleSaveSiteGps = async (
    update: SiteGpsUpdate
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    const hasCoords = update.latitude !== null && update.longitude !== null;

    if (update.publishForAllRiders && adminSession) {
      const targetSite = allMergedRepeaters.find((r) => r.id === update.id);
      if (!targetSite) {
        return { ok: false, error: 'Could not locate repeater record to publish.' };
      }
      const res = await upsertSharedRepeaterOverride(targetSite, {
        siteName: update.siteName,
        callsign: update.callsign,
        region: update.region,
        txTone: update.txTone,
        txToneType: update.txToneType,
        rxTone: update.rxTone,
        rxToneType: update.rxToneType,
        latitude: update.latitude,
        longitude: update.longitude,
        elevationFt: update.elevationFt,
        estimatedRangeMiles: update.estimatedRangeMiles,
        isRxOnly: update.isRxOnly,
        access: update.access,
        notes: update.notes,
      });

      if (!res.ok) {
        return { ok: false, error: res.error };
      }

      setSharedFieldOverrides((prev) => {
        const next = { ...prev, [res.override.key]: res.override };
        saveCachedRepeaterOverrides(next);
        return next;
      });

      setSyncBannerMessage(`Published "${update.siteName}" live for all riders`);
      window.setTimeout(() => setSyncBannerMessage(null), 5500);
      return { ok: true };
    }

    const applyUpdate = (r: Repeater): Repeater => ({
      ...r,
      siteName: update.siteName,
      region: update.region,
      txTone: update.txTone,
      txToneType: update.txToneType,
      rxTone: update.rxTone,
      rxToneType: update.rxToneType,
      access: update.access,
      latitude: update.latitude,
      longitude: update.longitude,
      elevationFt: update.elevationFt,
      estimatedRangeMiles: update.estimatedRangeMiles,
      hasCoordinates: hasCoords,
      isMobileChannel: hasCoords ? false : Boolean(r.isMobileChannel),
      isRxOnly: update.isRxOnly,
      offset: update.isRxOnly
        ? 0
        : hasCoords && isValidGmrsRepeaterFreq(r.outputFreq) && Math.abs(r.offset) < 0.01
          ? 5.0
          : r.offset,
      coordsAutoMatched: false,
      callsign: update.callsign,
      notes: update.notes,
    });

    const existsLocally = repeaters.some((r) => r.id === update.id);
    let updated: Repeater[];
    if (existsLocally) {
      updated = repeaters.map((r) => (r.id === update.id ? applyUpdate(r) : r));
    } else {
      const communityMatch = communityRepeaters.find((r) => r.id === update.id);
      updated = communityMatch ? [...repeaters, applyUpdate(communityMatch)] : repeaters;
    }

    setRepeaters(updated);
    await saveRepeaters(updated);
    return { ok: true };
  };

  const handleUpdateEstimatedRange = async (siteId: string, rangeMiles: number | null) => {
    const normalizedRange =
      typeof rangeMiles === 'number' &&
      Number.isFinite(rangeMiles) &&
      rangeMiles > 0 &&
      rangeMiles <= 250
        ? Math.round(rangeMiles * 10) / 10
        : null;

    const existsLocally = repeaters.some((r) => r.id === siteId);
    let updated: Repeater[];
    if (existsLocally) {
      updated = repeaters.map((r) =>
        r.id === siteId ? { ...r, estimatedRangeMiles: normalizedRange } : r
      );
    } else {
      const communityMatch = communityRepeaters.find((r) => r.id === siteId);
      updated = communityMatch
        ? [...repeaters, { ...communityMatch, estimatedRangeMiles: normalizedRange }]
        : repeaters;
    }

    setRepeaters(updated);
    await saveRepeaters(updated);
  };

  const handleToggleMobileChannel = async (id: string, isMobile: boolean) => {
    const updated = repeaters.map((r) => {
      if (r.id !== id) return r;
      if (isMobile) {
        return {
          ...r,
          isMobileChannel: true,
          latitude: null,
          longitude: null,
          elevationFt: null,
          hasCoordinates: false,
          coordsAutoMatched: false,
          offset: 0,
          region: r.region === 'CSV Import' ? 'Mobile / Trail' : r.region,
        };
      }
      return {
        ...r,
        isMobileChannel: false,
        offset: isValidGmrsRepeaterFreq(r.outputFreq) && Math.abs(r.offset) < 0.01 ? 5.0 : r.offset,
        region: r.region === 'Mobile / Trail' ? 'CSV Import' : r.region,
      };
    });
    setRepeaters(updated);
    await saveRepeaters(updated);
  };

  const handleAdminSignIn = async (
    email: string,
    password: string
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    const res = await signInAdmin(email, password);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    setAdminSession(res.session);
    const [inactiveRes, fieldOverridesRes] = await Promise.all([
      fetchInactiveOverridesFromSupabase(),
      fetchRepeaterOverridesFromSupabase(),
    ]);
    setSharedInactiveOverrides(inactiveRes.map);
    setSharedFieldOverrides(fieldOverridesRes.map);
    setSyncBannerMessage(`Admin mode active (${res.session.email})`);
    window.setTimeout(() => setSyncBannerMessage(null), 5000);
    return { ok: true };
  };

  const handleAdminSignOut = async () => {
    await signOutAdmin();
    setAdminSession(null);
    setShowInactive(false);
  };

  const handleSetSiteInactive = async (
    site: Repeater,
    nextInactive: boolean,
    reason?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!adminSession) {
      return { ok: false, error: 'Admin sign-in required.' };
    }

    const cleanReason = reason?.trim() ? reason.trim().slice(0, 160) : null;
    const nowIso = new Date().toISOString();
    const sharedKey = getRepeaterCheckKey(site);

    if (sharedKey) {
      const res = await setSharedRepeaterInactiveStatus(site, nextInactive, cleanReason ?? undefined);
      if (!res.ok) {
        return { ok: false, error: res.error };
      }

      setSharedInactiveOverrides((prev) => {
        const next = { ...prev };
        if (nextInactive) {
          next[res.key] = {
            key: res.key,
            reason: cleanReason,
            updatedAt: nowIso,
          };
        } else {
          delete next[res.key];
        }
        saveCachedInactiveOverrides(next);
        return next;
      });

      if (repeaters.some((r) => r.id === site.id)) {
        const updatedLocal = repeaters.map((r) =>
          r.id === site.id
            ? {
                ...r,
                isInactive: nextInactive,
                inactiveReason: nextInactive ? cleanReason : null,
                inactiveUpdatedAt: nowIso,
              }
            : r
        );
        setRepeaters(updatedLocal);
        await saveRepeaters(updatedLocal);
      }
    } else {
      const updatedLocal = repeaters.map((r) =>
        r.id === site.id
          ? {
              ...r,
              isInactive: nextInactive,
              inactiveReason: nextInactive ? cleanReason : null,
              inactiveUpdatedAt: nowIso,
            }
          : r
      );
      setRepeaters(updatedLocal);
      await saveRepeaters(updatedLocal);
    }

    setSyncBannerMessage(
      nextInactive
        ? `Marked "${site.siteName}" inactive`
        : `Reactivated "${site.siteName}"`
    );
    window.setTimeout(() => setSyncBannerMessage(null), 5000);
    return { ok: true };
  };

  const dynamicHeading =
    activeView === 'weather'
      ? 'NOAA Weather Radio'
      : inRangeOnly
        ? 'In-Range GMRS Repeaters'
        : 'Nearby GMRS Repeaters';

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F5F7] text-slate-900 dark:bg-[#0B0D10] dark:text-slate-100">
      <HeaderBar
        onOpenSettings={() => setIsSettingsOpen(true)}
        pendingSubmissionCount={pendingSubmissions.length}
      />

      <OfflineBanner />

      {syncBannerMessage && (
        <div
          role="status"
          className="border-b border-emerald-300 bg-emerald-50 px-4 py-2 text-center text-xs font-bold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-300"
        >
          {syncBannerMessage}
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-3.5 sm:px-6 sm:py-4 space-y-3">
        {/* Location-Agnostic Dynamic Header + Clean [ List View | Map View | Weather (WX) ] Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              {dynamicHeading}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {activeView === 'weather' ? (
                <span>7 standard US weather channels (162.400–162.550 MHz) · RX Only · Offline</span>
              ) : allMergedRepeaters.length === 0 ? (
                <span>Custom Repeater Database · Import CSV in Settings</span>
              ) : nearestKnownRepeater ? (
                <>
                  Nearest:{' '}
                  <span className="font-semibold text-slate-900 dark:text-amber-400">
                    {nearestKnownRepeater.siteName}
                  </span>{' '}
                  <span className="font-mono text-xs tabular-nums">
                    ({formatDistance(nearestKnownRepeater.distanceMiles!)}{' '}
                    {nearestKnownRepeater.cardinal})
                  </span>{' '}
                  · {totalSetupCount} {totalSetupCount === 1 ? 'setup' : 'setups'} loaded
                </>
              ) : (
                <span>
                  {totalSetupCount} {totalSetupCount === 1 ? 'setup' : 'setups'} loaded · Custom
                  Repeater Database
                </span>
              )}
            </p>
          </div>

          {/* List View / Map View / Weather (WX) Switcher */}
          <div
            role="tablist"
            aria-label="Primary app views"
            className="inline-flex items-center rounded-xl border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-[#14181F] shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'list'}
              onClick={() => setActiveView('list')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                activeView === 'list'
                  ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <List className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>List View</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'map'}
              onClick={() => setActiveView('map')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                activeView === 'map'
                  ? 'bg-slate-950 text-white dark:bg-amber-500 dark:text-slate-950'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <MapIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Map View</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'weather'}
              onClick={() => setActiveView('weather')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
                activeView === 'weather'
                  ? 'bg-sky-700 text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-700 hover:text-sky-900 dark:text-slate-300 dark:hover:text-sky-300'
              }`}
            >
              <CloudRain className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Weather (WX)</span>
            </button>
          </div>
        </div>

        {/* Compact Single-Row GPS Position & Elevation Status Bar */}
        {activeView !== 'weather' && (
          <RadioProfileBar
            locationPresetId={locationPresetId}
            userCoords={userCoords}
            userElevationFt={userElevationFt}
            elevationSourceLabel={elevationSourceLabel}
            onUserElevationChange={(elev) => {
              setUserElevationFt(elev);
              setElevationSourceLabel('Manual');
            }}
            gpsLoading={gpsLoading}
            gpsError={gpsError}
            isGpsTracking={isGpsTracking}
            lastGpsUpdatedAt={lastGpsUpdatedAt}
            onSelectLocationPreset={handleSelectLocationPreset}
            onRequestLiveGps={requestLiveGps}
          />
        )}

        {/* "What Am I Hearing?" Channel, Tone, In-Range & Type Filter */}
        {activeView !== 'weather' && (
          <FrequencyFilterBar
            selectedChannelKey={selectedChannelKey}
            onSelectChannelKey={setSelectedChannelKey}
            selectedTone={selectedTone}
            onSelectTone={setSelectedTone}
            availableTones={availableTones}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            showClosed={showClosed}
            onToggleShowClosed={() => setShowClosed((prev) => !prev)}
            closedCount={closedCount}
            hideRxOnly={hideRxOnly}
            onToggleHideRxOnly={() => {
              setHideRxOnly((prev) => {
                const next = !prev;
                if (next && channelTypeFilter === 'rx-only') {
                  setChannelTypeFilter('all');
                }
                return next;
              });
            }}
            rxOnlyCount={rxOnlyCount}
            inRangeOnly={inRangeOnly}
            onToggleInRangeOnly={() => {
              setInRangeOnly((prev) => {
                const next = !prev;
                if (next && needsGpsOnly) {
                  setNeedsGpsOnly(false);
                }
                return next;
              });
            }}
            maxRangeMiles={maxRangeMiles}
            needsGpsOnly={needsGpsOnly}
            onToggleNeedsGpsOnly={() => {
              setNeedsGpsOnly((prev) => {
                const next = !prev;
                if (next) {
                  setInRangeOnly(false);
                }
                return next;
              });
            }}
            missingGpsCount={missingGpsCount}
            channelTypeFilter={channelTypeFilter}
            onChangeChannelTypeFilter={(filter) => {
              setChannelTypeFilter(filter);
              if (filter === 'rx-only') {
                setHideRxOnly(false);
              }
            }}
            mobileChannelCount={mobileChannelCount}
            visibleGroupCount={groupedSetups.length}
            visibleSiteCount={displayedRepeaters.length}
            isAdmin={isAdmin}
            showInactive={showInactive}
            onToggleShowInactive={() => setShowInactive((prev) => !prev)}
            inactiveCount={inactiveCount}
            onClearFilters={() => {
              setSelectedChannelKey('all');
              setSelectedTone('all');
              setSearchQuery('');
              setNeedsGpsOnly(false);
              setHideRxOnly(false);
              setChannelTypeFilter('all');
            }}
          />
        )}

        {/* Active View: Weather (WX) OR Interactive Map OR Grouped Trail Cards */}
        {activeView === 'weather' ? (
          <WeatherTabView
            onShareNoaaWeather={(wx) => setSharingGroup(buildNoaaWeatherShareGroup(wx))}
            onExplainTerm={setActiveGlossaryTerm}
          />
        ) : !dbLoaded ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-56 rounded-2xl border border-slate-200 bg-white/70 p-5 animate-pulse dark:border-slate-800 dark:bg-[#14181F]"
              />
            ))}
          </div>
        ) : activeView === 'map' ? (
          <RepeaterMapView
            repeaters={displayedRepeaters}
            groupedSetups={groupedSetups}
            userCoords={userCoords}
            channelLabelMode={channelLabelMode}
            onOpenOfflineShare={(grp) => setSharingGroup(grp)}
            onEditSiteGps={(site) => setEditingSite(site)}
            onUpdateEstimatedRange={handleUpdateEstimatedRange}
            onExplainTerm={setActiveGlossaryTerm}
          />
        ) : groupedSetups.length > 0 ? (
          <div className="space-y-4">
            <section
              aria-label="Grouped GMRS channel setups sorted by closest site"
              className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3"
            >
              {groupedSetups.map((group, index) => (
                <TrailRepeaterCard
                  key={group.groupKey}
                  group={group}
                  channelLabelMode={channelLabelMode}
                  rigActivityMode={rigActivityMode}
                  isNearest={
                    index === 0 &&
                    group.closestDistanceMiles !== null &&
                    selectedChannelKey === 'all' &&
                    selectedTone === 'all' &&
                    !searchQuery &&
                    !needsGpsOnly &&
                    channelTypeFilter !== 'mobile'
                  }
                  onOpenOfflineShare={(grp) => setSharingGroup(grp)}
                  onEditSiteGps={(site) => setEditingSite(site)}
                  onUpdateEstimatedRange={handleUpdateEstimatedRange}
                  onToggleMobileChannel={handleToggleMobileChannel}
                  onDeleteImported={handleDeleteImported}
                  onExplainTerm={setActiveGlossaryTerm}
                  isAdmin={isAdmin}
                  onSetSiteInactive={handleSetSiteInactive}
                  onShareLocalToCommunity={handleShareLocalToCommunity}
                />
              ))}
            </section>

            {/* Subtle Secondary "+ Add Single Repeater" Card at Bottom of List View */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/80 px-4 py-3.5 dark:border-slate-700/80 dark:bg-[#14181F]/80">
              <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
                Don&apos;t see a repeater near you?
              </p>
              <button
                type="button"
                onClick={() => setSubmissionDraft({ kind: 'new-repeater' })}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-900 transition-colors hover:border-amber-400 hover:bg-amber-50 hover:text-amber-950 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:border-amber-500/60 dark:hover:bg-[#222936] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
              >
                <Plus className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>Add a Repeater</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-slate-800 dark:bg-[#14181F]">
            <Compass
              className="h-10 w-10 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            {allMergedRepeaters.length === 0 ? (
              <>
                <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
                  Custom Repeater Database Ready
                </h3>
                <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
                  Import your own CHIRP, myGMRS, or RepeaterBook CSV for any state—or load the
                  optional I-15 Corridor Starter Pack to explore the app right away.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsImportOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
                  >
                    <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Import CHIRP / Repeater CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleRegionalPack('southwest')}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936] cursor-pointer"
                  >
                    <MapPin className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                    <span>Enable Southwest Starter Pack (NV/AZ/UT)</span>
                  </button>
                </div>
              </>
            ) : inRangeOnly && allGroupedSetups.length > 0 ? (
              <>
                <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
                  No repeaters in range
                </h3>
                <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
                  None of your {allGroupedSetups.length}{' '}
                  {allGroupedSetups.length === 1 ? 'setup is' : 'setups are'} currently within{' '}
                  {maxRangeMiles} miles and UHF line-of-sight of your current position.
                </p>
                <button
                  type="button"
                  onClick={() => setInRangeOnly(false)}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
                >
                  <span>
                    Tap to show all {allGroupedSetups.length}{' '}
                    {allGroupedSetups.length === 1 ? 'setup' : 'setups'}
                  </span>
                </button>
              </>
            ) : (
              <>
                <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
                  {channelTypeFilter === 'mobile'
                    ? 'No Mobile / Trail channels saved yet'
                    : channelTypeFilter === 'rx-only'
                      ? 'No RX Only (Listen Only) channels saved yet'
                      : 'No repeaters match your current filter'}
                </h3>
                <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
                  {channelTypeFilter === 'mobile'
                    ? 'Import a CHIRP CSV with custom trail channels (like ADV, SIMPLEX, TRAIL, or TAC) or tap "Not a Repeater (Mobile)" on any unmatched channel.'
                    : channelTypeFilter === 'rx-only'
                      ? 'Import a CHIRP CSV with Duplex set to "off" (like NOAA Weather or scanner channels), toggle any site to RX Only in Edit GPS & Mode, or tap the Weather (WX) tab for all 7 NOAA frequencies.'
                      : 'Try clearing the channel, tone, type, or GPS filter, or toggle Closed repeaters if you are looking for a private club frequency.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedChannelKey('all');
                    setSelectedTone('all');
                    setSearchQuery('');
                    setNeedsGpsOnly(false);
                    setHideRxOnly(false);
                    setChannelTypeFilter('all');
                    setInRangeOnly(false);
                  }}
                  className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Show All Open Channels</span>
                </button>
              </>
            )}

            <div className="mt-6 w-full max-w-md border-t border-dashed border-slate-200 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSubmissionDraft({ kind: 'new-repeater' })}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 transition-colors hover:border-amber-400 hover:bg-amber-50 hover:text-amber-950 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:border-amber-500/60 dark:hover:bg-[#222936] cursor-pointer"
              >
                <span className="text-slate-500 dark:text-slate-400 font-normal">
                  Don&apos;t see a repeater near you?
                </span>
                <span className="inline-flex items-center gap-1 font-bold text-slate-950 dark:text-amber-400">
                  <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Add a Repeater</span>
                </span>
              </button>
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white/70 px-4 py-4 text-xs text-slate-500 dark:border-slate-800/80 dark:bg-[#0E1116]/70 dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <span>TrailRepeater GMRS · Offline-ready GMRS Repeater Directory</span>
          <span>FCC GMRS license required for transmit · Always identify with callsign</span>
        </div>
      </footer>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        themeMode={themeMode}
        resolvedTheme={resolvedTheme}
        onThemeModeChange={setThemeMode}
        channelLabelMode={channelLabelMode}
        onChannelLabelModeChange={setChannelLabelMode}
        rigActivityMode={rigActivityMode}
        onRigActivityModeChange={setRigActivityMode}
        maxRangeMiles={maxRangeMiles}
        onMaxRangeMilesChange={setMaxRangeMiles}
        enabledPacks={enabledPacks}
        onToggleRegionalPack={handleToggleRegionalPack}
        contributorHandle={contributorHandle}
        pendingSubmissions={pendingSubmissions}
        pendingSubmissionCount={pendingSubmissions.length}
        syncingOutbox={syncingOutbox}
        outboxSyncError={outboxSyncError}
        outboxSyncSuccess={syncBannerMessage}
        onSyncPendingNow={() => {
          void flushOfflineOutbox();
        }}
        onClearPendingSubmission={handleClearPendingSubmission}
        onClearAllPendingSubmissions={handleClearAllPendingSubmissions}
        onOpenCommunitySubmit={() => setSubmissionDraft({ kind: 'new-repeater' })}
        onOpenLeaderboard={() => {
          setIsLeaderboardOpen(true);
          if (typeof navigator === 'undefined' || navigator.onLine) {
            void refreshCommunityData();
          }
        }}
        onOpenOnboardingWizard={() => setIsOnboardingOpen(true)}
        repeaters={allMergedRepeaters}
        recentlyDeleted={recentlyDeleted}
        onOpenCsvImport={() => setIsImportOpen(true)}
        onRefreshBuiltInPacks={handleRefreshBuiltInPacks}
        onClearDatabase={handleClearDatabase}
        onRestoreRecentlyDeleted={handleRestoreRecentlyDeleted}
        onMergeDatabase={handleImportMerge}
        onReplaceDatabase={handleImportReplace}
        adminSession={adminSession}
        adminOverrideCount={Object.keys(sharedFieldOverrides).length}
        inactiveCount={inactiveCount}
        showInactive={showInactive}
        onToggleShowInactive={() => setShowInactive((prev) => !prev)}
        onAdminSignIn={handleAdminSignIn}
        onAdminSignOut={handleAdminSignOut}
      />

      <CsvImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        currentRepeaters={allMergedRepeaters}
        onImportMerge={handleImportMerge}
        onImportReplace={handleImportReplace}
        onResetStarter={handleResetStarter}
      />

      <EditSiteGpsModal
        site={editingSite}
        userCoords={userCoords}
        isAdmin={isAdmin}
        onClose={() => setEditingSite(null)}
        onSave={handleSaveSiteGps}
        onOpenCommunitySubmit={(draft) => setSubmissionDraft(draft)}
      />

      <CommunitySubmissionModal
        isOpen={submissionDraft !== null}
        prefill={submissionDraft}
        existingRepeaters={allKnownRepeatersForDuplicateCheck}
        userCoords={userCoords}
        contributorHandle={contributorHandle}
        onSaveContributorHandle={handleSaveContributorHandle}
        pendingSubmissionCount={pendingSubmissions.length}
        syncingOutbox={syncingOutbox}
        outboxSyncError={outboxSyncError}
        outboxSyncSuccess={syncBannerMessage}
        onSyncPendingNow={flushOfflineOutbox}
        onVerifyExistingRepeater={handleVerifyExistingRepeater}
        onSaveLocalOnly={handleSaveLocalOnlyRepeater}
        onClose={() => setSubmissionDraft(null)}
        onSubmitRepeater={handleCommunitySubmit}
      />

      <CommunityLeaderboardModal
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
        contributorHandle={contributorHandle}
        onSaveContributorHandle={handleSaveContributorHandle}
        leaderboardEntries={leaderboardEntries}
        leaderboardLoading={leaderboardLoading}
        leaderboardFromCache={leaderboardFromCache}
        onRefreshLeaderboard={() => {
          void refreshCommunityData();
        }}
        pendingSubmissions={pendingSubmissions}
        submittedHistory={submittedHistory}
        syncingOutbox={syncingOutbox}
        outboxSyncError={outboxSyncError}
        outboxSyncSuccess={syncBannerMessage}
        onSyncPendingNow={() => {
          void flushOfflineOutbox();
        }}
        onOpenNewSubmission={() => setSubmissionDraft({ kind: 'new-repeater' })}
        onClearPendingSubmission={handleClearPendingSubmission}
        onClearAllPendingSubmissions={handleClearAllPendingSubmissions}
      />

      <OfflineShareModal
        group={sharingGroup}
        channelLabelMode={channelLabelMode}
        rigActivityMode={rigActivityMode}
        onClose={() => setSharingGroup(null)}
      />

      <GmrsGlossaryModal
        activeTermId={activeGlossaryTerm}
        onSelectTerm={setActiveGlossaryTerm}
        onClose={() => setActiveGlossaryTerm(null)}
      />

      <OnboardingWizardModal
        isOpen={isOnboardingOpen}
        initialChannelLabelMode={channelLabelMode}
        initialRigActivityMode={rigActivityMode}
        initialContributorHandle={contributorHandle}
        onComplete={({
          channelLabelMode: nextLabelMode,
          rigActivityMode: nextRigMode,
          contributorHandle: nextHandle,
          enableLiveGps,
        }) => {
          setChannelLabelMode(nextLabelMode);
          setRigActivityMode(nextRigMode);
          if (nextHandle !== contributorHandle) {
            handleSaveContributorHandle(nextHandle);
          }
          setIsOnboardingOpen(false);
          if (enableLiveGps) {
            requestLiveGps();
          }
        }}
        onSkip={({
          channelLabelMode: nextLabelMode,
          rigActivityMode: nextRigMode,
          contributorHandle: nextHandle,
        }) => {
          setChannelLabelMode(nextLabelMode);
          setRigActivityMode(nextRigMode);
          if (nextHandle !== contributorHandle) {
            handleSaveContributorHandle(nextHandle);
          }
          setIsOnboardingOpen(false);
        }}
      />
    </div>
  );
}
