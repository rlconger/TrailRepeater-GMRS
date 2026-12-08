import React, { useEffect, useRef, useState } from 'react';
import { Check, Crosshair, MapPin, Mountain, Pencil } from 'lucide-react';
import { LOCATION_PRESETS } from '../data/starterRepeaters';
import type { UserCoordinates } from '../types/repeater';

interface RadioProfileBarProps {
  locationPresetId: string;
  userCoords: UserCoordinates;
  userElevationFt: number;
  elevationSourceLabel: 'Preset' | 'Live GPS' | 'Manual';
  onUserElevationChange: (elevFt: number) => void;
  gpsLoading: boolean;
  gpsError: string | null;
  isGpsTracking: boolean;
  lastGpsUpdatedAt: number | null;
  onSelectLocationPreset: (presetId: string) => void;
  onRequestLiveGps: () => void;
}

function formatCompactCoordinates(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${latDir}, ${Math.abs(lon).toFixed(2)}°${lonDir}`;
}

function formatRelativeGpsTime(updatedAt: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - updatedAt) / 1000));
  if (diffSec < 60) return 'Updated just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Updated ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  return `Updated ${diffHr}h ago`;
}

export const RadioProfileBar: React.FC<RadioProfileBarProps> = ({
  locationPresetId,
  userCoords,
  userElevationFt,
  elevationSourceLabel,
  onUserElevationChange,
  gpsLoading,
  gpsError,
  isGpsTracking,
  lastGpsUpdatedAt,
  onSelectLocationPreset,
  onRequestLiveGps,
}) => {
  const [isEditingElev, setIsEditingElev] = useState(false);
  const [elevInput, setElevInput] = useState<string>(String(userElevationFt));
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const elevInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isEditingElev) {
      setElevInput(String(userElevationFt));
    }
  }, [userElevationFt, isEditingElev]);

  useEffect(() => {
    if (isEditingElev) {
      elevInputRef.current?.focus();
      elevInputRef.current?.select();
    }
  }, [isEditingElev]);

  useEffect(() => {
    if (!lastGpsUpdatedAt) return;
    setNowTick(Date.now());
    const intervalId = window.setInterval(() => {
      setNowTick(Date.now());
    }, 15_000);
    return () => window.clearInterval(intervalId);
  }, [lastGpsUpdatedAt]);

  const liveTrackingActive = isGpsTracking && locationPresetId === 'live-gps';
  const hasLiveFix = liveTrackingActive && userCoords.source === 'gps';
  const relativeUpdatedText =
    hasLiveFix && lastGpsUpdatedAt !== null
      ? formatRelativeGpsTime(lastGpsUpdatedAt, nowTick)
      : null;

  const commitElevation = () => {
    const parsed = Number.parseInt(elevInput, 10);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(-300, Math.min(20000, parsed));
      onUserElevationChange(clamped);
      setElevInput(String(clamped));
    } else {
      setElevInput(String(userElevationFt));
    }
    setIsEditingElev(false);
  };

  return (
    <section
      aria-label="GPS position and elevation status bar"
      className="rounded-xl border border-slate-200 bg-white px-3 py-2 sm:px-3.5 dark:border-slate-800 dark:bg-[#14181F]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Active Location Mode / Compact Simulate Selector + Coordinates + Inline Editable Elevation */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <MapPin
              className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <label htmlFor="simulate-location-select" className="sr-only">
              Active GPS or simulated demo location
            </label>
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
              className="min-h-[36px] max-w-[185px] sm:max-w-[230px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 cursor-pointer truncate"
            >
              <option value="live-gps">Live GPS</option>
              <optgroup label="Simulate Demo Location">
                {LOCATION_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    Simulate: {preset.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Coordinates */}
          <span
            className="font-mono text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap"
            title={`${userCoords.latitude.toFixed(5)}, ${userCoords.longitude.toFixed(5)}`}
          >
            {formatCompactCoordinates(userCoords.latitude, userCoords.longitude)}
          </span>

          <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
            ·
          </span>

          {/* Clickable Elevation Chip / Inline Manual Editor */}
          {isEditingElev ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitElevation();
              }}
              className="inline-flex items-center gap-1"
            >
              <Mountain
                className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <input
                ref={elevInputRef}
                type="number"
                inputMode="numeric"
                min={-300}
                max={20000}
                step={50}
                value={elevInput}
                onChange={(e) => setElevInput(e.target.value)}
                onBlur={commitElevation}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setElevInput(String(userElevationFt));
                    setIsEditingElev(false);
                  }
                }}
                aria-label="Edit your elevation in feet"
                className="h-8 w-20 rounded-md border border-amber-500 bg-white px-2 font-mono text-xs font-bold tabular-nums text-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:bg-[#0E1116] dark:text-slate-100"
              />
              <span className="font-mono text-[11px] font-semibold text-slate-500">ft</span>
              <button
                type="submit"
                onMouseDown={(e) => e.preventDefault()}
                aria-label="Save manual elevation"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingElev(true)}
              title="Tap to edit your elevation manually for Line-of-Sight calculation"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-transparent px-2 py-1 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-200 hover:bg-slate-50 dark:text-slate-200 dark:hover:border-slate-700 dark:hover:bg-[#1B212C] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
            >
              <Mountain
                className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <span className="font-mono tabular-nums">
                Elev: {userElevationFt.toLocaleString()} ft
              </span>
              <span
                className={`text-[10px] ${
                  elevationSourceLabel === 'Live GPS'
                    ? 'font-bold text-emerald-600 dark:text-emerald-400'
                    : elevationSourceLabel === 'Manual'
                    ? 'font-semibold text-amber-700 dark:text-amber-400'
                    : 'font-medium text-slate-400 dark:text-slate-500'
                }`}
              >
                {elevationSourceLabel}
              </span>
              <Pencil className="h-3 w-3 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Right: Compact Live GPS Tracking Button */}
        <button
          type="button"
          onClick={onRequestLiveGps}
          disabled={gpsLoading}
          title={
            hasLiveFix
              ? 'Live GPS tracking active (tap to force refresh)'
              : 'Start continuous live satellite GPS tracking'
          }
          className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 ${
            hasLiveFix
              ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400'
              : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936]'
          }`}
        >
          {hasLiveFix ? (
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75 dark:bg-slate-950" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-white dark:bg-slate-950" />
            </span>
          ) : (
            <Crosshair
              className={`h-3.5 w-3.5 shrink-0 ${gpsLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          )}
          <span>{gpsLoading ? 'Locating...' : hasLiveFix ? 'Live Tracking' : 'GPS'}</span>
        </button>
      </div>

      {/* Subtle Live Tracking Timestamp (only visible when Live GPS is active) */}
      {relativeUpdatedText && !gpsError && (
        <div className="mt-1.5 flex items-center gap-1.5 border-t border-slate-100 pt-1.5 text-[11px] font-medium text-emerald-700 dark:border-slate-800/80 dark:text-emerald-400">
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" />
          </span>
          <span>{relativeUpdatedText}</span>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <span className="text-slate-500 dark:text-slate-400">
            Auto-updates every 500 ft or 2 min
          </span>
        </div>
      )}

      {gpsError && (
        <p className="mt-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
          {gpsError}
        </p>
      )}
    </section>
  );
};
