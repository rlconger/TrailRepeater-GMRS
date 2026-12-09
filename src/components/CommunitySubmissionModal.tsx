import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  CloudOff,
  Copy,
  Crosshair,
  ExternalLink,
  Loader2,
  Lock,
  Mail,
  Map as MapIcon,
  PlusCircle,
  Radio,
  RadioTower,
  Send,
  Trophy,
  UploadCloud,
  Volume2,
  X,
} from 'lucide-react';
import type {
  CommunitySubmission,
  CommunitySubmitResult,
  DuplicateMatchCandidate,
  OutboxSyncResult,
  SubmissionAccessStatus,
  SubmissionDraftPrefill,
  VerifyRepeaterResult,
} from '../types/community';
import type { Repeater, ToneType, UserCoordinates } from '../types/repeater';
import {
  buildGitHubIssueHref,
  buildSubmissionMailtoHref,
  findDuplicateRepeaterMatch,
  formatSubmissionPayload,
  getOrCreateContributorDeviceId,
} from '../utils/communityService';
import { fetchElevationFt } from '../utils/elevation';
import {
  formatDistance,
  parseLatitudeInput,
  parseLongitudeInput,
} from '../utils/geo';
import {
  formatToneDisplay,
  getPrivacyCode,
  GMRS_REPEATER_CHANNELS,
} from '../utils/radioTranslator';
import { MapPinPickerModal } from './MapPinPickerModal';

interface CommunitySubmissionModalProps {
  isOpen: boolean;
  prefill: SubmissionDraftPrefill | null;
  existingRepeaters: Repeater[];
  userCoords?: UserCoordinates | null;
  contributorHandle: string;
  onSaveContributorHandle: (handle: string) => void;
  pendingSubmissionCount: number;
  syncingOutbox: boolean;
  outboxSyncError: string | null;
  outboxSyncSuccess: string | null;
  onSyncPendingNow: () => Promise<OutboxSyncResult>;
  onVerifyExistingRepeater: (
    repeater: Repeater,
    contributorHandle: string
  ) => Promise<VerifyRepeaterResult>;
  onSaveLocalOnly: (repeater: Repeater) => Promise<void>;
  onClose: () => void;
  onSubmitRepeater: (
    submission: CommunitySubmission,
    alsoAddLocally: boolean
  ) => Promise<CommunitySubmitResult>;
}

/**
 * Full standard 50-tone CTCSS list from 67.0 Hz through 254.1 Hz.
 */
const STANDARD_CTCSS_TONES = [
  '67.0',
  '69.3',
  '71.9',
  '74.4',
  '77.0',
  '79.7',
  '82.5',
  '85.4',
  '88.5',
  '91.5',
  '94.8',
  '97.4',
  '100.0',
  '103.5',
  '107.2',
  '110.9',
  '114.8',
  '118.8',
  '123.0',
  '127.3',
  '131.8',
  '136.5',
  '141.3',
  '146.2',
  '151.4',
  '156.7',
  '159.8',
  '162.2',
  '165.5',
  '167.9',
  '171.3',
  '173.8',
  '177.3',
  '179.9',
  '183.5',
  '186.2',
  '189.9',
  '192.8',
  '196.6',
  '199.5',
  '203.5',
  '206.5',
  '210.7',
  '218.1',
  '225.7',
  '229.1',
  '233.6',
  '241.8',
  '250.3',
  '254.1',
];

function findMatchingGmrsPresetKey(freq?: number, offset?: number): string {
  if (typeof freq !== 'number') return '20/28'; // Default RPTR 20 / CH 28 (462.6750 MHz)
  const match = GMRS_REPEATER_CHANNELS.find((ch) => Math.abs(ch.outputFreq - freq) < 0.0015);
  if (match && (offset === undefined || Math.abs(offset - 5.0) < 0.1 || Math.abs(offset) < 0.01)) {
    return match.filterKey;
  }
  return 'custom';
}

function resolveInitialToneSelect(tone?: string, type?: ToneType): {
  selectValue: string;
  dtcsCode: string;
} {
  if (!tone || tone.toLowerCase() === 'none' || tone.toLowerCase() === 'csq' || type === 'CSQ') {
    return { selectValue: 'CSQ', dtcsCode: '' };
  }
  if (type === 'DCS') {
    return { selectValue: 'DTCS', dtcsCode: tone };
  }
  const normalized = Number.parseFloat(tone);
  if (!Number.isNaN(normalized)) {
    const exact = STANDARD_CTCSS_TONES.find((t) => Math.abs(Number.parseFloat(t) - normalized) < 0.05);
    if (exact) {
      return { selectValue: exact, dtcsCode: '' };
    }
  }
  return { selectValue: '141.3', dtcsCode: '' };
}

export const CommunitySubmissionModal: React.FC<CommunitySubmissionModalProps> = ({
  isOpen,
  prefill,
  existingRepeaters,
  userCoords,
  contributorHandle,
  onSaveContributorHandle,
  pendingSubmissionCount,
  syncingOutbox,
  outboxSyncError,
  outboxSyncSuccess,
  onSyncPendingNow,
  onVerifyExistingRepeater,
  onSaveLocalOnly,
  onClose,
  onSubmitRepeater,
}) => {
  const [repeaterName, setRepeaterName] = useState('');
  const [repeaterCallsign, setRepeaterCallsign] = useState('');
  const [stateRegion, setStateRegion] = useState('');
  const [channelPreset, setChannelPreset] = useState<string>('20/28');
  const [outputFreqStr, setOutputFreqStr] = useState('462.6750');
  const [offsetStr, setOffsetStr] = useState('5.0');
  const [isMobileSimplex, setIsMobileSimplex] = useState(false);

  // TX / RX Tone Dropdowns + "Match RX Tone to TX" quick toggle
  const [txToneSelect, setTxToneSelect] = useState<string>('141.3');
  const [txDtcsCode, setTxDtcsCode] = useState<string>('');
  const [matchRxToTx, setMatchRxToTx] = useState<boolean>(true);
  const [rxToneSelect, setRxToneSelect] = useState<string>('141.3');
  const [rxDtcsCode, setRxDtcsCode] = useState<string>('');

  // GPS Coordinates, Elevation & Estimated Range
  const [latStr, setLatStr] = useState('');
  const [lonStr, setLonStr] = useState('');
  const [elevStr, setElevStr] = useState('');
  const [rangeEnabled, setRangeEnabled] = useState(false);
  const [rangeStr, setRangeStr] = useState('');

  // Channel Mode & Contributor Handle
  const [accessStatus, setAccessStatus] = useState<SubmissionAccessStatus>('open');
  const [handle, setHandle] = useState(contributorHandle);
  const [notes, setNotes] = useState('');

  // UI & Async State
  const [locating, setLocating] = useState(false);
  const [fetchingElevation, setFetchingElevation] = useState(false);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingPrivate, setSavingPrivate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<CommunitySubmitResult | null>(null);
  const [savedLocalOnlyRepeater, setSavedLocalOnlyRepeater] = useState<Repeater | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);

  // Smart duplicate & misspelling detection state
  const [duplicateMatch, setDuplicateMatch] = useState<DuplicateMatchCandidate | null>(null);
  const [pendingDraftSubmission, setPendingDraftSubmission] =
    useState<CommunitySubmission | null>(null);
  const [verifyingExisting, setVerifyingExisting] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedRepeater, setVerifiedRepeater] = useState<{
    name: string;
    region: string;
    verifiedCount?: number;
  } | null>(null);

  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const kind = prefill?.kind ?? 'new-repeater';

  useEffect(() => {
    if (!isOpen) return;

    const initialPreset = findMatchingGmrsPresetKey(prefill?.outputFreq, prefill?.offset);
    setRepeaterName(prefill?.repeaterName ?? '');
    setRepeaterCallsign(prefill?.callsign ?? '');
    setStateRegion(prefill?.stateRegion ?? '');
    setChannelPreset(initialPreset);
    setOutputFreqStr(
      typeof prefill?.outputFreq === 'number' ? prefill.outputFreq.toFixed(4) : '462.6750'
    );
    setOffsetStr(
      typeof prefill?.offset === 'number' ? prefill.offset.toFixed(1) : '5.0'
    );
    setIsMobileSimplex(
      initialPreset === 'custom' &&
        typeof prefill?.offset === 'number' &&
        Math.abs(prefill.offset) < 0.01 &&
        prefill?.accessStatus !== 'rx-only'
    );

    const txInit = resolveInitialToneSelect(
      prefill?.txTone ?? '141.3',
      prefill?.txToneType ?? 'CTCSS'
    );
    const rxInit = resolveInitialToneSelect(
      prefill?.rxTone ?? prefill?.txTone ?? '141.3',
      prefill?.rxToneType ?? prefill?.txToneType ?? 'CTCSS'
    );
    setTxToneSelect(txInit.selectValue);
    setTxDtcsCode(txInit.dtcsCode);
    setRxToneSelect(rxInit.selectValue);
    setRxDtcsCode(rxInit.dtcsCode);
    setMatchRxToTx(
      txInit.selectValue === rxInit.selectValue && txInit.dtcsCode === rxInit.dtcsCode
    );

    setLatStr(
      typeof prefill?.latitude === 'number' ? prefill.latitude.toFixed(5) : ''
    );
    setLonStr(
      typeof prefill?.longitude === 'number' ? prefill.longitude.toFixed(5) : ''
    );
    setElevStr(
      typeof prefill?.elevationFt === 'number' ? String(prefill.elevationFt) : ''
    );
    const hasPrefillRange =
      typeof prefill?.estimatedRangeMiles === 'number' && prefill.estimatedRangeMiles > 0;
    setRangeEnabled(hasPrefillRange);
    setRangeStr(hasPrefillRange ? String(prefill.estimatedRangeMiles) : '');
    setAccessStatus(prefill?.accessStatus ?? 'open');
    setHandle(contributorHandle);
    setNotes(prefill?.notes ?? '');

    setError(null);
    setSubmitResult(null);
    setSavedLocalOnlyRepeater(null);
    setSubmitting(false);
    setSavingPrivate(false);
    setCopiedPayload(false);
    setLocating(false);
    setFetchingElevation(false);
    setIsMapPickerOpen(false);
    setDuplicateMatch(null);
    setPendingDraftSubmission(null);
    setVerifyingExisting(false);
    setVerifyError(null);
    setVerifiedRepeater(null);
  }, [isOpen, prefill, contributorHandle]);

  if (!isOpen) return null;

  const handleChannelPresetChange = (nextPreset: string) => {
    setChannelPreset(nextPreset);
    if (nextPreset === 'custom') {
      if (accessStatus !== 'rx-only') {
        setOffsetStr('0.0');
      }
      return;
    }
    const spec = GMRS_REPEATER_CHANNELS.find((ch) => ch.filterKey === nextPreset);
    if (spec) {
      setOutputFreqStr(spec.outputFreq.toFixed(4));
      setOffsetStr(accessStatus === 'rx-only' ? '0.0' : '5.0');
      setIsMobileSimplex(false);
    }
  };

  const handleUseMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setError('GPS is unavailable in this browser. Enter coordinates manually.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setLatStr(lat.toFixed(5));
        setLonStr(lon.toFixed(5));
        if (
          pos.coords.altitude !== null &&
          typeof pos.coords.altitude === 'number' &&
          !Number.isNaN(pos.coords.altitude) &&
          Number.isFinite(pos.coords.altitude)
        ) {
          const ft = Math.round(pos.coords.altitude * 3.28084);
          if (ft > 0) setElevStr(String(ft));
          setLocating(false);
        } else {
          setLocating(false);
          setFetchingElevation(true);
          try {
            const elevRes = await fetchElevationFt(lat, lon);
            if (elevRes) {
              setElevStr(String(elevRes.elevationFt));
            }
          } finally {
            setFetchingElevation(false);
          }
        }
      },
      () => {
        setLocating(false);
        setError('Could not read live GPS right now. Enter decimal coordinates manually.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
    );
  };

  const handleLookupElevation = async () => {
    const lat = parseLatitudeInput(latStr);
    const lon = parseLongitudeInput(lonStr);
    if (lat === null || lon === null) {
      setError('Enter valid Latitude & Longitude first to auto-lookup elevation.');
      return;
    }
    setFetchingElevation(true);
    setError(null);
    try {
      const elevRes = await fetchElevationFt(lat, lon);
      if (elevRes) {
        setElevStr(String(elevRes.elevationFt));
      } else {
        setError('Elevation lookup unavailable offline. Enter elevation manually or leave blank.');
      }
    } finally {
      setFetchingElevation(false);
    }
  };

  const resolveTonePair = (
    selectVal: string,
    dtcsVal: string
  ): { tone: string; toneType: ToneType } | null => {
    if (selectVal === 'CSQ') {
      return { tone: 'None', toneType: 'CSQ' };
    }
    if (selectVal === 'DTCS') {
      const cleaned = dtcsVal.trim().toUpperCase();
      if (!cleaned) return null;
      return { tone: cleaned, toneType: 'DCS' };
    }
    return { tone: selectVal, toneType: 'CTCSS' };
  };

  const parseAndValidateForm = (requireCommunityFields: boolean) => {
    setError(null);
    const cleanedName = repeaterName.trim();
    const cleanedCallsign = repeaterCallsign.trim().toUpperCase();
    const cleanedRegion = stateRegion.trim();
    const cleanedHandle = handle.trim();

    const cleanNum = (raw: string) => raw.replace(/mhz|°|deg|,|\s+/gi, '').trim();
    const parsedFreq = Number.parseFloat(cleanNum(outputFreqStr));
    const parsedOffset =
      accessStatus === 'rx-only' || isMobileSimplex
        ? 0
        : Number.parseFloat(cleanNum(offsetStr)) || 0;

    if (!cleanedName) {
      setError('Enter the Repeater / Site Name (e.g. "Mount Potosi").');
      return null;
    }

    if (requireCommunityFields && !cleanedHandle) {
      setError('Enter your Contributor Handle / Callsign to share with the community (or tap "Save Locally Only").');
      return null;
    }

    if (Number.isNaN(parsedFreq) || parsedFreq < 100 || parsedFreq > 999) {
      setError('Enter a valid frequency in MHz (e.g. 462.6750).');
      return null;
    }

    const txResolved = resolveTonePair(txToneSelect, txDtcsCode);
    if (!txResolved) {
      setError('Enter a valid TX DTCS code (e.g. 023 or 071) or pick a CTCSS tone.');
      return null;
    }

    const rxResolved = matchRxToTx
      ? txResolved
      : resolveTonePair(rxToneSelect, rxDtcsCode);
    if (!rxResolved) {
      setError('Enter a valid RX DTCS code (e.g. 023 or 071) or enable "Match RX Tone to TX".');
      return null;
    }

    let latitude: number | null = null;
    let longitude: number | null = null;
    if (!isMobileSimplex && (latStr.trim() || lonStr.trim())) {
      const latNum = parseLatitudeInput(latStr);
      const lonNum = parseLongitudeInput(lonStr);
      if (latNum === null || lonNum === null) {
        setError('Enter valid Latitude & Longitude (e.g. 35.5750, -114.2900 or 114.2900°W).');
        return null;
      }
      latitude = Number(latNum.toFixed(5));
      longitude = Number(lonNum.toFixed(5));
    }

    let elevationFt: number | null = null;
    if (!isMobileSimplex && elevStr.trim()) {
      const elevNum = Number.parseInt(elevStr.replace(/ft|feet|,|\s+/gi, '').trim(), 10);
      if (Number.isNaN(elevNum) || elevNum < -500 || elevNum > 25000) {
        setError('Enter a valid elevation in feet (optional).');
        return null;
      }
      elevationFt = elevNum;
    }

    let estimatedRangeMiles: number | null = null;
    if (!isMobileSimplex && rangeEnabled && rangeStr.trim()) {
      const rangeNum = Number.parseFloat(rangeStr.trim().replace(/[~a-z\s,]/gi, ''));
      if (Number.isNaN(rangeNum) || rangeNum <= 0 || rangeNum > 250) {
        setError('Enter an estimated range between 0.5 and 250 miles (e.g. 10 or 34.8).');
        return null;
      }
      estimatedRangeMiles = Math.round(rangeNum * 10) / 10;
    }

    if (cleanedHandle) {
      onSaveContributorHandle(cleanedHandle);
    }

    return {
      cleanedName,
      cleanedCallsign,
      cleanedRegion: cleanedRegion || (isMobileSimplex ? 'Mobile / Trail' : 'Local'),
      cleanedHandle,
      outputFreq: Number(parsedFreq.toFixed(4)),
      offset: Number(parsedOffset.toFixed(2)),
      txTone: txResolved.tone,
      txToneType: txResolved.toneType,
      rxTone: rxResolved.tone,
      rxToneType: rxResolved.toneType,
      latitude,
      longitude,
      elevationFt,
      estimatedRangeMiles,
      notes: notes.trim() || undefined,
    };
  };

  /**
   * Primary action: Save locally AND Share with Community (Supabase)
   * Runs Physical + RF + Fuzzy Name duplicate detection first.
   */
  const handleSaveAndShareCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || savingPrivate) return;

    const validated = parseAndValidateForm(true);
    if (!validated) return;

    const submission: CommunitySubmission = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind,
      contributorDeviceId: getOrCreateContributorDeviceId(),
      contributorHandle: validated.cleanedHandle,
      callsign: validated.cleanedCallsign || validated.cleanedHandle.toUpperCase(),
      repeaterName: validated.cleanedName,
      stateRegion: validated.cleanedRegion,
      outputFreq: validated.outputFreq,
      offset: validated.offset,
      txTone: validated.txTone,
      txToneType: validated.txToneType,
      rxTone: validated.rxTone,
      rxToneType: validated.rxToneType,
      latitude: validated.latitude,
      longitude: validated.longitude,
      elevationFt: validated.elevationFt,
      estimatedRangeMiles: validated.estimatedRangeMiles,
      accessStatus,
      notes: validated.notes,
      createdAt: new Date().toISOString(),
      syncStatus: isOnline ? 'pending-sync' : 'queued-offline',
    };

    // Smart duplicate & misspelling check before inserting into Supabase
    const possibleMatch = findDuplicateRepeaterMatch(
      {
        repeaterName: submission.repeaterName,
        outputFreq: submission.outputFreq,
        txTone: submission.txTone,
        txToneType: submission.txToneType,
        latitude: submission.latitude,
        longitude: submission.longitude,
      },
      existingRepeaters
    );

    if (possibleMatch) {
      setDuplicateMatch(possibleMatch);
      setPendingDraftSubmission(submission);
      setVerifyError(null);
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSubmitRepeater(submission, true);
      setSubmitResult(result);
    } finally {
      setSubmitting(false);
    }
  };

  /**
   * Secondary action: Save Locally Only (Private) — never uploads to Supabase.
   */
  const handleSaveLocallyOnly = async () => {
    if (submitting || savingPrivate) return;

    const validated = parseAndValidateForm(false);
    if (!validated) return;

    const hasCoords = validated.latitude !== null && validated.longitude !== null;
    const localRepeater: Repeater = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      callsign: validated.cleanedCallsign || validated.cleanedHandle.toUpperCase() || 'LOCAL',
      siteName: validated.cleanedName,
      region: validated.cleanedRegion,
      outputFreq: validated.outputFreq,
      offset: validated.offset,
      txTone: validated.txTone,
      txToneType: validated.txToneType,
      rxTone: validated.rxTone,
      rxToneType: validated.rxToneType,
      latitude: validated.latitude,
      longitude: validated.longitude,
      elevationFt: validated.elevationFt,
      estimatedRangeMiles: validated.estimatedRangeMiles,
      hasCoordinates: hasCoords,
      isMobileChannel: isMobileSimplex,
      isRxOnly: accessStatus === 'rx-only',
      access: 'Open',
      notes: validated.notes ?? 'Saved privately on this device.',
      source: 'imported',
    };

    setSavingPrivate(true);
    try {
      await onSaveLocalOnly(localRepeater);
      setSavedLocalOnlyRepeater(localRepeater);
    } finally {
      setSavingPrivate(false);
    }
  };

  const handleConfirmExistingActive = async () => {
    if (!duplicateMatch || !pendingDraftSubmission || verifyingExisting) return;
    setVerifyingExisting(true);
    setVerifyError(null);
    try {
      const res = await onVerifyExistingRepeater(
        duplicateMatch.repeater,
        pendingDraftSubmission.contributorHandle
      );
      if (res.ok) {
        setVerifiedRepeater({
          name: duplicateMatch.repeater.siteName,
          region: duplicateMatch.repeater.region,
          verifiedCount: res.verifiedCount,
        });
        setDuplicateMatch(null);
        setPendingDraftSubmission(null);
      } else {
        setVerifyError(
          res.errorMessage || 'Could not verify existing repeater right now. Please try again.'
        );
      }
    } finally {
      setVerifyingExisting(false);
    }
  };

  const handleSubmitDifferentTowerAnyway = async () => {
    if (!pendingDraftSubmission || submitting) return;
    const flaggedSubmission: CommunitySubmission = {
      ...pendingDraftSubmission,
      status: 'pending',
    };
    setSubmitting(true);
    setVerifyError(null);
    try {
      const result = await onSubmitRepeater(flaggedSubmission, true);
      setDuplicateMatch(null);
      setPendingDraftSubmission(null);
      setSubmitResult(result);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetrySyncFromModal = async () => {
    const res = await onSyncPendingNow();
    if (submitResult && res.remainingCount === 0 && res.syncedCount > 0) {
      setSubmitResult({
        submission: { ...submitResult.submission, syncStatus: 'synced' },
        syncedToSupabase: true,
        errorMessage: undefined,
      });
    } else if (submitResult && res.errorMessage) {
      setSubmitResult({
        ...submitResult,
        errorMessage: res.errorMessage,
      });
    }
  };

  const savedSubmission = submitResult?.submission ?? null;

  const handleCopyPayload = async () => {
    if (!savedSubmission) return;
    try {
      await navigator.clipboard.writeText(formatSubmissionPayload([savedSubmission]));
      setCopiedPayload(true);
      window.setTimeout(() => setCopiedPayload(false), 2400);
    } catch {
      setError('Could not access clipboard. You can still use Email or GitHub below.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="community-submit-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[93vh] w-full max-w-lg flex-col rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-700 dark:bg-[#14181F]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <PlusCircle
              className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2
                id="community-submit-title"
                className="text-base font-bold text-slate-950 dark:text-slate-50 truncate"
              >
                {kind === 'gps-fix' ? 'Submit Repeater / GPS Fix' : 'Add a Repeater'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Save privately or share live with TrailRepeater GMRS · Works offline
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add Repeater modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Private Local-Only Save Confirmation */}
        {savedLocalOnlyRepeater ? (
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            <div className="rounded-2xl border border-sky-300 bg-sky-50/90 p-4 dark:border-sky-500/45 dark:bg-sky-950/35">
              <div className="flex items-start gap-2.5">
                <Lock
                  className="mt-0.5 h-5 w-5 shrink-0 text-sky-700 dark:text-sky-400"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-950 dark:text-slate-50">
                    Saved Locally Only (Private)
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    <strong>{savedLocalOnlyRepeater.siteName}</strong> (
                    {savedLocalOnlyRepeater.outputFreq.toFixed(4)} MHz ·{' '}
                    {formatToneDisplay(
                      savedLocalOnlyRepeater.txTone,
                      savedLocalOnlyRepeater.txToneType
                    )}
                    ) has been saved to this device only and was not uploaded to the community
                    directory.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : verifiedRepeater ? (
          /* Verified Existing Repeater Screen (Duplicate Avoided) */
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/90 p-4 dark:border-emerald-500/45 dark:bg-emerald-950/35">
              <div className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-950 dark:text-slate-50">
                    Verified! Thanks for keeping the database clean
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    Confirmed <strong>{verifiedRepeater.name}</strong> ({verifiedRepeater.region}) is
                    active on-air—no duplicate entry was created.
                    {typeof verifiedRepeater.verifiedCount === 'number' &&
                      verifiedRepeater.verifiedCount > 1 && (
                        <>
                          {' '}
                          Now verified by{' '}
                          <strong>{verifiedRepeater.verifiedCount} riders</strong>.
                        </>
                      )}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : duplicateMatch && pendingDraftSubmission ? (
          /* "Possible Match Found" Duplicate Confirmation Card */
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            <div className="rounded-2xl border border-amber-400/90 bg-amber-50/90 p-4 space-y-3 dark:border-amber-500/50 dark:bg-amber-950/30">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-sm font-extrabold text-slate-950 dark:text-slate-50">
                      Possible Match Found
                    </h3>
                    <span className="rounded-md bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold text-amber-950 dark:bg-amber-500/25 dark:text-amber-200">
                      {duplicateMatch.matchType === 'physical-rf'
                        ? 'Physical + RF Match'
                        : 'Similar Name + Frequency'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {duplicateMatch.reason}. Is this the same repeater tower already in TrailRepeater
                    GMRS?
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-amber-300/80 bg-white p-3.5 space-y-2 dark:border-amber-500/35 dark:bg-[#14181F]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Existing Official Name
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <RadioTower
                        className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                        aria-hidden="true"
                      />
                      <span className="text-sm font-extrabold text-slate-950 dark:text-slate-50">
                        {duplicateMatch.repeater.siteName}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                      {duplicateMatch.repeater.region}
                      {duplicateMatch.repeater.callsign
                        ? ` · ${duplicateMatch.repeater.callsign}`
                        : ''}
                    </div>
                  </div>
                  {typeof duplicateMatch.repeater.verifiedCount === 'number' &&
                    duplicateMatch.repeater.verifiedCount > 1 && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Verified by {duplicateMatch.repeater.verifiedCount} riders</span>
                      </span>
                    )}
                </div>

                <div className="grid grid-cols-1 gap-2 border-t border-slate-200 pt-2.5 sm:grid-cols-2 dark:border-slate-800">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Frequency / Tone
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {duplicateMatch.repeater.outputFreq.toFixed(4)} MHz{' '}
                      {duplicateMatch.repeater.isRxOnly
                        ? '(RX Only)'
                        : `(+${duplicateMatch.repeater.offset.toFixed(1)} MHz)`}
                    </div>
                    <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      TX{' '}
                      {formatToneDisplay(
                        duplicateMatch.repeater.txTone,
                        duplicateMatch.repeater.txToneType
                      )}{' '}
                      / RX{' '}
                      {formatToneDisplay(
                        duplicateMatch.repeater.rxTone,
                        duplicateMatch.repeater.rxToneType
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Distance from Submitted GPS
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-amber-300">
                      {duplicateMatch.distanceMiles !== null
                        ? `${formatDistance(duplicateMatch.distanceMiles)} away`
                        : 'GPS coordinates not provided'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Your entry: &ldquo;{pendingDraftSubmission.repeaterName}&rdquo;
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {verifyError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-800 dark:border-red-500/45 dark:bg-red-950/50 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="break-words font-mono text-[11px] font-normal">
                  {verifyError}
                </span>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleConfirmExistingActive}
                disabled={verifyingExisting || submitting}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {verifyingExisting ? (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                    <span>Verifying Repeater...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Confirm Existing Repeater is Active (+1 Point)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSubmitDifferentTowerAnyway}
                disabled={verifyingExisting || submitting}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-900 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936] cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                    <span>Submitting for Review...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>It&apos;s a Different Tower — Submit Anyway</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setDuplicateMatch(null);
                  setPendingDraftSubmission(null);
                  setVerifyError(null);
                }}
                disabled={verifyingExisting || submitting}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Edit Form</span>
              </button>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Submitting anyway flags as pending review
              </span>
            </div>
          </div>
        ) : savedSubmission && submitResult ? (
          /* Community Sync Confirmation Screen */
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            <div
              className={`rounded-2xl border p-4 ${
                submitResult.syncedToSupabase
                  ? 'border-emerald-300 bg-emerald-50/90 dark:border-emerald-500/45 dark:bg-emerald-950/35'
                  : 'border-amber-300 bg-amber-50/90 dark:border-amber-500/45 dark:bg-amber-950/35'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {submitResult.syncedToSupabase ? (
                  <Trophy
                    className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <CloudOff
                    className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-slate-950 dark:text-slate-50">
                    {submitResult.syncedToSupabase
                      ? 'Submitted! +1 Leaderboard Point'
                      : 'Saved Locally & Queued Offline — Will sync automatically'}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {submitResult.syncedToSupabase ? (
                      <>
                        <strong>{savedSubmission.repeaterName}</strong> (
                        {savedSubmission.stateRegion}) is now saved on your device and live in the
                        community directory under <strong>{savedSubmission.contributorHandle}</strong>.
                      </>
                    ) : (
                      <>
                        <strong>{savedSubmission.repeaterName}</strong> (
                        {savedSubmission.stateRegion}) is saved on your device and queued in your
                        offline outbox to upload automatically when signal returns.
                      </>
                    )}
                  </p>
                  {!submitResult.syncedToSupabase && submitResult.errorMessage && (
                    <div
                      role="alert"
                      className="mt-2.5 flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-500/45 dark:bg-red-950/50 dark:text-red-300"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <div className="min-w-0 break-words">
                        <div className="font-bold">Supabase Insert Error:</div>
                        <div className="mt-0.5 font-mono text-[11px] font-normal leading-relaxed">
                          {submitResult.errorMessage}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {submitResult.syncedToSupabase ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-[#0E1116] dark:text-slate-300">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {savedSubmission.outputFreq.toFixed(4)} MHz ·{' '}
                    {savedSubmission.accessStatus === 'rx-only'
                      ? 'RX Only'
                      : `+${savedSubmission.offset.toFixed(1)} MHz`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPayload}
                  className="inline-flex items-center gap-1 font-semibold text-amber-700 hover:text-amber-900 dark:text-amber-400 cursor-pointer shrink-0"
                >
                  {copiedPayload ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy Summary</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleRetrySyncFromModal}
                  disabled={syncingOutbox}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {syncingOutbox ? (
                    <>
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                      <span>Syncing to Supabase...</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Sync Now / Retry Upload</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleCopyPayload}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
                >
                  {copiedPayload ? (
                    <>
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Copied Submission Payload!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Copy Submission Payload (JSON + Text)</span>
                    </>
                  )}
                </button>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <a
                    href={buildSubmissionMailtoHref([savedSubmission])}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936]"
                  >
                    <Mail
                      className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                    <span>Send via Email</span>
                  </a>

                  <a
                    href={buildGitHubIssueHref([savedSubmission])}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936]"
                  >
                    <ExternalLink
                      className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
                      aria-hidden="true"
                    />
                    <span>Submit on GitHub</span>
                  </a>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Main Trail-Friendly "Add Single Repeater" Form */
          <form onSubmit={handleSaveAndShareCommunity} className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
              {pendingSubmissionCount > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/85 p-3 space-y-2 dark:border-amber-500/45 dark:bg-amber-950/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-950 dark:text-amber-200">
                      <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        {pendingSubmissionCount} Pending{' '}
                        {pendingSubmissionCount === 1 ? 'Submission' : 'Submissions'} in Outbox
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRetrySyncFromModal}
                      disabled={syncingOutbox}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                    >
                      {syncingOutbox ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          <span>Syncing...</span>
                        </>
                      ) : (
                        <>
                          <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Sync Now</span>
                        </>
                      )}
                    </button>
                  </div>
                  {outboxSyncError && (
                    <div
                      role="alert"
                      className="flex items-start gap-1.5 rounded-lg border border-red-300 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-800 dark:border-red-500/45 dark:bg-red-950/50 dark:text-red-300"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="break-words font-mono text-[11px] font-normal">
                        {outboxSyncError}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {outboxSyncSuccess && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 dark:border-emerald-500/45 dark:bg-emerald-950/35 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{outboxSyncSuccess}</span>
                </div>
              )}

              {!isOnline && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-300">
                  <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    You are offline — community shares save locally now and auto-sync with signal.
                  </span>
                </div>
              )}

              {/* 1. Repeater / Site Name (Required) + Callsign (Optional) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="add-site-name"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Repeater / Site Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="add-site-name"
                    type="text"
                    required
                    value={repeaterName}
                    onChange={(e) => setRepeaterName(e.target.value)}
                    placeholder="e.g. Mount Potosi"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="add-callsign"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Callsign <span className="font-normal text-slate-400">opt</span>
                  </label>
                  <input
                    id="add-callsign"
                    type="text"
                    value={repeaterCallsign}
                    onChange={(e) => setRepeaterCallsign(e.target.value.toUpperCase())}
                    placeholder="WRKP550"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 font-mono text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                  />
                </div>
              </div>

              {/* State / Region */}
              <div>
                <label
                  htmlFor="add-region"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  State / Region / Area{' '}
                  <span className="font-normal text-slate-400">(e.g. Moab, UT or Big Bear, CA)</span>
                </label>
                <input
                  id="add-region"
                  type="text"
                  value={stateRegion}
                  onChange={(e) => setStateRegion(e.target.value)}
                  placeholder="e.g. Las Vegas, NV"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                />
              </div>

              {/* 2. Standard GMRS Repeater Channel Dropdown + Custom Option */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0E1116]">
                <div>
                  <label
                    htmlFor="add-gmrs-channel"
                    className="mb-1 block text-xs font-bold text-slate-800 dark:text-slate-200"
                  >
                    GMRS Channel / Frequency
                  </label>
                  <select
                    id="add-gmrs-channel"
                    value={channelPreset}
                    onChange={(e) => handleChannelPresetChange(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 font-mono text-xs sm:text-sm font-semibold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                  >
                    {GMRS_REPEATER_CHANNELS.map((ch) => (
                      <option key={ch.filterKey} value={ch.filterKey}>
                        RPTR {ch.standardChannel} / CH {ch.bankChannel} ({ch.outputFreq.toFixed(4)} MHz · +5.0)
                      </option>
                    ))}
                    <option value="custom">Custom / Simplex / Mobile Frequency...</option>
                  </select>
                </div>

                {channelPreset === 'custom' && (
                  <div className="space-y-2 pt-0.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="add-custom-freq"
                          className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                        >
                          Frequency (MHz)
                        </label>
                        <input
                          id="add-custom-freq"
                          type="text"
                          inputMode="decimal"
                          required
                          value={outputFreqStr}
                          onChange={(e) => setOutputFreqStr(e.target.value)}
                          placeholder="462.6000"
                          className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="add-custom-offset"
                          className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                        >
                          Offset (MHz)
                        </label>
                        <input
                          id="add-custom-offset"
                          type="text"
                          inputMode="decimal"
                          disabled={accessStatus === 'rx-only' || isMobileSimplex}
                          value={
                            accessStatus === 'rx-only'
                              ? '0.0 (RX Only)'
                              : isMobileSimplex
                                ? '0.0 (Simplex)'
                                : offsetStr
                          }
                          onChange={(e) => setOffsetStr(e.target.value)}
                          placeholder="0.0 or 5.0"
                          className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 disabled:opacity-60 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isMobileSimplex}
                        onChange={(e) => {
                          setIsMobileSimplex(e.target.checked);
                          if (e.target.checked) setOffsetStr('0.0');
                        }}
                        className="h-4 w-4 rounded accent-amber-600"
                      />
                      <span>Mobile / Trail Simplex channel (no fixed tower GPS required)</span>
                    </label>
                  </div>
                )}

                {/* 3. Channel Mode: TX / RX (Two-Way) vs. RX Only (Listen Only) */}
                <div>
                  <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Channel Mode
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Channel transmit mode"
                    className="grid grid-cols-2 gap-2"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={accessStatus === 'open'}
                      onClick={() => {
                        setAccessStatus('open');
                        if (channelPreset !== 'custom') setOffsetStr('5.0');
                      }}
                      className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        accessStatus === 'open'
                          ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                          : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-300'
                      }`}
                    >
                      <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>TX / RX (Two-Way)</span>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={accessStatus === 'rx-only'}
                      onClick={() => {
                        setAccessStatus('rx-only');
                        setOffsetStr('0.0');
                      }}
                      className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                        accessStatus === 'rx-only'
                          ? 'border-amber-500 bg-amber-500 text-slate-950 dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                          : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-300'
                      }`}
                    >
                      <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>RX Only (Listen Only)</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 4. TX Tone & RX Tone Dropdowns + "Match RX Tone to TX" quick toggle */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0E1116]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    TX &amp; RX Squelch Tones (CTCSS / DTCS)
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={matchRxToTx}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setMatchRxToTx(checked);
                        if (checked) {
                          setRxToneSelect(txToneSelect);
                          setRxDtcsCode(txDtcsCode);
                        }
                      }}
                      className="h-4 w-4 rounded accent-amber-600"
                    />
                    <span>Match RX Tone to TX</span>
                  </label>
                </div>

                <div className={`grid gap-2.5 ${matchRxToTx ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                  {/* TX Tone */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="add-tx-tone-select"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                    >
                      {matchRxToTx ? 'TX & RX Tone' : 'TX Tone (Uplink)'}
                    </label>
                    <select
                      id="add-tx-tone-select"
                      value={txToneSelect}
                      onChange={(e) => {
                        const next = e.target.value;
                        setTxToneSelect(next);
                        if (matchRxToTx) setRxToneSelect(next);
                      }}
                      className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 font-mono text-xs font-semibold text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                    >
                      <option value="CSQ">None / CSQ (Carrier Open)</option>
                      <optgroup label="Standard CTCSS Tones (67.0 – 254.1 Hz)">
                        {STANDARD_CTCSS_TONES.map((tone) => {
                          const code = getPrivacyCode(tone, 'CTCSS');
                          return (
                            <option key={tone} value={tone}>
                              {tone} Hz{code ? ` · ${code}` : ''}
                            </option>
                          );
                        })}
                      </optgroup>
                      <option value="DTCS">Custom DTCS / DCS Code...</option>
                    </select>

                    {txToneSelect === 'DTCS' && (
                      <input
                        type="text"
                        value={txDtcsCode}
                        onChange={(e) => {
                          setTxDtcsCode(e.target.value);
                          if (matchRxToTx) setRxDtcsCode(e.target.value);
                        }}
                        placeholder="Enter DTCS code (e.g. 023 or 071)"
                        className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                      />
                    )}
                  </div>

                  {/* Independent RX Tone (when Match RX Tone to TX is unchecked) */}
                  {!matchRxToTx && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="add-rx-tone-select"
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                      >
                        RX Tone (Downlink)
                      </label>
                      <select
                        id="add-rx-tone-select"
                        value={rxToneSelect}
                        onChange={(e) => setRxToneSelect(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 font-mono text-xs font-semibold text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                      >
                        <option value="CSQ">None / CSQ (Carrier Open)</option>
                        <optgroup label="Standard CTCSS Tones (67.0 – 254.1 Hz)">
                          {STANDARD_CTCSS_TONES.map((tone) => {
                            const code = getPrivacyCode(tone, 'CTCSS');
                            return (
                              <option key={tone} value={tone}>
                                {tone} Hz{code ? ` · ${code}` : ''}
                              </option>
                            );
                          })}
                        </optgroup>
                        <option value="DTCS">Custom DTCS / DCS Code...</option>
                      </select>

                      {rxToneSelect === 'DTCS' && (
                        <input
                          type="text"
                          value={rxDtcsCode}
                          onChange={(e) => setRxDtcsCode(e.target.value)}
                          placeholder="Enter RX DTCS code (e.g. 023)"
                          className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* 5. GPS Coordinates & Elevation + Prominent "Use My Current GPS Location" Button */}
              {!isMobileSimplex && (
                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0E1116]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      GPS Coordinates &amp; Elevation
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleUseMyLocation}
                        disabled={locating}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-amber-700 disabled:opacity-60 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
                      >
                        <Crosshair
                          className={`h-3.5 w-3.5 shrink-0 ${locating ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{locating ? 'Getting GPS...' : 'Use Current GPS'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setIsMapPickerOpen(true);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-500/70 bg-sky-50 px-2.5 py-1.5 text-xs font-bold text-sky-950 hover:bg-sky-100 dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25 cursor-pointer"
                      >
                        <MapIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Pick on Map</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label
                        htmlFor="add-lat-input"
                        className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                      >
                        Latitude
                      </label>
                      <input
                        id="add-lat-input"
                        type="text"
                        value={latStr}
                        onChange={(e) => setLatStr(e.target.value)}
                        placeholder="35.9672"
                        className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="add-lon-input"
                        className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                      >
                        Longitude (-)
                      </label>
                      <input
                        id="add-lon-input"
                        type="text"
                        value={lonStr}
                        onChange={(e) => setLonStr(e.target.value)}
                        placeholder="-115.5019"
                        className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-1">
                        <label
                          htmlFor="add-elev-input"
                          className="text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                        >
                          Elev (ft)
                        </label>
                        {latStr.trim() && lonStr.trim() && (
                          <button
                            type="button"
                            onClick={handleLookupElevation}
                            disabled={fetchingElevation}
                            className="inline-flex items-center gap-0.5 rounded px-1 text-[10px] font-bold text-sky-700 hover:bg-sky-50 disabled:opacity-50 dark:text-sky-400 dark:hover:bg-sky-950/50 cursor-pointer"
                            title="Auto-lookup ground elevation for these coordinates"
                          >
                            {fetchingElevation ? (
                              <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />
                            ) : null}
                            <span>{fetchingElevation ? '...' : 'Auto'}</span>
                          </button>
                        )}
                      </div>
                      <input
                        id="add-elev-input"
                        type="text"
                        inputMode="numeric"
                        value={elevStr}
                        onChange={(e) => setElevStr(e.target.value)}
                        placeholder="8514"
                        className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                      />
                    </div>
                  </div>

                  {(() => {
                    const parsedLon = parseLongitudeInput(lonStr);
                    if (
                      parsedLon !== null &&
                      parsedLon > 50 &&
                      (!userCoords || userCoords.longitude < 0)
                    ) {
                      const fixedLon = -Math.abs(parsedLon);
                      return (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200">
                          <span>
                            <strong>{parsedLon.toFixed(4)}°E</strong> is in the Eastern Hemisphere.
                            US longitudes need a minus sign (<strong>°W</strong>).
                          </span>
                          <button
                            type="button"
                            onClick={() => setLonStr(fixedLon.toFixed(5))}
                            className="rounded-md bg-amber-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-amber-700 cursor-pointer whitespace-nowrap"
                          >
                            Fix to {fixedLon.toFixed(4)} (°W)
                          </button>
                        </div>
                      );
                    }
                    return null;
                  })()}

                  {/* Optional Estimated Range (~ mi) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rangeEnabled}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setRangeEnabled(checked);
                          if (!checked) setRangeStr('');
                        }}
                        className="h-4 w-4 rounded border-slate-300 accent-amber-600 dark:border-slate-600 dark:accent-amber-500 cursor-pointer"
                      />
                      <span>Set Estimated Range (~ mi)</span>
                    </label>

                    {rangeEnabled && (
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                          ~
                        </span>
                        <input
                          id="add-range-input"
                          type="text"
                          inputMode="decimal"
                          value={rangeStr}
                          onChange={(e) => setRangeStr(e.target.value)}
                          placeholder="e.g. 34.8"
                          className="min-h-[36px] w-24 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs font-bold tabular-nums text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                        />
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          mi
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 6. Contributor Handle / Callsign (pre-filled from localStorage) */}
              <div>
                <label
                  htmlFor="add-handle-input"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Your Contributor Handle / Callsign{' '}
                  <span className="font-normal text-slate-400">(for community credit &amp; leaderboard)</span>
                </label>
                <input
                  id="add-handle-input"
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="e.g. WRKP550 or DesertJeep"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                />
              </div>

              {/* Coverage Notes */}
              <div>
                <label
                  htmlFor="add-notes-input"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Trail / Coverage Notes <span className="font-normal text-slate-400">optional</span>
                </label>
                <textarea
                  id="add-notes-input"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Coverage corridor, linked status, or access details"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300"
                >
                  {error}
                </p>
              )}
            </div>

            {/* Footer: Two Clear Submit Actions (Save & Share with Community vs. Save Locally Only) */}
            <div className="space-y-2 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <button
                type="submit"
                disabled={submitting || savingPrivate}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                    <span>Checking &amp; Sharing...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isOnline
                        ? 'Save & Share with Community (Supabase)'
                        : 'Save & Queue for Community (Offline)'}
                    </span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveLocallyOnly}
                  disabled={submitting || savingPrivate}
                  className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936] cursor-pointer"
                >
                  {savingPrivate ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                      <span>Save Locally Only (Private)</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting || savingPrivate}
                  className="min-h-[42px] rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      <MapPinPickerModal
        isOpen={isMapPickerOpen}
        siteLabel={repeaterName.trim() || undefined}
        initialCoords={(() => {
          const lat = parseLatitudeInput(latStr);
          const lon = parseLongitudeInput(lonStr);
          if (lat !== null && lon !== null) {
            return { latitude: lat, longitude: lon };
          }
          return null;
        })()}
        userCoords={userCoords}
        estimatedRangeMiles={(() => {
          if (!rangeEnabled) return null;
          const r = Number.parseFloat(rangeStr.trim().replace(/[~a-z\s,]/gi, ''));
          return !Number.isNaN(r) && r > 0 ? r : null;
        })()}
        onConfirm={({ latitude, longitude, elevationFt }) => {
          setLatStr(latitude.toFixed(5));
          setLonStr(longitude.toFixed(5));
          if (elevationFt !== null) {
            setElevStr(String(elevationFt));
          }
          setError(null);
        }}
        onClose={() => setIsMapPickerOpen(false)}
      />
    </div>
  );
};
