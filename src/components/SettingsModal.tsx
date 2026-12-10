import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CloudOff,
  Database,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  Loader2,
  LogOut,
  MapPin,
  Moon,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Settings,
  Share2,
  ShieldCheck,
  SignalHigh,
  Sparkles,
  Sun,
  SunMoon,
  Trash2,
  Trophy,
  Upload,
  UploadCloud,
  X,
} from 'lucide-react';
import { REGIONAL_PACKS_VERSION, WESTERN_US_PACKS } from '../data/regionalPacks';
import type { CommunitySubmission } from '../types/community';
import type {
  ChannelLabelMode,
  RegionalPackId,
  Repeater,
  ResolvedTheme,
  RigActivityMode,
  ThemeMode,
} from '../types/repeater';
import type { AdminSession } from '../utils/adminStatus';
import { isGenericBaseChannelEntry } from '../utils/csvParser';
import {
  CHANNEL_LABEL_OPTIONS,
  getRigActivityDirectLabel,
  RIG_ACTIVITY_OPTIONS,
} from '../utils/radioTranslator';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  onThemeModeChange: (mode: ThemeMode) => void;
  channelLabelMode: ChannelLabelMode;
  onChannelLabelModeChange: (mode: ChannelLabelMode) => void;
  rigActivityMode: RigActivityMode;
  onRigActivityModeChange: (mode: RigActivityMode) => void;
  maxRangeMiles: number;
  onMaxRangeMilesChange: (miles: number) => void;
  enabledPacks: RegionalPackId[];
  onToggleRegionalPack: (packId: RegionalPackId) => Promise<void>;
  contributorHandle: string;
  pendingSubmissions: CommunitySubmission[];
  pendingSubmissionCount: number;
  syncingOutbox: boolean;
  outboxSyncError: string | null;
  outboxSyncSuccess: string | null;
  onSyncPendingNow: () => void;
  onClearPendingSubmission: (id: string) => void;
  onClearAllPendingSubmissions: () => void;
  onOpenCommunitySubmit: () => void;
  onOpenLeaderboard: () => void;
  onOpenOnboardingWizard: () => void;
  repeaters: Repeater[];
  recentlyDeleted: Repeater[];
  onOpenCsvImport: () => void;
  onRefreshBuiltInPacks: () => Promise<void>;
  onClearDatabase: () => Promise<void>;
  onRestoreRecentlyDeleted: () => Promise<void>;
  onMergeDatabase: (incoming: Repeater[]) => Promise<void>;
  onReplaceDatabase: (incoming: Repeater[]) => Promise<void>;
  adminSession: AdminSession | null;
  adminOverrideCount: number;
  inactiveCount: number;
  showInactive: boolean;
  onToggleShowInactive: () => void;
  onAdminSignIn: (
    email: string,
    password: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  onAdminSignOut: () => Promise<void>;
}

interface BackupPayload {
  format: 'trailrepeater-gmrs-backup-v1';
  exportedAt: string;
  repeaterCount: number;
  repeaters: Repeater[];
}

function parseSharedJsonDatabase(rawText: string): Repeater[] | null {
  try {
    const parsed = JSON.parse(rawText);

    if (parsed && Array.isArray(parsed.repeaters)) {
      const valid: Repeater[] = parsed.repeaters.filter(
        (r: unknown): r is Repeater =>
          Boolean(
            r &&
              typeof r === 'object' &&
              typeof (r as Repeater).siteName === 'string' &&
              typeof (r as Repeater).outputFreq === 'number' &&
              !isGenericBaseChannelEntry(r as Repeater)
          )
      );
      return valid.map((r: Repeater, i: number) => ({
        ...r,
        id: r.id || `sync-${Date.now()}-${i}`,
        latitude:
          typeof r.latitude === 'number' && !Number.isNaN(r.latitude) ? r.latitude : null,
        longitude:
          typeof r.longitude === 'number' && !Number.isNaN(r.longitude) ? r.longitude : null,
        elevationFt:
          typeof r.elevationFt === 'number' && !Number.isNaN(r.elevationFt)
            ? r.elevationFt
            : null,
        hasCoordinates:
          typeof r.latitude === 'number' &&
          typeof r.longitude === 'number' &&
          !Number.isNaN(r.latitude) &&
          !Number.isNaN(r.longitude),
        isMobileChannel: Boolean(r.isMobileChannel),
        isRxOnly: Boolean(r.isRxOnly),
      }));
    }

    if (Array.isArray(parsed)) {
      const valid: Repeater[] = parsed.filter(
        (r: unknown): r is Repeater =>
          Boolean(
            r &&
              typeof r === 'object' &&
              typeof (r as Repeater).siteName === 'string' &&
              typeof (r as Repeater).outputFreq === 'number' &&
              !isGenericBaseChannelEntry(r as Repeater)
          )
      );
      if (valid.length > 0) return valid;
    }

    return null;
  } catch {
    return null;
  }
}

const THEME_OPTIONS: {
  id: ThemeMode;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'auto', title: 'Auto', subtitle: 'Day / Night', icon: SunMoon },
  { id: 'day', title: 'Day Mode', subtitle: 'Light', icon: Sun },
  { id: 'night', title: 'Night Mode', subtitle: 'Dark', icon: Moon },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  themeMode,
  resolvedTheme,
  onThemeModeChange,
  channelLabelMode,
  onChannelLabelModeChange,
  rigActivityMode,
  onRigActivityModeChange,
  maxRangeMiles,
  onMaxRangeMilesChange,
  enabledPacks,
  onToggleRegionalPack,
  contributorHandle,
  pendingSubmissions,
  pendingSubmissionCount,
  syncingOutbox,
  outboxSyncError,
  outboxSyncSuccess,
  onSyncPendingNow,
  onClearPendingSubmission,
  onClearAllPendingSubmissions,
  onOpenCommunitySubmit,
  onOpenLeaderboard,
  onOpenOnboardingWizard,
  repeaters,
  recentlyDeleted,
  onOpenCsvImport,
  onRefreshBuiltInPacks,
  onClearDatabase,
  onRestoreRecentlyDeleted,
  onMergeDatabase,
  onReplaceDatabase,
  adminSession,
  adminOverrideCount,
  inactiveCount,
  showInactive,
  onToggleShowInactive,
  onAdminSignIn,
  onAdminSignOut,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [incomingRepeaters, setIncomingRepeaters] = useState<Repeater[] | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Admin Sign-In local UI state
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  if (!isOpen) return null;

  const withGpsCount = repeaters.filter((r) => r.hasCoordinates).length;
  const mobileCount = repeaters.filter((r) => r.isMobileChannel).length;
  const missingGpsCount = repeaters.filter(
    (r) => !r.hasCoordinates && !r.isMobileChannel
  ).length;

  const buildBackupJson = () => {
    const payload: BackupPayload = {
      format: 'trailrepeater-gmrs-backup-v1',
      exportedAt: new Date().toISOString(),
      repeaterCount: repeaters.length,
      repeaters,
    };
    return JSON.stringify(payload, null, 2);
  };

  const getBackupFileName = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    return `trailrepeater-gmrs-backup-${dateStamp}.json`;
  };

  const triggerDownload = (jsonStr: string, fileName: string) => {
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleShareOrExportFullDb = async () => {
    setError(null);
    const jsonStr = buildBackupJson();
    const fileName = getBackupFileName();

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([jsonStr], fileName, { type: 'application/json' });
        const canShareFiles =
          typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

        if (canShareFiles) {
          await navigator.share({
            title: 'TrailRepeater GMRS Full Database',
            text: `TrailRepeater GMRS database (${repeaters.length} channels, ${withGpsCount} with GPS). Load via Settings > Offline Group Sync.`,
            files: [file],
          });
          setStatusMessage(`Shared ${fileName} via AirDrop / Quick Share.`);
          return;
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    triggerDownload(jsonStr, fileName);
    setStatusMessage(`Exported ${fileName} (${repeaters.length} channels).`);
  };

  const handleDownloadOnly = () => {
    setError(null);
    const jsonStr = buildBackupJson();
    const fileName = getBackupFileName();
    triggerDownload(jsonStr, fileName);
    setStatusMessage(`Downloaded ${fileName} locally.`);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setStatusMessage(null);
    setLoadedFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseSharedJsonDatabase(String(reader.result ?? ''));
      if (!parsed || parsed.length === 0) {
        setIncomingRepeaters(null);
        setError(
          'Could not read channels from this JSON file. Make sure it was exported from TrailRepeater GMRS.'
        );
        return;
      }
      setIncomingRepeaters(parsed);
    };
    reader.readAsText(file);
  };

  const handleConfirmSync = async (mode: 'merge' | 'replace') => {
    if (!incomingRepeaters || incomingRepeaters.length === 0) return;
    if (mode === 'merge') {
      await onMergeDatabase(incomingRepeaters);
    } else {
      await onReplaceDatabase(incomingRepeaters);
    }
    const count = incomingRepeaters.length;
    setIncomingRepeaters(null);
    setLoadedFileName(null);
    setError(null);
    setStatusMessage(
      mode === 'merge'
        ? `Merged ${count} channels into your offline database.`
        : `Replaced local database with ${count} channels.`
    );
  };

  const handleRestoreDeletedClick = async () => {
    const count = recentlyDeleted.length;
    if (count === 0) return;
    setError(null);
    await onRestoreRecentlyDeleted();
    setStatusMessage(
      `Restored ${count} recently deleted ${count === 1 ? 'channel' : 'channels'}.`
    );
  };

  const handleTogglePackClick = async (packId: RegionalPackId) => {
    setError(null);
    setConfirmClear(false);
    const pack = WESTERN_US_PACKS.find((p) => p.id === packId);
    const willEnable = !enabledPacks.includes(packId);
    await onToggleRegionalPack(packId);
    if (pack) {
      setStatusMessage(
        willEnable
          ? `Enabled ${pack.name} (${pack.statesLabel}) — ${pack.repeaters.length} repeaters added.`
          : `Disabled ${pack.name} (${pack.statesLabel}) starter pack.`
      );
    }
  };

  const handleConfirmClearDatabase = async () => {
    setError(null);
    await onClearDatabase();
    setConfirmClear(false);
    setStatusMessage('Cleared all repeaters. Toggle a regional pack or import a CHIRP CSV anytime.');
  };

  const incomingGpsCount = incomingRepeaters
    ? incomingRepeaters.filter((r) => r.hasCoordinates).length
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-700 dark:bg-[#14181F]">
        {/* Mobile bottom-sheet grab handle */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <div className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-3.5 sm:py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <Settings
              className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2
                id="settings-modal-title"
                className="text-base font-bold text-slate-950 dark:text-slate-50 truncate"
              >
                Settings &amp; Data
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Theme, radio labeling, rig profile, CSV &amp; offline sync
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings and Data"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Quick Setup Wizard / App Tour Re-Run Banner Button */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenOnboardingWizard();
            }}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-left transition-colors hover:border-amber-400 hover:bg-amber-100/80 dark:border-amber-500/45 dark:bg-amber-500/15 dark:hover:border-amber-400 dark:hover:bg-amber-500/20 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
          >
            <span className="flex items-center gap-3 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
                <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-950 dark:text-amber-200">
                  Re-run Setup Wizard / App Tour
                </span>
                <span className="block text-xs text-slate-600 dark:text-amber-300/85 truncate">
                  Switch radio labeling, rig profile, or walk a friend through the app
                </span>
              </span>
            </span>
            <ChevronRight
              className="h-4.5 w-4.5 shrink-0 text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            />
          </button>

          {/* 1. Display Theme */}
          <section aria-labelledby="settings-theme-heading" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="settings-theme-heading"
                className="text-sm font-bold text-slate-950 dark:text-slate-100"
              >
                Display Theme
              </h3>
              {themeMode === 'auto' && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Active: {resolvedTheme === 'night' ? 'Night Mode' : 'Day Mode'}
                </span>
              )}
            </div>

            <div
              role="radiogroup"
              aria-label="Display theme"
              className="grid grid-cols-3 gap-2"
            >
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onThemeModeChange(opt.id)}
                    className={`flex min-h-[68px] flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                      active
                        ? 'border-amber-600 bg-amber-50 text-amber-950 dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700/90 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936]'
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 shrink-0 ${
                        active
                          ? 'text-amber-700 dark:text-slate-950'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="mt-1.5 text-xs font-bold leading-none whitespace-nowrap">
                      {opt.title}
                    </span>
                    <span
                      className={`mt-1 text-[10px] font-medium leading-none whitespace-nowrap ${
                        active
                          ? 'text-amber-800 dark:text-slate-900'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {opt.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* 2. Radio Channel Labeling */}
          <section aria-labelledby="settings-channel-label-heading" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="settings-channel-label-heading"
                className="flex items-center gap-1.5 text-sm font-bold text-slate-950 dark:text-slate-100"
              >
                <Radio className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>Radio Channel Labeling</span>
              </h3>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                462.550–462.725 MHz
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="Select universal GMRS channel numbering format"
              className="grid grid-cols-1 gap-2 sm:grid-cols-3"
            >
              {CHANNEL_LABEL_OPTIONS.map((opt) => {
                const active = channelLabelMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChannelLabelModeChange(opt.id)}
                    className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                      active
                        ? 'border-slate-950 bg-slate-950 text-white dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-[#222936]'
                    }`}
                  >
                    <span className="text-xs font-bold leading-tight whitespace-nowrap truncate max-w-full">
                      {opt.label}
                    </span>
                    <span
                      className={`mt-0.5 text-[11px] leading-tight whitespace-nowrap truncate max-w-full ${
                        active
                          ? 'text-amber-300 dark:text-slate-900 font-semibold'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {opt.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* 3. My Rig / Activity Profile */}
          <section aria-labelledby="settings-rig-heading" className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id="settings-rig-heading"
                className="text-sm font-bold text-slate-950 dark:text-slate-100"
              >
                My Rig / Activity
              </h3>
              <span className="text-xs font-medium text-sky-700 dark:text-sky-300">
                {getRigActivityDirectLabel(rigActivityMode)}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="My Rig or Activity profile"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2"
            >
              {RIG_ACTIVITY_OPTIONS.map((opt) => {
                const active = rigActivityMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onRigActivityModeChange(opt.id)}
                    className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                      active
                        ? 'border-sky-600 bg-sky-50 text-sky-950 dark:border-sky-400 dark:bg-sky-500/20 dark:text-sky-100'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700/90 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936]'
                    }`}
                  >
                    <span className="text-xs font-bold leading-tight whitespace-nowrap">
                      {opt.label}
                    </span>
                    <span
                      className={`mt-0.5 text-[10px] font-medium leading-tight whitespace-nowrap ${
                        active
                          ? 'text-sky-800 dark:text-sky-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {opt.shortPreview}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* 4. In-Range Max Radius */}
          <section aria-labelledby="settings-range-heading" className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id="settings-range-heading"
                className="flex items-center gap-1.5 text-sm font-bold text-slate-950 dark:text-slate-100"
              >
                <SignalHigh
                  className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>In-Range Max Radius</span>
              </h3>
              <span className="font-mono text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {maxRangeMiles} miles
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label="In-Range maximum radius presets"
              className="grid grid-cols-3 sm:grid-cols-6 gap-1.5"
            >
              {[25, 40, 60, 80, 100, 150].map((mi) => {
                const active = maxRangeMiles === mi;
                return (
                  <button
                    key={mi}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onMaxRangeMilesChange(mi)}
                    className={`flex min-h-[38px] items-center justify-center rounded-xl border px-2 py-1.5 font-mono text-xs font-bold tabular-nums transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500 ${
                      active
                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-500 dark:text-slate-950'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700/90 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936]'
                    }`}
                  >
                    {mi} mi
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 pt-0.5">
              <label htmlFor="settings-range-slider" className="sr-only">
                Custom maximum radius in miles
              </label>
              <input
                id="settings-range-slider"
                type="range"
                min={15}
                max={150}
                step={5}
                value={Math.min(150, Math.max(15, maxRangeMiles))}
                onChange={(e) => onMaxRangeMilesChange(Number(e.target.value))}
                className="h-2 flex-1 cursor-pointer accent-emerald-600 dark:accent-emerald-400"
              />
            </div>

            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Repeaters beyond {maxRangeMiles} miles or flagged &ldquo;Likely Blocked / Out of
              Range&rdquo; are hidden while <strong>In Range Only</strong> is active. Mobile / Trail
              channels remain visible.
            </p>
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* 5. Repeater Data & Western US Regional Starter Packs */}
          <section aria-labelledby="settings-csv-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="settings-csv-heading"
                className="flex items-center gap-1.5 text-sm font-bold text-slate-950 dark:text-slate-100"
              >
                <MapPin
                  className="h-4 w-4 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <span>Repeater Data &amp; Regional Packs</span>
              </h3>
              <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {enabledPacks.length} of {WESTERN_US_PACKS.length} packs on
              </span>
            </div>

            {/* Toggleable Western US Starter Packs */}
            <div className="space-y-2">
              {WESTERN_US_PACKS.map((pack) => {
                const isEnabled = enabledPacks.includes(pack.id);
                return (
                  <button
                    key={pack.id}
                    type="button"
                    role="switch"
                    aria-checked={isEnabled}
                    onClick={() => handleTogglePackClick(pack.id)}
                    className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                      isEnabled
                        ? 'border-emerald-500/70 bg-emerald-50/75 dark:border-emerald-500/45 dark:bg-emerald-950/25'
                        : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700/90 dark:bg-[#161B24] dark:hover:bg-[#1D2430]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs sm:text-sm font-bold text-slate-950 dark:text-slate-50">
                          {pack.name} ({pack.statesLabel})
                        </span>
                        <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {pack.repeaters.length} sites
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {pack.description}
                      </p>
                    </div>

                    {/* Crisp Pill Toggle Track */}
                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        isEnabled
                          ? 'bg-emerald-600 dark:bg-emerald-500'
                          : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                          isEnabled ? 'translate-x-5.5' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Built-In Pack Version + Manual Refresh */}
            {enabledPacks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-[11px] dark:border-slate-800 dark:bg-[#0E1116]">
                <span className="text-slate-600 dark:text-slate-400">
                  Built-in pack version:{' '}
                  <strong className="font-mono text-slate-800 dark:text-slate-200">
                    {REGIONAL_PACKS_VERSION}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await onRefreshBuiltInPacks();
                    setStatusMessage(
                      `Refreshed enabled built-in packs (${REGIONAL_PACKS_VERSION}). Personal imported repeaters were kept.`
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936] cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Refresh Packs</span>
                </button>
              </div>
            )}

            {/* Nationwide CSV Banner */}
            <div className="flex items-start gap-2 rounded-xl border border-sky-200/90 bg-sky-50/75 px-3.5 py-2.5 text-xs text-sky-950 dark:border-sky-500/35 dark:bg-sky-950/25 dark:text-sky-100">
              <Globe
                className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                Riding outside the West? Import any RepeaterBook, myGMRS, or CHIRP CSV below to use
                TrailRepeater GMRS nationwide.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCsvImport();
              }}
              className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-left transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:hover:bg-[#222936] cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
            >
              <span className="flex items-center gap-3 min-w-0">
                <FileSpreadsheet
                  className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-slate-950 dark:text-slate-50">
                    Import CHIRP / Repeater CSV
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                    Upload CHIRP, RepeaterBook, myGMRS, or export current list
                  </span>
                </span>
              </span>
              <Upload className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCommunitySubmit();
              }}
              className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl bg-slate-950 px-4 py-3 text-left text-white transition-colors hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
            >
              <span className="flex items-center gap-3 min-w-0">
                <Plus className="h-5 w-5 shrink-0 stroke-[2.5]" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold">
                    + Add a Repeater
                  </span>
                  <span className="block text-xs text-slate-300 dark:text-slate-900/80 truncate">
                    Share it with the community, or keep it private on this phone
                  </span>
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 opacity-75" aria-hidden="true" />
            </button>

            {recentlyDeleted.length > 0 && (
              <button
                type="button"
                onClick={handleRestoreDeletedClick}
                className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/75 px-4 py-3 text-left transition-colors hover:bg-amber-100/80 dark:border-amber-500/40 dark:bg-amber-500/10 dark:hover:bg-amber-500/20 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <RotateCcw
                    className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-amber-950 dark:text-amber-200">
                      Restore Recently Deleted ({recentlyDeleted.length})
                    </span>
                    <span className="block text-xs text-amber-800/80 dark:text-amber-300/80 truncate">
                      {recentlyDeleted
                        .slice(0, 3)
                        .map((r) => r.siteName)
                        .join(', ')}
                      {recentlyDeleted.length > 3 ? ` +${recentlyDeleted.length - 3} more` : ''}
                    </span>
                  </span>
                </span>
              </button>
            )}

            {repeaters.length > 0 && (
              <div>
                {confirmClear ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 dark:border-rose-500/40 dark:bg-rose-950/35">
                    <span className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                      Remove all {repeaters.length} saved channels?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmClearDatabase}
                        className="min-h-[34px] rounded-lg bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Clear Saved Repeater Database</span>
                  </button>
                )}
              </div>
            )}
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* 6. Community Submissions & Contributor Leaderboard */}
          <section aria-labelledby="settings-community-heading" className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id="settings-community-heading"
                className="flex items-center gap-1.5 text-sm font-bold text-slate-950 dark:text-slate-100"
              >
                <Trophy
                  className="h-4 w-4 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <span>Community Directory &amp; Leaderboard</span>
              </h3>
              {pendingSubmissionCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300">
                  <CloudOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{pendingSubmissionCount} Pending</span>
                </span>
              )}
            </div>

            {pendingSubmissionCount > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50/75 p-3 space-y-2.5 dark:border-amber-500/45 dark:bg-amber-950/25">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-amber-950 dark:text-amber-200">
                      {pendingSubmissionCount} queued{' '}
                      {pendingSubmissionCount === 1 ? 'submission' : 'submissions'} waiting to upload
                    </p>
                    <p className="text-[11px] text-amber-900/80 dark:text-amber-300/80">
                      Stored on this phone until uploaded. Retry sync or remove stuck items below.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={onSyncPendingNow}
                      disabled={syncingOutbox}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                    >
                      {syncingOutbox ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                          <span>Syncing...</span>
                        </>
                      ) : (
                        <>
                          <UploadCloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Sync Now</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllPendingSubmissions();
                        setStatusMessage('Cleared queued submissions from this device.');
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-rose-300 bg-white px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-[#14181F] dark:text-rose-300 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  </div>
                </div>

                {/* Visible list of queued items so stuck submissions can be inspected or deleted directly */}
                {pendingSubmissions.length > 0 && (
                  <ul className="divide-y divide-amber-200/80 rounded-lg border border-amber-200/90 bg-white/90 px-2.5 dark:divide-amber-500/20 dark:border-amber-500/30 dark:bg-[#14181F]/90">
                    {pendingSubmissions.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-950 dark:text-slate-100 truncate">
                            {item.repeaterName || 'Untitled Repeater'}
                          </div>
                          <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate">
                            {typeof item.outputFreq === 'number'
                              ? `${item.outputFreq.toFixed(4)} MHz`
                              : 'Freq unknown'}
                            {item.stateRegion ? ` · ${item.stateRegion}` : ''}
                            {item.createdAt
                              ? ` · Queued ${new Date(item.createdAt).toLocaleDateString()}`
                              : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onClearPendingSubmission(item.id);
                            setStatusMessage(`Removed "${item.repeaterName}" from upload queue.`);
                          }}
                          title="Remove from upload queue"
                          aria-label={`Remove ${item.repeaterName} from upload queue`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/35 dark:bg-rose-950/35 dark:text-rose-300 shrink-0 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {outboxSyncError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-500/45 dark:bg-red-950/45 dark:text-red-300"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="break-words">{outboxSyncError}</span>
                  </div>
                )}
              </div>
            )}

            {outboxSyncSuccess && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{outboxSyncSuccess}</span>
              </div>
            )}

            {/* Adding a repeater lives in one place ("+ Add a Repeater" above). */}
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLeaderboard();
                }}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936] cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
              >
                <Trophy className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>
                  Community Leaderboard
                  {contributorHandle ? ` (${contributorHandle})` : ''}
                </span>
              </button>
            </div>
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* 3. Offline Group Sync & Backup */}
          <section aria-labelledby="settings-sync-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id="settings-sync-heading"
                className="flex items-center gap-1.5 text-sm font-bold text-slate-950 dark:text-slate-100"
              >
                <Database
                  className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <span>Offline Group Sync &amp; Backup</span>
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {repeaters.length} saved · {withGpsCount} GPS
                {mobileCount > 0 ? ` · ${mobileCount} mobile` : ''}
                {missingGpsCount > 0 ? ` · ${missingGpsCount} need GPS` : ''}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Beam your full repeater list, custom GPS coordinates, elevations, and mobile trail channels to riding buddies with zero cell service.
            </p>

            {/* Share / Export Full Database (.json) */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShareOrExportFullDb}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
              >
                <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Share / Export Full Database (.json)</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadOnly}
                title="Download .json backup file"
                aria-label="Download JSON backup file"
                className="inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936] cursor-pointer"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            </div>

            {/* Load Shared Database (.json) */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFilePick}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-900 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936] cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
            >
              <Upload className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span className="truncate">
                {loadedFileName ? `Selected: ${loadedFileName}` : 'Load Shared Database (.json)'}
              </span>
            </button>

            {incomingRepeaters && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 space-y-3 dark:border-emerald-500/35 dark:bg-emerald-950/30">
                <div className="text-xs font-semibold text-emerald-950 dark:text-emerald-200">
                  Ready to sync: {incomingRepeaters.length} channels ({incomingGpsCount} with GPS coordinates)
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleConfirmSync('merge')}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 cursor-pointer"
                  >
                    Merge &amp; Update GPS
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmSync('replace')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-emerald-700 px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-400 dark:text-emerald-200 dark:hover:bg-emerald-500/20 cursor-pointer"
                  >
                    Replace Full DB
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Section 5: Discreet Admin Access (Supabase Auth + Server-Verified Admin Role) */}
          <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            {adminSession ? (
              <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/75 p-3.5 dark:border-indigo-500/35 dark:bg-indigo-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldCheck
                      className="h-4 w-4 shrink-0 text-indigo-700 dark:text-indigo-300"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-indigo-950 dark:text-indigo-100">
                        Admin Mode Active
                      </p>
                      <p className="truncate font-mono text-[11px] text-indigo-800/80 dark:text-indigo-300/90">
                        {adminSession.email}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await onAdminSignOut();
                      setAdminPassword('');
                      setAdminError(null);
                      setAdminDrawerOpen(false);
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-xs font-bold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-[#1B212C] dark:text-indigo-200 dark:hover:bg-[#222936] cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>

                <p className="text-[11px] leading-relaxed text-indigo-900/90 dark:text-indigo-200/90">
                  Expand <strong>Details</strong> on any built-in or community repeater to{' '}
                  <strong>Edit Repeater (Admin)</strong> live for all riders or mark it{' '}
                  <strong>Inactive</strong>.
                  {adminOverrideCount > 0
                    ? ` (${adminOverrideCount} live ${adminOverrideCount === 1 ? 'override' : 'overrides'} active)`
                    : ''}
                </p>

                <button
                  type="button"
                  role="switch"
                  aria-checked={showInactive}
                  onClick={onToggleShowInactive}
                  className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                    showInactive
                      ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-400 dark:bg-indigo-500 dark:text-slate-950'
                      : 'border-indigo-300 bg-white text-indigo-950 hover:bg-indigo-50 dark:border-indigo-500/40 dark:bg-[#14181F] dark:text-indigo-100 dark:hover:bg-[#1B212C]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {showInactive ? (
                      <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {showInactive ? 'Showing Inactive Repeaters' : 'Show Inactive Repeaters'}
                    </span>
                  </span>
                  <span className="font-mono tabular-nums">{inactiveCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const snapshot = {
                      format: 'trailrepeater-master-pack-snapshot-v1',
                      packVersion: REGIONAL_PACKS_VERSION,
                      exportedAt: new Date().toISOString(),
                      activeCount: repeaters.filter((r) => !r.isInactive).length,
                      inactiveCount,
                      liveOverrideCount: adminOverrideCount,
                      repeaters,
                    };
                    const fileName = `trailrepeater-master-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
                    triggerDownload(JSON.stringify(snapshot, null, 2), fileName);
                    setStatusMessage(
                      `Exported curated master snapshot (${repeaters.length} repeaters) to ${fileName}.`
                    );
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-indigo-300 bg-white px-3.5 py-2 text-xs font-bold text-indigo-950 hover:bg-indigo-50 dark:border-indigo-500/40 dark:bg-[#14181F] dark:text-indigo-100 dark:hover:bg-[#1B212C] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Export Curated Master Pack Snapshot (.json)</span>
                </button>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setAdminDrawerOpen((prev) => !prev);
                    setAdminError(null);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#0E1116] dark:text-slate-400 dark:hover:bg-[#1B212C] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                    <span>Admin Access</span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      adminDrawerOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {adminDrawerOpen && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (adminBusy) return;
                      setAdminBusy(true);
                      setAdminError(null);
                      try {
                        const res = await onAdminSignIn(adminEmail, adminPassword);
                        if (res.ok) {
                          setAdminPassword('');
                          setAdminDrawerOpen(false);
                        } else {
                          setAdminError(res.error);
                        }
                      } finally {
                        setAdminBusy(false);
                      }
                    }}
                    className="mt-2.5 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-[#0E1116]"
                  >
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                      Sign in with your Supabase admin account to mark repeaters inactive or
                      reactivate them. Session stays in memory only.
                    </p>
                    <div className="space-y-2">
                      <input
                        type="email"
                        required
                        autoComplete="username"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        placeholder="Admin email"
                        className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                      />
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="Password"
                        className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                      />
                    </div>
                    {adminError && (
                      <p
                        role="alert"
                        className="rounded-lg border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-800 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300"
                      >
                        {adminError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={adminBusy}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400 cursor-pointer"
                    >
                      {adminBusy ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          <span>Verifying Admin...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Sign In as Admin</span>
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>
            )}
          </section>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}

          {statusMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0">
            <PWAInstallButton />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800 dark:bg-slate-700 dark:text-white dark:hover:bg-slate-600 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
