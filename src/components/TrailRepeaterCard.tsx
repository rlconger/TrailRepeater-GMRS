import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Lock,
  MapPin,
  MapPinOff,
  Navigation,
  Pencil,
  RadioTower,
  Share2,
  Sliders,
  Trash2,
} from 'lucide-react';
import type {
  ChannelLabelMode,
  ChannelSetupGroup,
  Repeater,
  RigActivityMode,
} from '../types/repeater';
import { formatCoordinates, formatDistance } from '../utils/geo';
import {
  formatChannelLabel,
  formatToneDisplay,
  getPrivacyCode,
  getRigActivityDirectLabel,
  normalizeToneFilterKey,
} from '../utils/radioTranslator';
import { LosBadge } from './LosBadge';

interface TrailRepeaterCardProps {
  group: ChannelSetupGroup;
  channelLabelMode: ChannelLabelMode;
  rigActivityMode: RigActivityMode;
  isNearest?: boolean;
  onOpenOfflineShare: (group: ChannelSetupGroup) => void;
  onEditSiteGps: (site: Repeater) => void;
  onToggleMobileChannel: (id: string, isMobile: boolean) => void;
  onDeleteImported?: (id: string) => void;
}

export const TrailRepeaterCard: React.FC<TrailRepeaterCardProps> = ({
  group,
  channelLabelMode,
  rigActivityMode,
  isNearest = false,
  onOpenOfflineShare,
  onEditSiteGps,
  onToggleMobileChannel,
  onDeleteImported,
}) => {
  const [expanded, setExpanded] = useState(false);

  const channelLabel = formatChannelLabel(
    group.outputFreq,
    channelLabelMode,
    group.allMobileChannels
  );
  const outputFreq = group.outputFreq.toFixed(4);
  const inputFreq = (group.outputFreq + group.offset).toFixed(4);
  const isSimplexOffset = group.allMobileChannels && Math.abs(group.offset) < 0.01;

  const sameTone =
    normalizeToneFilterKey(group.txTone, group.txToneType) ===
    normalizeToneFilterKey(group.rxTone, group.rxToneType);

  const txDisplay = formatToneDisplay(group.txTone, group.txToneType, group.dtcsPolarity);
  const rxDisplay = formatToneDisplay(group.rxTone, group.rxToneType, group.dtcsPolarity);
  const privacyCode = getPrivacyCode(group.txTone, group.txToneType);

  return (
    <article
      className={`h-full flex flex-col justify-between overflow-hidden rounded-2xl border transition-colors ${
        group.allMissingGps
          ? 'border-red-500 bg-white dark:border-red-500/85 dark:bg-[#14181F]'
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
          <div className="flex items-center justify-between gap-2 border-b border-red-200 bg-red-50/95 px-4 py-2.5 sm:px-5 dark:border-red-500/35 dark:bg-red-950/45">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-700 dark:text-red-300 whitespace-nowrap">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Missing GPS Coordinates</span>
            </span>
            <span className="text-[11px] font-medium text-red-600 dark:text-red-300/90 whitespace-nowrap">
              Add GPS or mark Mobile
            </span>
          </div>
        )}

        <div className="flex-1 flex flex-col p-4 sm:p-5 pb-0 sm:pb-0">
          {/* 1. Primary Header: Uniform min-height, single-line channel title, full-width non-truncated subtitle */}
          <div className="min-h-[76px]">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-2xl sm:text-[28px] font-bold leading-none tracking-tight text-slate-950 dark:text-amber-400 whitespace-nowrap">
                  {channelLabel.primary}
                </h3>
                <div className="mt-1.5 font-mono text-sm font-bold tabular-nums leading-none text-slate-800 dark:text-slate-200 whitespace-nowrap">
                  {outputFreq} MHz
                </div>
              </div>

              <div className="shrink-0">
                {group.allMobileChannels ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300 whitespace-nowrap">
                    <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Mobile / Trail</span>
                  </span>
                ) : group.isStandardPair ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 whitespace-nowrap">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Standard Pair</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300 whitespace-nowrap">
                    <Sliders className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Split / Custom</span>
                  </span>
                )}
              </div>
            </div>

            <p className="mt-1.5 text-[11px] sm:text-xs font-medium leading-tight text-slate-500 dark:text-slate-400">
              {channelLabel.secondary}
            </p>
          </div>

          {/* 2. Standardized Fixed 2-Column Tone & Privacy Code Row with uniform min-height */}
          <div className="my-3.5 flex min-h-[104px] flex-col justify-between border-y border-slate-200 py-3.5 dark:border-slate-800">
            {sameTone ? (
              <div className="grid grid-cols-2 items-end gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {group.txToneType === 'DCS' ? 'TX & RX Digital Code' : 'TX & RX CTCSS Tone'}
                  </div>
                  <div className="mt-1 font-mono text-2xl sm:text-[28px] font-bold tabular-nums leading-none tracking-tight text-slate-950 dark:text-slate-50 whitespace-nowrap">
                    {txDisplay}
                  </div>
                </div>
                <div className="min-w-0 text-right">
                  {privacyCode ? (
                    <>
                      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                        GMRS Code
                      </div>
                      <div className="mt-1 font-display text-xl sm:text-2xl font-bold leading-none tracking-tight text-amber-700 dark:text-amber-400 whitespace-nowrap">
                        {privacyCode}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                        Mode
                      </div>
                      <div className="mt-1 font-display text-xl sm:text-2xl font-bold leading-none tracking-tight text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {group.txToneType === 'DCS' ? 'Digital Squelch' : 'Carrier Open'}
                      </div>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 items-end gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                    TX Tone (Uplink)
                  </div>
                  <div className="mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums leading-none text-slate-950 dark:text-slate-50 whitespace-nowrap">
                    {txDisplay}
                  </div>
                </div>
                <div className="min-w-0 border-l border-slate-200 pl-3 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                    RX Tone (Downlink)
                  </div>
                  <div className="mt-1 font-mono text-xl sm:text-2xl font-bold tabular-nums leading-none text-slate-950 dark:text-slate-50 whitespace-nowrap">
                    {rxDisplay}
                  </div>
                </div>
              </div>
            )}

            <p className="mt-2.5 font-mono text-[11px] sm:text-xs tabular-nums text-slate-600 dark:text-slate-400">
              {isSimplexOffset
                ? `Simplex · ${outputFreq} MHz (${getRigActivityDirectLabel(rigActivityMode)})`
                : `RX ${outputFreq} · TX ${inputFreq} (+${group.offset.toFixed(1)} MHz)`}
            </p>
          </div>

          {/* 3. Matching Repeaters / Mobile Channels List */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>
                {group.allMobileChannels
                  ? group.sites.length === 1
                    ? 'Mobile / Trail Channel'
                    : `${group.sites.length} Mobile / Trail Channels`
                  : group.sites.length === 1
                    ? 'Repeater Site'
                    : `${group.sites.length} Matching Repeaters / Sites`}
              </span>
              {isNearest && group.closestDistanceMiles !== null && (
                <span className="text-amber-700 dark:text-amber-400">
                  Closest setup
                </span>
              )}
            </div>

            <ul className="space-y-2">
              {group.sites.map((site, idx) => {
                const isMobile = Boolean(site.isMobileChannel);
                const hasCoords =
                  site.hasCoordinates &&
                  site.latitude !== null &&
                  site.longitude !== null &&
                  site.distanceMiles !== null &&
                  site.bearingDeg !== null &&
                  site.cardinal !== null;

                const isMissingFixedGps = !hasCoords && !isMobile;
                const isMixedUnknownRow = isMissingFixedGps && !group.allMissingGps;

                return (
                  <li
                    key={site.id}
                    className={
                      isMixedUnknownRow
                        ? 'rounded-xl border border-red-400 bg-red-50/85 p-3 dark:border-red-500/60 dark:bg-red-950/35'
                        : idx > 0
                          ? 'border-t border-slate-200 pt-2.5 dark:border-slate-800/90'
                          : 'pt-0.5'
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 min-w-0">
                        <h4 className="text-base font-bold text-slate-950 dark:text-slate-50">
                          {site.siteName}
                        </h4>
                        {site.callsign && (
                          <span className="font-mono text-xs font-bold tracking-wider text-slate-600 dark:text-slate-400">
                            {site.callsign}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isMissingFixedGps && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-red-100 px-1.5 py-0.5 text-[11px] font-bold text-red-800 dark:border-red-500/50 dark:bg-red-500/20 dark:text-red-300 whitespace-nowrap">
                            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>No GPS</span>
                          </span>
                        )}
                        {typeof site.memoryChannel === 'number' && (
                          <span className="font-mono text-[11px] font-bold tabular-nums text-sky-800 dark:text-sky-300">
                            My Radio: CH {site.memoryChannel}
                          </span>
                        )}
                        {site.access === 'Closed' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>Closed</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Distance/Bearing/LOS OR Mobile/Trail Badge OR Missing GPS Actions */}
                    {hasCoords ? (
                      <>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums font-bold text-slate-950 dark:text-amber-300">
                            <Navigation
                              className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                              style={{ transform: `rotate(${site.bearingDeg}deg)` }}
                              aria-hidden="true"
                            />
                            {formatDistance(site.distanceMiles!)}
                          </span>
                          <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                            ·
                          </span>
                          <span className="font-mono text-xs sm:text-sm tabular-nums">
                            {site.cardinal} ({site.bearingDeg}°)
                          </span>
                          {site.elevationFt !== null && (
                            <>
                              <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                                ·
                              </span>
                              <span className="font-mono text-xs sm:text-sm tabular-nums text-slate-700 dark:text-slate-300">
                                Elev: {site.elevationFt.toLocaleString()} ft
                              </span>
                            </>
                          )}
                        </div>
                        {site.los && <LosBadge los={site.los} />}
                      </>
                    ) : isMobile ? (
                      <div className="mt-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/90 px-2.5 py-1 text-xs font-semibold text-sky-900 dark:border-sky-500/35 dark:bg-sky-950/50 dark:text-sky-200">
                          <Compass className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                          <span>Mobile / Trail Channel (No Fixed GPS)</span>
                        </span>
                      </div>
                    ) : (
                      <div className="mt-2 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-300">
                          <MapPinOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>GPS Unknown (CSV Import)</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onEditSiteGps(site)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-red-700 dark:bg-red-500 dark:text-white dark:hover:bg-red-400 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
                          >
                            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Add GPS</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleMobileChannel(site.id, true)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-300 hover:bg-sky-50 hover:text-sky-900 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:border-sky-500/50 dark:hover:bg-sky-950/40 dark:hover:text-sky-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
                          >
                            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Not a Repeater (Mobile)</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{site.region}</span>
                      {site.coordsAutoMatched && hasCoords && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 dark:text-emerald-400">
                            I-15 GPS matched
                          </span>
                        </>
                      )}
                    </div>

                    {site.notes && group.sites.length === 1 && (
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {site.notes}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Expandable Site Coordinates, Mobile/Repeater Toggle, Edit GPS & Remove Options */}
          {expanded && (
            <div className="mt-3.5 border-t border-slate-200 pt-3 space-y-2.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
              {group.sites.map((site) => {
                const isMobile = Boolean(site.isMobileChannel);
                return (
                  <div
                    key={`${site.id}-details`}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {site.siteName}
                        {typeof site.memoryChannel === 'number'
                          ? ` · CSV Memory #${site.memoryChannel}`
                          : ''}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {site.hasCoordinates && site.latitude !== null && site.longitude !== null
                          ? formatCoordinates(site.latitude, site.longitude)
                          : isMobile
                            ? 'Mobile / Trail Channel (No Fixed GPS)'
                            : 'Missing GPS Coordinates'}
                      </div>
                      {site.notes && group.sites.length > 1 && (
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {site.notes}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isMobile ? (
                        <button
                          type="button"
                          onClick={() => onToggleMobileChannel(site.id, false)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25 whitespace-nowrap cursor-pointer"
                        >
                          <RadioTower className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>Mark as Fixed Repeater</span>
                        </button>
                      ) : (
                        !site.hasCoordinates && (
                          <button
                            type="button"
                            onClick={() => onToggleMobileChannel(site.id, true)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-sky-50 hover:text-sky-900 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:text-sky-200 whitespace-nowrap cursor-pointer"
                          >
                            <Compass className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>Mark Mobile</span>
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => onEditSiteGps(site)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936] whitespace-nowrap cursor-pointer"
                      >
                        <Pencil className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{site.hasCoordinates ? 'Edit GPS' : 'Add GPS'}</span>
                      </button>

                      {site.source === 'imported' && onDeleteImported && (
                        <button
                          type="button"
                          onClick={() => onDeleteImported(site.id)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10 whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 4. Glove-Friendly Offline Group Share & Expand Details */}
      <div className="mt-4 flex items-center gap-2 p-4 pt-1 sm:p-5 sm:pt-1">
        <button
          type="button"
          onClick={() => onOpenOfflineShare(group)}
          className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
        >
          <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Group Share</span>
        </button>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-label={
            expanded ? 'Hide site coordinates and edit options' : 'Show site coordinates and edit options'
          }
          className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:bg-[#222936] cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
        >
          {expanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </button>
      </div>
    </article>
  );
};
