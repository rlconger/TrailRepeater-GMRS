import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CloudOff,
  Copy,
  Crosshair,
  ExternalLink,
  Loader2,
  Mail,
  Radio,
  Send,
  Trophy,
  UploadCloud,
  Volume2,
  X,
} from 'lucide-react';
import type {
  CommunitySubmission,
  CommunitySubmitResult,
  OutboxSyncResult,
  SubmissionAccessStatus,
  SubmissionDraftPrefill,
} from '../types/community';
import type { ToneType } from '../types/repeater';
import {
  buildGitHubIssueHref,
  buildSubmissionMailtoHref,
  formatSubmissionPayload,
  getOrCreateContributorDeviceId,
} from '../utils/communityService';
import { GMRS_REPEATER_CHANNELS } from '../utils/radioTranslator';

interface CommunitySubmissionModalProps {
  isOpen: boolean;
  prefill: SubmissionDraftPrefill | null;
  contributorHandle: string;
  onSaveContributorHandle: (handle: string) => void;
  pendingSubmissionCount: number;
  syncingOutbox: boolean;
  outboxSyncError: string | null;
  outboxSyncSuccess: string | null;
  onSyncPendingNow: () => Promise<OutboxSyncResult>;
  onClose: () => void;
  onSubmitRepeater: (
    submission: CommunitySubmission,
    alsoAddLocally: boolean
  ) => Promise<CommunitySubmitResult>;
}

const COMMON_CTCSS_TONES = [
  '67.0',
  '71.9',
  '74.4',
  '77.0',
  '82.5',
  '88.5',
  '94.8',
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
  '162.2',
  '167.9',
  '173.8',
  '179.9',
  '186.2',
  '192.8',
  '203.5',
  '210.7',
  '225.7',
  '250.3',
];

export const CommunitySubmissionModal: React.FC<CommunitySubmissionModalProps> = ({
  isOpen,
  prefill,
  contributorHandle,
  onSaveContributorHandle,
  pendingSubmissionCount,
  syncingOutbox,
  outboxSyncError,
  outboxSyncSuccess,
  onSyncPendingNow,
  onClose,
  onSubmitRepeater,
}) => {
  const [handle, setHandle] = useState(contributorHandle);
  const [repeaterName, setRepeaterName] = useState('');
  const [stateRegion, setStateRegion] = useState('');
  const [outputFreqStr, setOutputFreqStr] = useState('462.6750');
  const [offsetStr, setOffsetStr] = useState('5.0');
  const [toneType, setToneType] = useState<ToneType>('CTCSS');
  const [txTone, setTxTone] = useState('141.3');
  const [rxTone, setRxTone] = useState('141.3');
  const [latStr, setLatStr] = useState('');
  const [lonStr, setLonStr] = useState('');
  const [elevStr, setElevStr] = useState('');
  const [accessStatus, setAccessStatus] = useState<SubmissionAccessStatus>('open');
  const [notes, setNotes] = useState('');
  const [alsoAddLocally, setAlsoAddLocally] = useState(true);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<CommunitySubmitResult | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);

  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const kind = prefill?.kind ?? 'new-repeater';

  useEffect(() => {
    if (!isOpen) return;
    setHandle(contributorHandle);
    setRepeaterName(prefill?.repeaterName ?? '');
    setStateRegion(prefill?.stateRegion ?? '');
    setOutputFreqStr(
      typeof prefill?.outputFreq === 'number' ? prefill.outputFreq.toFixed(4) : '462.6750'
    );
    setOffsetStr(
      typeof prefill?.offset === 'number' ? prefill.offset.toFixed(1) : '5.0'
    );
    setToneType(prefill?.txToneType ?? 'CTCSS');
    setTxTone(prefill?.txTone ?? '141.3');
    setRxTone(prefill?.rxTone ?? prefill?.txTone ?? '141.3');
    setLatStr(
      typeof prefill?.latitude === 'number' ? prefill.latitude.toFixed(5) : ''
    );
    setLonStr(
      typeof prefill?.longitude === 'number' ? prefill.longitude.toFixed(5) : ''
    );
    setElevStr(
      typeof prefill?.elevationFt === 'number' ? String(prefill.elevationFt) : ''
    );
    setAccessStatus(prefill?.accessStatus ?? 'open');
    setNotes(prefill?.notes ?? '');
    setAlsoAddLocally(kind === 'new-repeater');
    setError(null);
    setSubmitResult(null);
    setSubmitting(false);
    setCopiedPayload(false);
    setLocating(false);
  }, [isOpen, prefill, contributorHandle, kind]);

  if (!isOpen) return null;

  const handleUseMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setError('GPS is unavailable in this browser. Enter coordinates manually.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatStr(pos.coords.latitude.toFixed(5));
        setLonStr(pos.coords.longitude.toFixed(5));
        if (
          pos.coords.altitude !== null &&
          typeof pos.coords.altitude === 'number' &&
          !Number.isNaN(pos.coords.altitude)
        ) {
          const ft = Math.round(pos.coords.altitude * 3.28084);
          if (ft > 0) setElevStr(String(ft));
        }
        setLocating(false);
      },
      () => {
        setLocating(false);
        setError('Could not read live GPS right now. Enter decimal coordinates manually.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const cleanedHandle = handle.trim();
    const cleanedName = repeaterName.trim();
    const cleanedRegion = stateRegion.trim();
    const cleanNum = (raw: string) => raw.replace(/mhz|°|deg|,|\s+/gi, '').trim();
    const parsedFreq = Number.parseFloat(cleanNum(outputFreqStr));
    const parsedOffset =
      accessStatus === 'rx-only' ? 0 : Number.parseFloat(cleanNum(offsetStr)) || 0;

    if (!cleanedHandle) {
      setError('Enter your GMRS Callsign or Trail Handle so we can credit your submission.');
      return;
    }
    if (!cleanedName) {
      setError('Enter the Repeater Name or mountain peak.');
      return;
    }
    if (!cleanedRegion) {
      setError('Enter the State / Region (e.g. "Moab, UT" or "Big Bear, CA").');
      return;
    }
    if (Number.isNaN(parsedFreq) || parsedFreq < 100 || parsedFreq > 999) {
      setError('Enter a valid frequency in MHz (e.g. 462.6750).');
      return;
    }

    let latitude: number | null = null;
    let longitude: number | null = null;
    if (latStr.trim() || lonStr.trim()) {
      const latNum = Number.parseFloat(cleanNum(latStr));
      const lonNum = Number.parseFloat(cleanNum(lonStr));
      if (
        Number.isNaN(latNum) ||
        Number.isNaN(lonNum) ||
        Math.abs(latNum) > 90 ||
        Math.abs(lonNum) > 180
      ) {
        setError('Enter valid decimal Latitude (-90..90) and Longitude (-180..180).');
        return;
      }
      latitude = Number(latNum.toFixed(5));
      longitude = Number(lonNum.toFixed(5));
    }

    let elevationFt: number | null = null;
    if (elevStr.trim()) {
      const elevNum = Number.parseInt(elevStr.replace(/ft|feet|,|\s+/gi, '').trim(), 10);
      if (Number.isNaN(elevNum) || elevNum < -500 || elevNum > 25000) {
        setError('Enter a valid elevation in feet (optional).');
        return;
      }
      elevationFt = elevNum;
    }

    onSaveContributorHandle(cleanedHandle);

    const effectiveTxTone = toneType === 'CSQ' ? 'None' : txTone.trim() || 'None';
    const effectiveRxTone = toneType === 'CSQ' ? 'None' : rxTone.trim() || effectiveTxTone;

    const submission: CommunitySubmission = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind,
      contributorDeviceId: getOrCreateContributorDeviceId(),
      contributorHandle: cleanedHandle,
      callsign: (prefill?.callsign || cleanedHandle).trim().toUpperCase(),
      repeaterName: cleanedName,
      stateRegion: cleanedRegion,
      outputFreq: Number(parsedFreq.toFixed(4)),
      offset: Number(parsedOffset.toFixed(2)),
      txTone: effectiveTxTone,
      txToneType: effectiveTxTone === 'None' ? 'CSQ' : toneType,
      rxTone: effectiveRxTone,
      rxToneType: effectiveRxTone === 'None' ? 'CSQ' : toneType,
      latitude,
      longitude,
      elevationFt,
      accessStatus,
      notes: notes.trim() || undefined,
      createdAt: new Date().toISOString(),
      syncStatus: isOnline ? 'pending-sync' : 'queued-offline',
    };

    setSubmitting(true);
    try {
      const result = await onSubmitRepeater(submission, alsoAddLocally);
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
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-700 dark:bg-[#14181F]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <Send
              className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2
                id="community-submit-title"
                className="text-base font-bold text-slate-950 dark:text-slate-50 truncate"
              >
                {kind === 'gps-fix' ? 'Submit Repeater / GPS Fix' : 'Submit New Repeater'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Syncs live to community directory · Queues automatically when offline
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close submission modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Confirmation Screen */}
        {savedSubmission && submitResult ? (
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
                      : 'Queued Offline — Will sync automatically when online'}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {submitResult.syncedToSupabase ? (
                      <>
                        <strong>{savedSubmission.repeaterName}</strong> (
                        {savedSubmission.stateRegion}) is now live in the community directory under{' '}
                        <strong>{savedSubmission.contributorHandle}</strong>. Your repeater list and
                        leaderboard have been updated.
                      </>
                    ) : (
                      <>
                        <strong>{savedSubmission.repeaterName}</strong> (
                        {savedSubmission.stateRegion}) was saved to your offline outbox under{' '}
                        <strong>{savedSubmission.contributorHandle}</strong> and will upload
                        automatically the moment your device regains signal.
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
              /* Retry Sync + Offline Fallback Share Actions */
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
          <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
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
                    You are offline — submission will queue locally and auto-sync when signal
                    returns.
                  </span>
                </div>
              )}

              {/* Contributor Handle / Callsign */}
              <div>
                <label
                  htmlFor="sub-handle-input"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Contributor Handle / Callsign{' '}
                  <span className="font-normal text-slate-400">(saved on device)</span>
                </label>
                <input
                  id="sub-handle-input"
                  type="text"
                  required
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="e.g. WRKP550 or DesertJeep"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                />
              </div>

              {/* Repeater Name & State / Region */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="sub-name-input"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Repeater Name / Peak
                  </label>
                  <input
                    id="sub-name-input"
                    type="text"
                    required
                    value={repeaterName}
                    onChange={(e) => setRepeaterName(e.target.value)}
                    placeholder="e.g. Mount Elden"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="sub-region-input"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    State / Region
                  </label>
                  <input
                    id="sub-region-input"
                    type="text"
                    required
                    value={stateRegion}
                    onChange={(e) => setStateRegion(e.target.value)}
                    placeholder="e.g. Flagstaff, AZ"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Access Status (Open vs RX Only) */}
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Access Status
                </span>
                <div
                  role="radiogroup"
                  aria-label="Repeater access status"
                  className="grid grid-cols-2 gap-2"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={accessStatus === 'open'}
                    onClick={() => {
                      setAccessStatus('open');
                      if (offsetStr === '0.0' || offsetStr === '0') setOffsetStr('5.0');
                    }}
                    className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                      accessStatus === 'open'
                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                        : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300'
                    }`}
                  >
                    <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Open (TX / RX)</span>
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
                        : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300'
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>RX Only (Listen Only)</span>
                  </button>
                </div>
              </div>

              {/* Frequency & Offset */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="sub-freq-input"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Output Frequency (MHz)
                  </label>
                  <input
                    id="sub-freq-input"
                    list="gmrs-rptr-freqs"
                    type="text"
                    inputMode="decimal"
                    required
                    value={outputFreqStr}
                    onChange={(e) => setOutputFreqStr(e.target.value)}
                    placeholder="462.6750"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                  />
                  <datalist id="gmrs-rptr-freqs">
                    {GMRS_REPEATER_CHANNELS.map((ch) => (
                      <option key={ch.filterKey} value={ch.outputFreq.toFixed(4)}>
                        RPTR {ch.standardChannel} / CH {ch.bankChannel}
                      </option>
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="sub-offset-input"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Offset (MHz)
                  </label>
                  <input
                    id="sub-offset-input"
                    type="text"
                    inputMode="decimal"
                    disabled={accessStatus === 'rx-only'}
                    value={accessStatus === 'rx-only' ? '0.0 (RX Only)' : offsetStr}
                    onChange={(e) => setOffsetStr(e.target.value)}
                    placeholder="+5.0"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 font-mono text-sm tabular-nums text-slate-900 disabled:opacity-60 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                  />
                </div>
              </div>

              {/* TX / RX Tone or DTCS */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor="sub-tone-type"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Tone Type
                  </label>
                  <select
                    id="sub-tone-type"
                    value={toneType}
                    onChange={(e) => setToneType(e.target.value as ToneType)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs font-semibold text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                  >
                    <option value="CTCSS">CTCSS (PL)</option>
                    <option value="DCS">DTCS (DCS)</option>
                    <option value="CSQ">None (CSQ)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="sub-tx-tone"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    TX Tone
                  </label>
                  <input
                    id="sub-tx-tone"
                    list="common-ctcss-tones"
                    type="text"
                    disabled={toneType === 'CSQ'}
                    value={toneType === 'CSQ' ? 'None' : txTone}
                    onChange={(e) => {
                      setTxTone(e.target.value);
                      if (rxTone === txTone) setRxTone(e.target.value);
                    }}
                    placeholder={toneType === 'DCS' ? '023' : '141.3'}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 font-mono text-sm tabular-nums text-slate-900 disabled:opacity-60 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                  />
                  <datalist id="common-ctcss-tones">
                    {COMMON_CTCSS_TONES.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="sub-rx-tone"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    RX Tone
                  </label>
                  <input
                    id="sub-rx-tone"
                    list="common-ctcss-tones"
                    type="text"
                    disabled={toneType === 'CSQ'}
                    value={toneType === 'CSQ' ? 'None' : rxTone}
                    onChange={(e) => setRxTone(e.target.value)}
                    placeholder={toneType === 'DCS' ? '023' : '141.3'}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 font-mono text-sm tabular-nums text-slate-900 disabled:opacity-60 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Coordinates + Live GPS button + Elevation */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-[#0E1116]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    GPS Coordinates &amp; Elevation
                  </span>
                  <button
                    type="button"
                    onClick={handleUseMyLocation}
                    disabled={locating}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-amber-500/60 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300 cursor-pointer"
                  >
                    <Crosshair
                      className={`h-3.5 w-3.5 shrink-0 ${locating ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{locating ? 'Locating...' : 'Use Live GPS'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label
                      htmlFor="sub-lat-input"
                      className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                    >
                      Latitude
                    </label>
                    <input
                      id="sub-lat-input"
                      type="text"
                      inputMode="decimal"
                      value={latStr}
                      onChange={(e) => setLatStr(e.target.value)}
                      placeholder="37.1358"
                      className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sub-lon-input"
                      className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                    >
                      Longitude
                    </label>
                    <input
                      id="sub-lon-input"
                      type="text"
                      inputMode="decimal"
                      value={lonStr}
                      onChange={(e) => setLonStr(e.target.value)}
                      placeholder="-113.8442"
                      className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sub-elev-input"
                      className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                    >
                      Elev (ft)
                    </label>
                    <input
                      id="sub-elev-input"
                      type="text"
                      inputMode="numeric"
                      value={elevStr}
                      onChange={(e) => setElevStr(e.target.value)}
                      placeholder="8500"
                      className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label
                  htmlFor="sub-notes-input"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Coverage Notes <span className="font-normal text-slate-400">optional</span>
                </label>
                <textarea
                  id="sub-notes-input"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Trail coverage, linked status, or access details"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
                />
              </div>

              {kind === 'new-repeater' && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoAddLocally}
                    onChange={(e) => setAlsoAddLocally(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-600"
                  />
                  <span>Also keep a copy in my local repeater list immediately</span>
                </label>
              )}

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300"
                >
                  {error}
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-600 px-5 py-2 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-60 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{isOnline ? 'Submit to Community' : 'Queue Offline Submission'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
