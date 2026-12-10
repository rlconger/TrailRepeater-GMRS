import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Globe,
  HelpCircle,
  Loader2,
  Lock,
  MapPin,
  MapPinOff,
  Navigation,
  Package,
  Pencil,
  Power,
  PowerOff,
  Radar,
  Radio,
  RadioTower,
  Share2,
  ShieldCheck,
  Sliders,
  Smartphone,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { GmrsTermId } from '../data/gmrsGlossary';
import { getPackById } from '../data/regionalPacks';
import type {
  ChannelLabelMode,
  ChannelSetupGroup,
  Repeater,
  RepeaterWithDistance,
  RigActivityMode,
} from '../types/repeater';
import { formatCoordinates, formatDistance } from '../utils/geo';
import {
  formatElevationAdvantage,
  formatRangeMiles,
  getEstimatedRangeStatus,
} from '../utils/los';
import {
  formatChannelLabel,
  formatToneDisplay,
  getPrivacyCode,
  getRigActivityDirectLabel,
  isValidGmrs462Freq,
  isValidGmrsRepeaterFreq,
  normalizeToneFilterKey,
} from '../utils/radioTranslator';
import { LosBadge } from './LosBadge';
import { RepeaterCheckControls } from './RepeaterCheckControls';
import {
  getRepeaterCheckKey,
  useHealthStatusLookup,
  useRepeaterCheck,
} from '../utils/repeaterChecks';

interface TrailRepeaterCardProps {
  group: ChannelSetupGroup;
  channelLabelMode: ChannelLabelMode;
  rigActivityMode: RigActivityMode;
  isNearest?: boolean;
  isAdmin?: boolean;
  onOpenOfflineShare: (group: ChannelSetupGroup) => void;
  onEditSiteGps: (site: Repeater) => void;
  onToggleMobileChannel: (id: string, isMobile: boolean) => void;
  onUpdateEstimatedRange: (siteId: string, rangeMiles: number | null) => Promise<void>;
  onSetSiteInactive?: (
    site: Repeater,
    isInactive: boolean,
    reason?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onShareLocalToCommunity?: (site: Repeater) => void;
  onDeleteImported?: (id: string) => void;
  onExplainTerm: (termId: GmrsTermId) => void;
}

interface CompactSiteRowProps {
  site: RepeaterWithDistance;
  isFirst: boolean;
  groupAllMissingGps: boolean;
  mutedOutOfRange?: boolean;
  isAdmin?: boolean;
  onEditSiteGps: (site: Repeater) => void;
  onToggleMobileChannel: (id: string, isMobile: boolean) => void;
  onUpdateEstimatedRange: (siteId: string, rangeMiles: number | null) => Promise<void>;
  onSetSiteInactive?: (
    site: Repeater,
    isInactive: boolean,
    reason?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onShareLocalToCommunity?: (site: Repeater) => void;
  onDeleteImported?: (id: string) => void;
  onExplainTerm: (termId: GmrsTermId) => void;
}

const CompactSiteRow: React.FC<CompactSiteRowProps> = ({
  site,
  isFirst,
  groupAllMissingGps,
  mutedOutOfRange = false,
  isAdmin = false,
  onEditSiteGps,
  onToggleMobileChannel,
  onUpdateEstimatedRange,
  onSetSiteInactive,
  onShareLocalToCommunity,
  onDeleteImported,
  onExplainTerm,
}) => {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deactivateReason, setDeactivateReason] = useState('');
  const [inactiveBusy, setInactiveBusy] = useState(false);
  const [inactiveError, setInactiveError] = useState<string | null>(null);

  const savedRange =
    typeof site.estimatedRangeMiles === 'number' &&
    Number.isFinite(site.estimatedRangeMiles) &&
    site.estimatedRangeMiles > 0
      ? site.estimatedRangeMiles
      : null;

  const [rangeEnabled, setRangeEnabled] = useState<boolean>(savedRange !== null);
  const [rangeInput, setRangeInput] = useState<string>(
    savedRange !== null ? formatRangeMiles(savedRange) : ''
  );
  const rangeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setRangeEnabled(savedRange !== null);
    setRangeInput(savedRange !== null ? formatRangeMiles(savedRange) : '');
  }, [savedRange]);

  const isMobile = Boolean(site.isMobileChannel);
  const isRxOnly = Boolean(site.isRxOnly);
  const isNonGmrsRxOnly = isRxOnly && !isValidGmrs462Freq(site.outputFreq);
  const hasCoords =
    site.hasCoordinates &&
    site.latitude !== null &&
    site.longitude !== null &&
    site.distanceMiles !== null &&
    site.bearingDeg !== null &&
    site.cardinal !== null;

  const isMissingFixedGps = !hasCoords && !isMobile && !isNonGmrsRxOnly;

  const rangeStatus =
    savedRange !== null && site.distanceMiles !== null
      ? getEstimatedRangeStatus(site.distanceMiles, savedRange)
      : null;

  const parsedInputNum = Number.parseFloat(rangeInput.trim());
  const isValidInputNum =
    !Number.isNaN(parsedInputNum) && parsedInputNum > 0 && parsedInputNum <= 250;
  const isRangeDirty =
    rangeEnabled &&
    isValidInputNum &&
    (savedRange === null || Math.abs(parsedInputNum - savedRange) >= 0.05);

  const commitRangeInput = () => {
    const trimmed = rangeInput.trim();
    if (!trimmed) {
      if (savedRange !== null) {
        void onUpdateEstimatedRange(site.id, null);
      }
      return;
    }
    const num = Number.parseFloat(trimmed);
    if (!Number.isNaN(num) && num > 0 && num <= 250) {
      const rounded = Math.round(num * 10) / 10;
      setRangeInput(formatRangeMiles(rounded));
      if (savedRange === null || Math.abs(rounded - savedRange) >= 0.05) {
        void onUpdateEstimatedRange(site.id, rounded);
      }
    } else if (savedRange !== null) {
      setRangeInput(formatRangeMiles(savedRange));
    }
  };

  const handleToggleRangeCheckbox = (checked: boolean) => {
    setRangeEnabled(checked);
    if (checked) {
      window.setTimeout(() => {
        rangeInputRef.current?.focus();
        rangeInputRef.current?.select();
      }, 20);
    } else {
      setRangeInput('');
      if (savedRange !== null) {
        void onUpdateEstimatedRange(site.id, null);
      }
    }
  };

  // Riders' reports: a repeater 3+ riders reported down is dimmed (and sorted last by the card).
  const checkKey = getRepeaterCheckKey(site);
  const checkView = useRepeaterCheck(checkKey);
  const isLikelyDown = checkView?.health?.status === 'likely_down';
  const isMixedUnknownRow = isMissingFixedGps && !groupAllMissingGps;
  const isPhoneOnly = site.source === 'imported';
  const packMeta = site.packId ? getPackById(site.packId) : undefined;

  return (
    <li
      className={
        isMixedUnknownRow
          ? 'rounded-xl border border-red-400 bg-red-50/85 p-2.5 dark:border-red-500/60 dark:bg-red-950/35'
          : isPhoneOnly
            ? `${!isFirst ? 'border-t border-slate-200 pt-2.5 dark:border-slate-800/90 ' : ''}rounded-r-lg border-l-2 border-dashed border-amber-400/90 pl-2.5 dark:border-amber-500/60`
            : !isFirst
              ? 'border-t border-slate-200 pt-2.5 dark:border-slate-800/90'
              : 'pt-0.5'
      }
    >
      <div className={isLikelyDown ? 'opacity-55' : mutedOutOfRange ? 'opacity-80' : ''}>
        {/* Row 1: Site Name + Source Origin Pill + My Radio CH # badge + TX/RX or RX Only badge */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <h4
                className={`text-sm sm:text-[15px] font-bold truncate ${
                  site.isInactive
                    ? 'text-slate-500 line-through dark:text-slate-400'
                    : 'text-slate-950 dark:text-slate-50'
                }`}
              >
                {site.siteName}
              </h4>
              {site.isInactive && (
                <span
                  title={site.inactiveReason || 'Marked inactive by admin'}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
                >
                  <PowerOff className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  <span>Inactive</span>
                </span>
              )}
              {site.access === 'Closed' && (
                <span
                  title="Closed / Private Repeater"
                  className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-400"
                >
                  <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Closed</span>
                </span>
              )}
            </div>

            {/* Clear Origin Badge: Built-In Pack vs. Community vs. This Phone Only */}
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {site.source === 'starter' ? (
                <span
                  title={
                    packMeta
                      ? `Baked into the app's ${packMeta.name} (${packMeta.statesLabel}) regional pack`
                      : 'Baked into a built-in regional pack'
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100/90 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-300 whitespace-nowrap"
                >
                  <Package className="h-2.5 w-2.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <span>{packMeta ? `Built-In · ${packMeta.name}` : 'Built-In Pack'}</span>
                </span>
              ) : site.source === 'community' ? (
                <span
                  title="Shared across all TrailRepeater riders via Supabase"
                  className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-800 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300 whitespace-nowrap"
                >
                  <Globe className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  <span>Community</span>
                </span>
              ) : (
                <span
                  title="Saved locally on this phone only (CSV import or private entry — not synced to buddies)"
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:border-amber-500/45 dark:bg-amber-500/15 dark:text-amber-300 whitespace-nowrap"
                >
                  <Smartphone className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  <span>This Phone Only</span>
                </span>
              )}

              {site.hasAdminOverride && (
                <span
                  title="Updated live by app admin"
                  className="inline-flex items-center gap-0.5 rounded-md border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-indigo-300 whitespace-nowrap"
                >
                  <ShieldCheck className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  <span>Live Update</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {typeof site.memoryChannel === 'number' && (
              <span className="inline-flex items-center rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-sky-800 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300 whitespace-nowrap">
                CH {site.memoryChannel}
              </span>
            )}
            {isRxOnly ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onExplainTerm('rx-only');
                }}
                title="What does RX Only mean? Tap to explain"
                className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-amber-100/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-950 transition-colors hover:border-amber-500 hover:bg-amber-200/80 dark:border-amber-500/50 dark:bg-amber-500/20 dark:text-amber-300 dark:hover:border-amber-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
              >
                <Volume2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>RX Only</span>
                <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onExplainTerm('tx-rx');
                }}
                title="What does TX / RX mean? Tap to explain"
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 transition-colors hover:border-emerald-400 hover:bg-emerald-100/80 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:border-emerald-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500"
              >
                <span>TX / RX</span>
                <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Distance & Compass Bearing + Compact LOS Pill + Details ▾ toggle */}
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
            {hasCoords ? (
              <>
                <span className="inline-flex items-center gap-1 font-mono text-xs sm:text-sm font-bold tabular-nums text-slate-900 dark:text-amber-300 whitespace-nowrap">
                  <Navigation
                    className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                    style={{ transform: `rotate(${site.bearingDeg}deg)` }}
                    aria-hidden="true"
                  />
                  <span>
                    {formatDistance(site.distanceMiles!)} {site.cardinal}
                  </span>
                </span>
                {site.los && (
                  <LosBadge los={site.los} pillOnly onExplainTerm={onExplainTerm} />
                )}
                {savedRange !== null && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExplainTerm('est-range');
                    }}
                    title={
                      rangeStatus === 'outside'
                        ? `Outside this repeater's ~${formatRangeMiles(savedRange)} mi range`
                        : rangeStatus === 'edge'
                          ? `Near edge of ~${formatRangeMiles(savedRange)} mi range`
                          : `Within ~${formatRangeMiles(savedRange)} mi estimated range`
                    }
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                      rangeStatus === 'outside'
                        ? 'border-red-300 bg-red-50 text-red-800 hover:border-red-500 dark:border-red-500/45 dark:bg-red-950/50 dark:text-red-300'
                        : rangeStatus === 'edge'
                          ? 'border-amber-300 bg-amber-50 text-amber-900 hover:border-amber-500 dark:border-amber-500/45 dark:bg-amber-500/15 dark:text-amber-300'
                          : 'border-sky-300 bg-sky-50 text-sky-900 hover:border-sky-500 dark:border-sky-500/45 dark:bg-sky-500/15 dark:text-sky-300'
                    }`}
                  >
                    <Radar className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      {rangeStatus === 'outside'
                        ? `Out of ~${formatRangeMiles(savedRange)} mi`
                        : `~${formatRangeMiles(savedRange)} mi`}
                    </span>
                    <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
                  </button>
                )}
              </>
            ) : isMobile ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50/90 px-2 py-0.5 text-[11px] font-semibold text-sky-900 dark:border-sky-500/35 dark:bg-sky-950/50 dark:text-sky-200">
                <Compass className="h-3 w-3 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>Mobile / Trail (No Fixed GPS)</span>
              </span>
            ) : isNonGmrsRxOnly ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50/90 px-2 py-0.5 text-[11px] font-semibold text-amber-950 dark:border-amber-500/35 dark:bg-amber-950/40 dark:text-amber-200">
                <Volume2 className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>Monitor Band (TX Disabled)</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800 dark:border-red-500/50 dark:bg-red-500/20 dark:text-red-300 whitespace-nowrap">
                <MapPinOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Missing GPS</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDetailsOpen((prev) => !prev)}
            aria-expanded={detailsOpen}
            className="inline-flex min-h-[30px] shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:border-slate-700/80 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:bg-[#222936] dark:hover:text-white whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
          >
            <span>Details</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                detailsOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Inline Estimated Range (~ Range) Checkmark + Input Box */}
        {!isMobile && !isNonGmrsRxOnly && (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200/85 bg-slate-50/75 px-2.5 py-1.5 dark:border-slate-800 dark:bg-[#0F1319]/90">
            <label className="inline-flex min-h-[28px] items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rangeEnabled}
                onChange={(e) => handleToggleRangeCheckbox(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-sky-600 dark:accent-amber-500 cursor-pointer"
              />
              <span>~ Range</span>
            </label>

            {rangeEnabled ? (
              <div className="flex items-center gap-1.5">
                <div className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2 py-0.5 focus-within:border-amber-500 focus-within:ring-1 focus-within:ring-amber-500/40 dark:border-slate-700 dark:bg-[#14181F]">
                  <span className="font-mono text-[11px] font-bold text-slate-400 mr-0.5">~</span>
                  <input
                    ref={rangeInputRef}
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0.5"
                    max="250"
                    value={rangeInput}
                    onChange={(e) => setRangeInput(e.target.value)}
                    onBlur={commitRangeInput}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur();
                      }
                    }}
                    placeholder="e.g. 34.8"
                    aria-label={`Estimated range in miles for ${site.siteName}`}
                    className="w-16 bg-transparent font-mono text-xs font-bold tabular-nums text-slate-950 placeholder:font-normal placeholder:text-slate-400 focus:outline-none dark:text-slate-50"
                  />
                  <span className="ml-0.5 font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    mi
                  </span>
                </div>

                {isRangeDirty && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={commitRangeInput}
                    aria-label="Save estimated range"
                    className="inline-flex min-h-[26px] items-center gap-0.5 rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-emerald-700 dark:bg-amber-500 dark:text-slate-950 cursor-pointer"
                  >
                    <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Set</span>
                  </button>
                )}

                {savedRange !== null && site.distanceMiles !== null && !isRangeDirty && (
                  <span
                    className={`text-[11px] font-semibold ${
                      rangeStatus === 'outside'
                        ? 'text-red-700 dark:text-red-400'
                        : rangeStatus === 'edge'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {rangeStatus === 'outside'
                      ? `${(site.distanceMiles - savedRange).toFixed(1)} mi past range`
                      : 'Inside circle'}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Set known coverage radius for map circle
              </span>
            )}
          </div>
        )}

        {/* Immediate 1-tap repair actions when a fixed CSV site is missing GPS */}
        {isMissingFixedGps && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onEditSiteGps(site)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:text-white dark:hover:bg-red-400 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Add GPS</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleMobileChannel(site.id, true)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-900 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:border-sky-500/50 dark:hover:bg-sky-950/40 dark:hover:text-sky-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
            >
              <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Not a Repeater (Mobile)</span>
            </button>
          </div>
        )}
      </div>

      {/* Rider reports: "Worked" / "Not working" + last-worked status */}
      <RepeaterCheckControls site={site} onShareLocalToCommunity={onShareLocalToCommunity} />

      {/* Expandable Secondary Details: Notes, Exact GPS, Elevation Math, Horizon Miles & Edit GPS */}
      {detailsOpen && (
        <div className="mt-2 rounded-xl border border-slate-200/90 bg-slate-50/90 p-2.5 space-y-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#0F1319] dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
            {site.callsign && (
              <span className="font-mono font-bold tracking-wider text-slate-800 dark:text-slate-200">
                {site.callsign}
              </span>
            )}
            {site.callsign && site.region && (
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                ·
              </span>
            )}
            {site.region && <span>{site.region}</span>}
            {site.coordsAutoMatched && hasCoords && (
              <>
                <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                  ·
                </span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  GPS auto-matched
                </span>
              </>
            )}
            {typeof site.verifiedCount === 'number' && site.verifiedCount > 1 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300 whitespace-nowrap">
                <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Verified by {site.verifiedCount} riders</span>
              </span>
            )}
          </div>

          {site.notes && (
            <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {site.notes}
            </p>
          )}

          {/* Elevation Math, UHF Horizon & Exact Coordinates */}
          <div className="space-y-1 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
            {hasCoords && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>
                  Bearing: {site.bearingDeg}° ({site.cardinal})
                </span>
                {site.elevationFt !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Elev: {site.elevationFt.toLocaleString()} ft</span>
                  </>
                )}
              </div>
            )}

            {site.los && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {formatElevationAdvantage(site.los.elevationAdvantageFt)}
                </span>
                <span aria-hidden="true">·</span>
                <span>~{Math.round(site.los.horizonMiles)} mi UHF horizon</span>
                <span aria-hidden="true">·</span>
                <span className="font-sans text-[11px] text-slate-500 dark:text-slate-400">
                  {site.los.hint}
                </span>
              </div>
            )}

            {savedRange !== null && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-sky-700 dark:text-sky-300">
                  Est. Range: ~{formatRangeMiles(savedRange)} mi
                </span>
                {site.distanceMiles !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        rangeStatus === 'outside'
                          ? 'font-sans font-semibold text-red-700 dark:text-red-400'
                          : 'font-sans font-semibold text-emerald-700 dark:text-emerald-400'
                      }
                    >
                      {rangeStatus === 'outside'
                        ? `You are ${(site.distanceMiles - savedRange).toFixed(1)} mi outside range`
                        : `${(savedRange - site.distanceMiles).toFixed(1)} mi margin inside coverage`}
                    </span>
                  </>
                )}
              </div>
            )}

            {site.isInactive && site.inactiveReason && (
              <p className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-300">
                <strong className="text-slate-900 dark:text-slate-100">Inactive note:</strong>{' '}
                {site.inactiveReason}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                GPS:{' '}
                {site.hasCoordinates && site.latitude !== null && site.longitude !== null
                  ? formatCoordinates(site.latitude, site.longitude)
                  : isMobile
                    ? 'Mobile / Trail Channel (No Fixed GPS)'
                    : 'Not set'}
              </span>
              {typeof site.memoryChannel === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-sky-700 dark:text-sky-300">
                    My Radio: CH {site.memoryChannel}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Site Actions */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onEditSiteGps(site)}
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                isAdmin && checkKey
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-950 hover:bg-indigo-100 dark:border-indigo-500/45 dark:bg-indigo-950/40 dark:text-indigo-200 dark:hover:bg-indigo-950/65'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936]'
              }`}
            >
              <Pencil className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {isAdmin && checkKey
                  ? 'Edit Repeater (Admin)'
                  : site.hasCoordinates
                    ? 'Edit GPS & Mode'
                    : 'Add GPS / Mode'}
              </span>
            </button>

            {isMobile ? (
              <button
                type="button"
                onClick={() => onToggleMobileChannel(site.id, false)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25 whitespace-nowrap cursor-pointer"
              >
                <RadioTower className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Mark Fixed Repeater</span>
              </button>
            ) : (
              !site.hasCoordinates && (
                <button
                  type="button"
                  onClick={() => onToggleMobileChannel(site.id, true)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-sky-50 hover:text-sky-900 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:text-sky-200 whitespace-nowrap cursor-pointer"
                >
                  <Compass className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Mark Mobile</span>
                </button>
              )
            )}

            {isAdmin && onSetSiteInactive && (
              site.isInactive ? (
                <button
                  type="button"
                  disabled={inactiveBusy}
                  onClick={async () => {
                    setInactiveBusy(true);
                    setInactiveError(null);
                    try {
                      const res = await onSetSiteInactive(site, false);
                      if (!res.ok) {
                        setInactiveError(res.error || 'Could not reactivate repeater.');
                      }
                    } finally {
                      setInactiveBusy(false);
                    }
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-500/60 bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  {inactiveBusy ? (
                    <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden="true" />
                  ) : (
                    <Power className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>Reactivate</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeactivate((prev) => !prev);
                    setInactiveError(null);
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-indigo-950/40 dark:text-indigo-200 dark:hover:bg-indigo-950/65 whitespace-nowrap cursor-pointer"
                >
                  <PowerOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Mark Inactive</span>
                </button>
              )
            )}

            {site.source === 'imported' && onDeleteImported && (
              <button
                type="button"
                onClick={() => onDeleteImported(site.id)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Remove</span>
              </button>
            )}
          </div>

          {isAdmin && onSetSiteInactive && confirmDeactivate && !site.isInactive && (
            <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/70 p-2.5 dark:border-indigo-500/35 dark:bg-indigo-950/35">
              <p className="text-[11px] font-semibold text-indigo-950 dark:text-indigo-200">
                Hide this repeater for riders? You can reactivate it anytime.
              </p>
              <input
                type="text"
                maxLength={160}
                value={deactivateReason}
                onChange={(e) => setDeactivateReason(e.target.value)}
                placeholder="Optional note (e.g. No longer on myGMRS / RepeaterBook)"
                className="min-h-[34px] w-full rounded-md border border-indigo-300 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-indigo-500/40 dark:bg-[#14181F] dark:text-slate-100"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={inactiveBusy}
                  onClick={async () => {
                    setInactiveBusy(true);
                    setInactiveError(null);
                    try {
                      const res = await onSetSiteInactive(
                        site,
                        true,
                        deactivateReason.trim() || 'No longer listed on myGMRS / RepeaterBook'
                      );
                      if (res.ok) {
                        setConfirmDeactivate(false);
                        setDeactivateReason('');
                      } else {
                        setInactiveError(res.error || 'Could not mark repeater inactive.');
                      }
                    } finally {
                      setInactiveBusy(false);
                    }
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                >
                  {inactiveBusy ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <PowerOff className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>Confirm Inactive</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDeactivate(false);
                    setInactiveError(null);
                  }}
                  className="min-h-[32px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {inactiveError && (
            <p
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-800 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300"
            >
              {inactiveError}
            </p>
          )}
        </div>
      )}

      {/* Quick Admin Reactivate Bar right on inactive rows so no extra tap is needed */}
      {isAdmin && onSetSiteInactive && site.isInactive && !detailsOpen && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700/80 dark:bg-[#0E1116]">
          <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
            {site.inactiveReason || 'Hidden from riders (Inactive)'}
          </span>
          <button
            type="button"
            disabled={inactiveBusy}
            onClick={async () => {
              setInactiveBusy(true);
              setInactiveError(null);
              try {
                const res = await onSetSiteInactive(site, false);
                if (!res.ok) {
                  setInactiveError(res.error || 'Could not reactivate repeater.');
                }
              } finally {
                setInactiveBusy(false);
              }
            }}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {inactiveBusy ? (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : (
              <Power className="h-3 w-3" aria-hidden="true" />
            )}
            <span>Reactivate</span>
          </button>
        </div>
      )}
    </li>
  );
};

export const TrailRepeaterCard: React.FC<TrailRepeaterCardProps> = ({
  group,
  channelLabelMode,
  rigActivityMode,
  isNearest = false,
  isAdmin = false,
  onOpenOfflineShare,
  onEditSiteGps,
  onToggleMobileChannel,
  onUpdateEstimatedRange,
  onSetSiteInactive,
  onShareLocalToCommunity,
  onDeleteImported,
  onExplainTerm,
}) => {
  const [showOutOfRangeSites, setShowOutOfRangeSites] = useState(false);

  const channelLabel = formatChannelLabel(
    group.outputFreq,
    channelLabelMode,
    group.allMobileChannels,
    group.allRxOnly
  );
  const outputFreq = group.outputFreq.toFixed(4);
  const effectiveOffset =
    group.allRxOnly && isValidGmrsRepeaterFreq(group.outputFreq)
      ? 5.0
      : group.offset;
  const inputFreq = (group.outputFreq + effectiveOffset).toFixed(4);
  const isSimplexOffset = group.allMobileChannels && Math.abs(group.offset) < 0.01;

  const sameTone =
    normalizeToneFilterKey(group.txTone, group.txToneType) ===
    normalizeToneFilterKey(group.rxTone, group.rxToneType);

  const txDisplay = formatToneDisplay(group.txTone, group.txToneType, group.dtcsPolarity);
  const rxDisplay = formatToneDisplay(group.rxTone, group.rxToneType, group.dtcsPolarity);
  const privacyCode = getPrivacyCode(group.txTone, group.txToneType);

  const outOfRangeSites = group.outOfRangeSites ?? [];

  // Sites riders reported as likely down go to the bottom (still shown, dimmed).
  const statusOf = useHealthStatusLookup();
  const sortedSites = [...group.sites].sort(
    (a, b) =>
      Number(statusOf(a) === 'likely_down') - Number(statusOf(b) === 'likely_down')
  );

  return (
    <article
      className={`h-full flex flex-col justify-between overflow-hidden rounded-2xl border transition-colors ${
        group.allMissingGps
          ? 'border-red-500 bg-white dark:border-red-500/85 dark:bg-[#14181F]'
          : group.allRxOnly
            ? 'border-amber-400/90 bg-white dark:border-amber-500/55 dark:bg-[#14181F]'
            : group.allMobileChannels
              ? 'border-sky-300/90 bg-white dark:border-sky-500/45 dark:bg-[#14181F]'
              : group.hasClosedOnly
                ? 'border-slate-300/90 bg-slate-50/90 dark:border-slate-800 dark:bg-[#11141A]'
                : isNearest
                  ? 'border-amber-500/80 bg-white dark:border-amber-500/60 dark:bg-[#151A22]'
                  : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-[#14181F]'
      }`}
    >
      <div className="flex-1 flex flex-col">
        {/* Prominent Red Warning Banner ONLY when all fixed repeater sites in the card are missing GPS */}
        {group.allMissingGps && (
          <div className="flex items-center justify-between gap-2 border-b border-red-200 bg-red-50/95 px-4 py-2 dark:border-red-500/35 dark:bg-red-950/45">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700 dark:text-red-300 whitespace-nowrap">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Missing GPS Coordinates</span>
            </span>
            <span className="text-[11px] font-medium text-red-600 dark:text-red-300/90 whitespace-nowrap">
              Add GPS or mark Mobile
            </span>
          </div>
        )}

        <div className="flex-1 flex flex-col p-4">
          {/* 1. Primary Header: Single-line Channel Title + Top-Right Group Share Button */}
          <div className="min-h-[64px]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-xl sm:text-2xl font-bold leading-none tracking-tight text-slate-950 dark:text-amber-400 whitespace-nowrap">
                  {channelLabel.primary}
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs sm:text-sm font-bold tabular-nums leading-none text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {outputFreq} MHz
                  </span>

                  {group.allRxOnly ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onExplainTerm('rx-only');
                      }}
                      title="What does RX Only mean? Tap to explain"
                      className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-amber-100/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-950 transition-colors hover:border-amber-500 hover:bg-amber-200/80 dark:border-amber-500/50 dark:bg-amber-500/20 dark:text-amber-300 dark:hover:border-amber-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                    >
                      <Volume2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>RX Only · Listen Only</span>
                      <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
                    </button>
                  ) : group.allMobileChannels ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300 whitespace-nowrap">
                      <Compass className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>Mobile / Trail</span>
                    </span>
                  ) : group.isStandardPair ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onExplainTerm('standard-pair');
                      }}
                      title="What does Standard Pair mean? Tap to explain"
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 transition-colors hover:border-emerald-400 hover:bg-emerald-100/80 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:border-emerald-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500"
                    >
                      <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>Standard Pair</span>
                      <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onExplainTerm('split-custom');
                      }}
                      title="What does Split / Custom mean? Tap to explain"
                      className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 transition-colors hover:border-amber-500 hover:bg-amber-100/80 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:border-amber-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                    >
                      <Sliders className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>Split / Custom</span>
                      <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Single Group Share Button in Top-Right Corner */}
              <button
                type="button"
                onClick={() => onOpenOfflineShare(group)}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
              >
                <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Group Share</span>
              </button>
            </div>
          </div>

          {/* 2. Standardized Fixed 2-Column Tone & Privacy Code Row with uniform min-height */}
          <div className="my-3 flex min-h-[88px] flex-col justify-between border-y border-slate-200 py-3 dark:border-slate-800">
            {group.allRxOnly ? (
              <div className="grid grid-cols-2 items-end gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExplainTerm('tx-rx-tone');
                    }}
                    title="What is an RX Squelch Tone? Tap to explain"
                    className="inline-flex max-w-full items-center gap-1 text-[11px] font-semibold text-slate-600 underline decoration-dotted decoration-slate-400 underline-offset-2 transition-colors hover:text-amber-700 hover:decoration-amber-600 dark:text-slate-400 dark:decoration-slate-500 dark:hover:text-amber-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                  >
                    <span className="truncate">RX Squelch Tone</span>
                    <HelpCircle className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                  </button>
                  <div className="mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums leading-none tracking-tight text-slate-950 dark:text-slate-50 whitespace-nowrap">
                    {rxDisplay}
                  </div>
                </div>
                <div className="min-w-0 text-right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExplainTerm('rx-only');
                    }}
                    title="What does RX Only / Listen Only mean? Tap to explain"
                    className="inline-flex max-w-full items-center justify-end gap-1 text-[11px] font-semibold text-slate-600 underline decoration-dotted decoration-slate-400 underline-offset-2 transition-colors hover:text-amber-700 hover:decoration-amber-600 dark:text-slate-400 dark:decoration-slate-500 dark:hover:text-amber-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                  >
                    <span className="truncate">TX Status</span>
                    <HelpCircle className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                  </button>
                  <div className="mt-1 font-display text-lg sm:text-xl font-bold leading-none tracking-tight text-amber-700 dark:text-amber-400 whitespace-nowrap">
                    Listen Only
                  </div>
                </div>
              </div>
            ) : sameTone ? (
              <div className="grid grid-cols-2 items-end gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExplainTerm('tx-rx-tone');
                    }}
                    title="What is a TX / RX Tone? Tap to explain"
                    className="inline-flex max-w-full items-center gap-1 text-[11px] font-semibold text-slate-600 underline decoration-dotted decoration-slate-400 underline-offset-2 transition-colors hover:text-amber-700 hover:decoration-amber-600 dark:text-slate-400 dark:decoration-slate-500 dark:hover:text-amber-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                  >
                    <span className="truncate">
                      {group.txToneType === 'DCS' ? 'TX & RX Digital Code' : 'TX & RX CTCSS Tone'}
                    </span>
                    <HelpCircle className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                  </button>
                  <div className="mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums leading-none tracking-tight text-slate-950 dark:text-slate-50 whitespace-nowrap">
                    {txDisplay}
                  </div>
                </div>
                <div className="min-w-0 text-right">
                  {privacyCode ? (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onExplainTerm('privacy-code');
                        }}
                        title="What is a GMRS Privacy Code? Tap to explain"
                        className="inline-flex max-w-full items-center justify-end gap-1 text-[11px] font-semibold text-slate-600 underline decoration-dotted decoration-slate-400 underline-offset-2 transition-colors hover:text-amber-700 hover:decoration-amber-600 dark:text-slate-400 dark:decoration-slate-500 dark:hover:text-amber-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                      >
                        <span className="truncate">Privacy Code</span>
                        <HelpCircle className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                      </button>
                      <div className="mt-1 font-display text-lg sm:text-xl font-bold leading-none tracking-tight text-amber-700 dark:text-amber-400 whitespace-nowrap">
                        {privacyCode}
                      </div>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onExplainTerm('tx-rx-tone');
                        }}
                        title="What is Carrier Open / Digital Squelch? Tap to explain"
                        className="inline-flex max-w-full items-center justify-end gap-1 text-[11px] font-semibold text-slate-600 underline decoration-dotted decoration-slate-400 underline-offset-2 transition-colors hover:text-amber-700 hover:decoration-amber-600 dark:text-slate-400 dark:decoration-slate-500 dark:hover:text-amber-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                      >
                        <span className="truncate">Tone Mode</span>
                        <HelpCircle className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                      </button>
                      <div className="mt-1 font-display text-lg sm:text-xl font-bold leading-none tracking-tight text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {group.txToneType === 'DCS' ? 'Digital Squelch' : 'Carrier Open'}
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 items-end gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExplainTerm('tx-rx-tone');
                    }}
                    title="What is TX Tone (Uplink)? Tap to explain"
                    className="inline-flex max-w-full items-center gap-1 text-[11px] font-semibold text-slate-600 underline decoration-dotted decoration-slate-400 underline-offset-2 transition-colors hover:text-amber-700 hover:decoration-amber-600 dark:text-slate-400 dark:decoration-slate-500 dark:hover:text-amber-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                  >
                    <span className="truncate">TX Tone (Uplink)</span>
                    <HelpCircle className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                  </button>
                  <div className="mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums leading-none text-slate-950 dark:text-slate-50 whitespace-nowrap">
                    {txDisplay}
                  </div>
                </div>
                <div className="min-w-0 border-l border-slate-200 pl-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExplainTerm('tx-rx-tone');
                    }}
                    title="What is RX Tone (Downlink)? Tap to explain"
                    className="inline-flex max-w-full items-center gap-1 text-[11px] font-semibold text-slate-600 underline decoration-dotted decoration-slate-400 underline-offset-2 transition-colors hover:text-amber-700 hover:decoration-amber-600 dark:text-slate-400 dark:decoration-slate-500 dark:hover:text-amber-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                  >
                    <span className="truncate">RX Tone (Downlink)</span>
                    <HelpCircle className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                  </button>
                  <div className="mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums leading-none text-slate-950 dark:text-slate-50 whitespace-nowrap">
                    {rxDisplay}
                  </div>
                </div>
              </div>
            )}

            <p className="mt-2 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
              {group.allRxOnly ? (
                <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span>RX {outputFreq}</span>
                  {Math.abs(effectiveOffset) > 0.01 && (
                    <span className="line-through text-slate-400 dark:text-slate-600">
                      TX {inputFreq} (+{effectiveOffset.toFixed(1)} MHz)
                    </span>
                  )}
                  <span className="font-sans font-semibold text-amber-800 dark:text-amber-300">
                    · Transmit disabled — monitor only
                  </span>
                </span>
              ) : isSimplexOffset ? (
                `Simplex · ${outputFreq} MHz (${getRigActivityDirectLabel(rigActivityMode)})`
              ) : (
                `RX ${outputFreq} · TX ${inputFreq} (+${group.offset.toFixed(1)} MHz)`
              )}
            </p>
          </div>

          {/* 3. Compact Site Rows (Essentials Only + Per-Row Details ▾ Toggle) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                {!group.allRxOnly && !group.allMobileChannels && (
                  <Radio className="h-3 w-3 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                )}
                <span>
                  {group.allMobileChannels
                    ? group.sites.length === 1
                      ? 'Mobile / Trail Channel'
                      : `${group.sites.length} Mobile / Trail Channels`
                    : group.sites.length === 1
                      ? 'Repeater Site'
                      : `${group.sites.length} Sites`}
                </span>
              </span>
              {isNearest && group.closestDistanceMiles !== null && (
                <span className="font-bold text-amber-700 dark:text-amber-400">
                  Closest setup
                </span>
              )}
            </div>

            <ul className="space-y-2.5">
              {sortedSites.map((site, idx) => (
                <CompactSiteRow
                  key={site.id}
                  site={site}
                  isFirst={idx === 0}
                  groupAllMissingGps={group.allMissingGps}
                  isAdmin={isAdmin}
                  onEditSiteGps={onEditSiteGps}
                  onToggleMobileChannel={onToggleMobileChannel}
                  onUpdateEstimatedRange={onUpdateEstimatedRange}
                  onSetSiteInactive={onSetSiteInactive}
                  onShareLocalToCommunity={onShareLocalToCommunity}
                  onDeleteImported={onDeleteImported}
                  onExplainTerm={onExplainTerm}
                />
              ))}
            </ul>

            {/* Hidden Out-of-Range Sites Expandable Link */}
            {outOfRangeSites.length > 0 && (
              <div className="mt-2.5 border-t border-dashed border-slate-200 pt-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowOutOfRangeSites((prev) => !prev)}
                  aria-expanded={showOutOfRangeSites}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-amber-700 dark:text-slate-400 dark:hover:text-amber-300 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                >
                  <span>
                    {showOutOfRangeSites
                      ? `Hide ${outOfRangeSites.length} out-of-range ${
                          outOfRangeSites.length === 1 ? 'site' : 'sites'
                        }`
                      : `+ ${outOfRangeSites.length} out-of-range ${
                          outOfRangeSites.length === 1 ? 'site' : 'sites'
                        }`}
                  </span>
                  {showOutOfRangeSites ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>

                {showOutOfRangeSites && (
                  <ul className="mt-2 space-y-2.5 border-l-2 border-slate-200 pl-2.5 dark:border-slate-700">
                    {outOfRangeSites.map((site, idx) => (
                      <CompactSiteRow
                        key={site.id}
                        site={site}
                        isFirst={idx === 0}
                        groupAllMissingGps={false}
                        mutedOutOfRange
                        isAdmin={isAdmin}
                        onEditSiteGps={onEditSiteGps}
                        onToggleMobileChannel={onToggleMobileChannel}
                        onUpdateEstimatedRange={onUpdateEstimatedRange}
                        onSetSiteInactive={onSetSiteInactive}
                        onShareLocalToCommunity={onShareLocalToCommunity}
                        onDeleteImported={onDeleteImported}
                        onExplainTerm={onExplainTerm}
                      />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
