import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Compass,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
  SignalHigh,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChannelTypeFilter } from '../types/repeater';
import { GMRS_REPEATER_CHANNELS } from '../utils/radioTranslator';

interface FrequencyFilterBarProps {
  selectedChannelKey: string; // 'all' or '15/23'..'22/30'
  onSelectChannelKey: (key: string) => void;
  selectedTone: string; // 'all' or normalized tone key (e.g. '141.3 Hz', 'DTCS 071', 'CSQ')
  onSelectTone: (tone: string) => void;
  availableTones: string[];
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  showClosed: boolean;
  onToggleShowClosed: () => void;
  closedCount: number;
  hideRxOnly: boolean;
  onToggleHideRxOnly: () => void;
  rxOnlyCount: number;
  inRangeOnly: boolean;
  onToggleInRangeOnly: () => void;
  maxRangeMiles: number;
  needsGpsOnly: boolean;
  onToggleNeedsGpsOnly: () => void;
  missingGpsCount: number;
  channelTypeFilter: ChannelTypeFilter;
  onChangeChannelTypeFilter: (filter: ChannelTypeFilter) => void;
  mobileChannelCount: number;
  visibleGroupCount: number;
  visibleSiteCount: number;
  onClearFilters: () => void;
  isAdmin?: boolean;
  showInactive?: boolean;
  onToggleShowInactive?: () => void;
  inactiveCount?: number;
}

export const FrequencyFilterBar: React.FC<FrequencyFilterBarProps> = ({
  selectedChannelKey,
  onSelectChannelKey,
  selectedTone,
  onSelectTone,
  availableTones,
  searchQuery,
  onSearchQueryChange,
  showClosed,
  onToggleShowClosed,
  closedCount,
  hideRxOnly,
  onToggleHideRxOnly,
  rxOnlyCount,
  inRangeOnly,
  onToggleInRangeOnly,
  maxRangeMiles,
  needsGpsOnly,
  onToggleNeedsGpsOnly,
  missingGpsCount,
  channelTypeFilter,
  onChangeChannelTypeFilter,
  mobileChannelCount,
  visibleGroupCount,
  visibleSiteCount,
  onClearFilters,
  isAdmin = false,
  showInactive = false,
  onToggleShowInactive,
  inactiveCount = 0,
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const drawerActiveCount =
    (selectedChannelKey !== 'all' ? 1 : 0) +
    (selectedTone !== 'all' ? 1 : 0) +
    (searchQuery.trim() !== '' ? 1 : 0) +
    (hideRxOnly ? 1 : 0);

  const hasAnyActiveFilter =
    drawerActiveCount > 0 || needsGpsOnly || channelTypeFilter !== 'all';

  return (
    <section
      aria-label="What am I hearing and channel filters"
      className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#14181F]"
    >
      {/* Slim Always-Visible Toolbar Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-3.5">
        {/* Left: Collapsible Filter / What Am I Hearing? Toggle */}
        <button
          type="button"
          onClick={() => setIsDrawerOpen((prev) => !prev)}
          aria-expanded={isDrawerOpen}
          aria-controls="hearing-filter-drawer"
          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
            isDrawerOpen || drawerActiveCount > 0
              ? 'border-amber-500/70 bg-amber-50 text-amber-950 dark:border-amber-500/50 dark:bg-amber-500/15 dark:text-amber-300'
              : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936]'
          }`}
        >
          <SlidersHorizontal
            className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <span>Filter / What Am I Hearing?</span>
          {drawerActiveCount > 0 && (
            <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-600 px-1 font-mono text-[10px] font-bold text-white dark:bg-amber-400 dark:text-slate-950">
              {drawerActiveCount}
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform duration-200 dark:text-slate-400 ${
              isDrawerOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {/* Middle: In Range Only Pill + Quick Type Pills (All | Repeaters | Mobile | RX Only) + Auto-Hiding Red Needs GPS Pill */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            role="switch"
            aria-checked={inRangeOnly}
            onClick={onToggleInRangeOnly}
            title={`Show repeaters within UHF horizon and ${maxRangeMiles} mi radius (adjust in Settings)`}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500 ${
              inRangeOnly
                ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:bg-[#222936]'
            }`}
          >
            <SignalHigh className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>In Range Only</span>
          </button>

          <div
            role="radiogroup"
            aria-label="Filter by channel type"
            className="inline-flex flex-wrap items-center rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-700/90 dark:bg-[#1B212C]"
          >
            <button
              type="button"
              role="radio"
              aria-checked={channelTypeFilter === 'all'}
              onClick={() => onChangeChannelTypeFilter('all')}
              className={`inline-flex min-h-[30px] items-center rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                channelTypeFilter === 'all'
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              All
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={channelTypeFilter === 'repeaters'}
              onClick={() => onChangeChannelTypeFilter('repeaters')}
              className={`inline-flex min-h-[30px] items-center rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                channelTypeFilter === 'repeaters'
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Repeaters
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={channelTypeFilter === 'mobile'}
              onClick={() => onChangeChannelTypeFilter('mobile')}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
                channelTypeFilter === 'mobile'
                  ? 'bg-sky-600 text-white shadow-xs dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 hover:text-sky-900 dark:text-slate-300 dark:hover:text-sky-300'
              }`}
            >
              <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Mobile{mobileChannelCount > 0 ? ` (${mobileChannelCount})` : ''}
              </span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={channelTypeFilter === 'rx-only'}
              onClick={() => onChangeChannelTypeFilter('rx-only')}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                channelTypeFilter === 'rx-only'
                  ? 'bg-amber-600 text-white shadow-xs dark:bg-amber-500 dark:text-slate-950'
                  : 'text-slate-600 hover:text-amber-900 dark:text-slate-300 dark:hover:text-amber-300'
              }`}
            >
              <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                RX Only{rxOnlyCount > 0 ? ` (${rxOnlyCount})` : ''}
              </span>
            </button>
          </div>

          {missingGpsCount > 0 && (
            <button
              type="button"
              role="switch"
              aria-checked={needsGpsOnly}
              onClick={onToggleNeedsGpsOnly}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-red-500 ${
                needsGpsOnly
                  ? 'border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-500 dark:text-white'
                  : 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100 dark:border-red-500/45 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950/60'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Needs GPS ({missingGpsCount})</span>
            </button>
          )}

          {isAdmin && onToggleShowInactive && (
            <button
              type="button"
              role="switch"
              aria-checked={showInactive}
              onClick={onToggleShowInactive}
              title="Admin: show inactive repeaters so you can review or reactivate them"
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-500 ${
                showInactive
                  ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-400 dark:bg-indigo-500 dark:text-slate-950'
                  : 'border-indigo-300 bg-indigo-50 text-indigo-900 hover:bg-indigo-100 dark:border-indigo-500/45 dark:bg-indigo-950/40 dark:text-indigo-200 dark:hover:bg-indigo-950/60'
              }`}
            >
              {showInactive ? (
                <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {showInactive ? 'Showing Inactive' : 'Inactive'} ({inactiveCount})
              </span>
            </button>
          )}
        </div>

        {/* Right: Compact Count + Reset */}
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-mono tabular-nums font-medium whitespace-nowrap">
            {visibleGroupCount} {visibleGroupCount === 1 ? 'setup' : 'setups'} · {visibleSiteCount}{' '}
            ch
          </span>

          {hasAnyActiveFilter && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Filter Drawer */}
      <div
        id="hearing-filter-drawer"
        className={`grid transition-[grid-template-rows] duration-200 ease-out ${
          isDrawerOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="overflow-hidden">
          <div className="border-t border-slate-200 px-3 py-3 sm:px-4 dark:border-slate-800">
            {/* Responsive Glove-Friendly 8-Channel Filter Grid */}
            <div
              role="radiogroup"
              aria-label="Filter by GMRS Repeater Channel"
              className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1.5"
            >
              <button
                type="button"
                role="radio"
                aria-checked={selectedChannelKey === 'all'}
                onClick={() => onSelectChannelKey('all')}
                className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  selectedChannelKey === 'all'
                    ? 'border-amber-600 bg-amber-600 text-white dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936]'
                }`}
              >
                <span className="text-xs font-bold leading-none">All</span>
                <span
                  className={`mt-1 font-mono text-[10px] leading-none ${
                    selectedChannelKey === 'all'
                      ? 'text-amber-100 dark:text-slate-900'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  8 Ch
                </span>
              </button>

              {GMRS_REPEATER_CHANNELS.map((ch) => {
                const active = selectedChannelKey === ch.filterKey;
                return (
                  <button
                    key={ch.filterKey}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onSelectChannelKey(active ? 'all' : ch.filterKey)}
                    className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                      active
                        ? 'border-amber-600 bg-amber-600 text-white dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950'
                        : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936]'
                    }`}
                  >
                    <span className="font-mono text-xs font-bold tabular-nums leading-none">
                      {ch.filterKey}
                    </span>
                    <span
                      className={`mt-1 font-mono text-[10px] tabular-nums leading-none ${
                        active
                          ? 'text-amber-100 dark:text-slate-900'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      .{Math.round((ch.outputFreq - 462) * 1000)
                        .toString()
                        .padStart(3, '0')}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Tone Dropdown + Full-Width Search Box */}
            <div className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-12">
              <div className="md:col-span-4">
                <label htmlFor="filter-tone-select" className="sr-only">
                  Filter by Tone
                </label>
                <select
                  id="filter-tone-select"
                  value={selectedTone}
                  onChange={(e) => onSelectTone(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs sm:text-sm font-medium text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 cursor-pointer"
                >
                  <option value="all">Tone: All Tones</option>
                  {availableTones.map((toneKey) => (
                    <option key={toneKey} value={toneKey}>
                      Tone: {toneKey === 'CSQ' ? 'CSQ (No Tone)' : toneKey}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative md:col-span-8">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchQueryChange(e.target.value)}
                  placeholder="Search peak, city, CH #, or callsign"
                  aria-label="Search repeaters by peak, city, memory channel, or callsign"
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Secondary Filter Switches: Open Only + Hide RX Only */}
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                role="switch"
                aria-checked={showClosed}
                onClick={onToggleShowClosed}
                className={`flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  showClosed
                    ? 'border-amber-500/60 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:bg-[#222936]'
                }`}
              >
                {showClosed ? (
                  <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {showClosed
                    ? `Closed Shown (${closedCount})`
                    : `Open Only (${closedCount} hidden)`}
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={hideRxOnly}
                onClick={onToggleHideRxOnly}
                className={`flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500 ${
                  hideRxOnly
                    ? 'border-emerald-600/70 bg-emerald-50 text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:bg-[#222936]'
                }`}
              >
                {hideRxOnly ? (
                  <VolumeX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {hideRxOnly
                    ? 'Hiding RX Only (TX / RX Only)'
                    : `Hide RX Only${rxOnlyCount > 0 ? ` (${rxOnlyCount})` : ''}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

