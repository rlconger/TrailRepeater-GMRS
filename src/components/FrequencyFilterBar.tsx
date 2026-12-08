import React from 'react';
import {
  AlertTriangle,
  Compass,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
  SlidersHorizontal,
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
  needsGpsOnly: boolean;
  onToggleNeedsGpsOnly: () => void;
  missingGpsCount: number;
  channelTypeFilter: ChannelTypeFilter;
  onChangeChannelTypeFilter: (filter: ChannelTypeFilter) => void;
  mobileChannelCount: number;
  visibleGroupCount: number;
  visibleSiteCount: number;
  onClearFilters: () => void;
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
  needsGpsOnly,
  onToggleNeedsGpsOnly,
  missingGpsCount,
  channelTypeFilter,
  onChangeChannelTypeFilter,
  mobileChannelCount,
  visibleGroupCount,
  visibleSiteCount,
  onClearFilters,
}) => {
  const hasActiveFilter =
    selectedChannelKey !== 'all' ||
    selectedTone !== 'all' ||
    searchQuery.trim() !== '' ||
    needsGpsOnly ||
    channelTypeFilter !== 'all';

  return (
    <section
      aria-label="What am I hearing frequency and tone filter"
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#14181F]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal
            className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0"
            aria-hidden="true"
          />
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            What Am I Hearing?
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Filter by Channel or Tone
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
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
              <span>Needs GPS Info ({missingGpsCount})</span>
            </button>
          )}

          {/* Subtle Fixed Repeaters vs Mobile / Trail Channel Filter */}
          <div
            role="radiogroup"
            aria-label="Filter fixed repeaters or mobile trail channels"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-700/90 dark:bg-[#1B212C]"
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
              Repeaters Only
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
                Mobile / Trail{mobileChannelCount > 0 ? ` (${mobileChannelCount})` : ''}
              </span>
            </button>
          </div>

          <span className="font-mono tabular-nums font-medium">
            {visibleGroupCount} {visibleGroupCount === 1 ? 'setup' : 'setups'} · {visibleSiteCount}{' '}
            {visibleSiteCount === 1 ? 'channel' : 'channels'}
          </span>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Responsive Glove-Friendly Channel Filter Grid (All 8 channels visible with zero horizontal scroll) */}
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
          className={`flex min-h-[46px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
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
              className={`flex min-h-[46px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-center transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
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

      {/* Tone Selector + Search + Open/Closed Toggle */}
      <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <label htmlFor="filter-tone-select" className="sr-only">
            Filter by Tone
          </label>
          <select
            id="filter-tone-select"
            value={selectedTone}
            onChange={(e) => onSelectTone(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 cursor-pointer"
          >
            <option value="all">Filter by Tone: All Tones</option>
            {availableTones.map((toneKey) => (
              <option key={toneKey} value={toneKey}>
                Tone: {toneKey === 'CSQ' ? 'CSQ (No Tone)' : toneKey}
              </option>
            ))}
          </select>
        </div>

        <div className="relative sm:col-span-5">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search peak, city, CH #, or callsign..."
            aria-label="Search repeaters by site, memory channel, region, or callsign"
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:placeholder:text-slate-400"
          />
        </div>

        <div className="sm:col-span-3">
          <button
            type="button"
            role="switch"
            aria-checked={showClosed}
            onClick={onToggleShowClosed}
            className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
              showClosed
                ? 'border-amber-500/60 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:bg-[#222936]'
            }`}
          >
            {showClosed ? (
              <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {showClosed ? `Closed Shown (${closedCount})` : `Open Only (${closedCount} hidden)`}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};
