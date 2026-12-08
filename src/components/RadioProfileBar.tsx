import React, { useEffect, useState } from 'react';
import { Crosshair, MapPin, Mountain, Radio } from 'lucide-react';
import { LOCATION_PRESETS } from '../data/starterRepeaters';
import type { ChannelLabelMode, UserCoordinates } from '../types/repeater';
import { formatCoordinates } from '../utils/geo';
import { CHANNEL_LABEL_OPTIONS } from '../utils/radioTranslator';

interface RadioProfileBarProps {
  channelLabelMode: ChannelLabelMode;
  onChannelLabelModeChange: (mode: ChannelLabelMode) => void;
  locationPresetId: string;
  userCoords: UserCoordinates;
  userElevationFt: number;
  elevationSourceLabel: 'Preset' | 'Live GPS' | 'Manual';
  onUserElevationChange: (elevFt: number) => void;
  gpsLoading: boolean;
  gpsError: string | null;
  onSelectLocationPreset: (presetId: string) => void;
  onRequestLiveGps: () => void;
}

export const RadioProfileBar: React.FC<RadioProfileBarProps> = ({
  channelLabelMode,
  onChannelLabelModeChange,
  locationPresetId,
  userCoords,
  userElevationFt,
  elevationSourceLabel,
  onUserElevationChange,
  gpsLoading,
  gpsError,
  onSelectLocationPreset,
  onRequestLiveGps,
}) => {
  const [elevInput, setElevInput] = useState<string>(String(userElevationFt));

  useEffect(() => {
    setElevInput(String(userElevationFt));
  }, [userElevationFt]);

  return (
    <section
      aria-label="Radio channel labeling, GPS position, and elevation controls"
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#14181F]"
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-end">
        {/* Universal 3-Option Radio Channel Label Selector */}
        <div className="lg:col-span-6">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-400">
              <Radio className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Radio Channel Labeling</span>
            </label>
            <span className="text-xs text-slate-500 dark:text-slate-400">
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
                  className={`flex min-h-[52px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                    active
                      ? 'border-slate-950 bg-slate-950 text-white dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700/80 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-[#222936]'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-bold leading-tight whitespace-nowrap truncate max-w-full">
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
        </div>

        {/* GPS & Simulated Corridor Location + My Elevation (ft) */}
        <div className="lg:col-span-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            {/* Location Dropdown + Live GPS Button */}
            <div className="sm:col-span-8">
              <div className="mb-2 flex items-center justify-between gap-2">
                <label
                  htmlFor="simulate-location-select"
                  className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-400"
                >
                  <MapPin className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>I-15 Position</span>
                </label>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 truncate">
                  {formatCoordinates(userCoords.latitude, userCoords.longitude)}
                </span>
              </div>

              <div className="flex items-stretch gap-2">
                <select
                  id="simulate-location-select"
                  value={locationPresetId}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'live-gps') {
                      onRequestLiveGps();
                    } else {
                      onSelectLocationPreset(val);
                    }
                  }}
                  className="min-h-[52px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 cursor-pointer"
                >
                  <option value="live-gps">Live Satellite GPS</option>
                  <optgroup label="Simulate I-15 Corridor Location">
                    {LOCATION_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        Simulate: {preset.label}
                      </option>
                    ))}
                  </optgroup>
                </select>

                <button
                  type="button"
                  onClick={onRequestLiveGps}
                  disabled={gpsLoading}
                  title="Acquire live satellite GPS coordinates and altitude"
                  className={`inline-flex min-h-[52px] min-w-[52px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
                    userCoords.source === 'gps'
                      ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936]'
                  }`}
                >
                  <Crosshair
                    className={`h-4 w-4 shrink-0 ${gpsLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{gpsLoading ? '...' : 'GPS'}</span>
                </button>
              </div>
            </div>

            {/* My Elevation (ft) Fallback / Override Input */}
            <div className="sm:col-span-4">
              <div className="mb-2 flex items-center justify-between gap-1">
                <label
                  htmlFor="user-elevation-input"
                  className="flex items-center gap-1 text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-400 whitespace-nowrap"
                >
                  <Mountain className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>My Elev (ft)</span>
                </label>
                <span
                  className={`text-[10px] truncate ${
                    elevationSourceLabel === 'Live GPS'
                      ? 'font-bold text-emerald-600 dark:text-emerald-400'
                      : elevationSourceLabel === 'Manual'
                      ? 'font-semibold text-amber-700 dark:text-amber-400'
                      : 'font-medium text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {elevationSourceLabel}
                </span>
              </div>

              <div className="relative">
                <input
                  id="user-elevation-input"
                  type="number"
                  inputMode="numeric"
                  min={-300}
                  max={16000}
                  step={50}
                  value={elevInput}
                  onChange={(e) => {
                    const nextRaw = e.target.value;
                    setElevInput(nextRaw);
                    const parsed = Number.parseInt(nextRaw, 10);
                    if (!Number.isNaN(parsed)) {
                      onUserElevationChange(parsed);
                    }
                  }}
                  onBlur={() => {
                    const parsed = Number.parseInt(elevInput, 10);
                    if (Number.isNaN(parsed)) {
                      setElevInput(String(userElevationFt));
                    }
                  }}
                  aria-label="Your current elevation in feet for Line-of-Sight calculation"
                  className="min-h-[52px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-3 pr-9 font-mono text-sm font-bold tabular-nums text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-slate-400">
                  ft
                </span>
              </div>
            </div>
          </div>

          {gpsError && (
            <p className="mt-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
              {gpsError}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
