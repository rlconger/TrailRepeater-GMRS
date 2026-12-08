import React from 'react';
import { Mountain, ShieldAlert, SignalHigh } from 'lucide-react';
import {
  formatElevationAdvantage,
  type LosEstimate,
} from '../utils/los';

interface LosBadgeProps {
  los: LosEstimate;
  compact?: boolean;
  pillOnly?: boolean;
}

export const LosBadge: React.FC<LosBadgeProps> = ({
  los,
  compact = false,
  pillOnly = false,
}) => {
  const styles =
    los.status === 'strong'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300'
      : los.status === 'fringe'
        ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
        : 'border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-950/45 dark:text-red-300';

  const Icon =
    los.status === 'strong'
      ? SignalHigh
      : los.status === 'fringe'
        ? Mountain
        : ShieldAlert;

  if (pillOnly) {
    const shortLabel =
      los.status === 'strong'
        ? 'Strong LOS'
        : los.status === 'fringe'
          ? 'Fringe'
          : 'Out of Range';
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${styles}`}
      >
        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>{shortLabel}</span>
      </span>
    );
  }

  return (
    <div className={compact ? 'space-y-1' : 'mt-1.5 space-y-1'}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${styles}`}
        >
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{los.label}</span>
        </span>
        <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
          {formatElevationAdvantage(los.elevationAdvantageFt)}
        </span>
        <span aria-hidden="true" className="text-slate-400 dark:text-slate-600 text-[11px]">
          ·
        </span>
        <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
          ~{Math.round(los.horizonMiles)} mi horizon
        </span>
      </div>
      {los.status === 'fringe' && !compact && (
        <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300/90">
          Check Map View (Topo) for blocking terrain ridges.
        </p>
      )}
    </div>
  );
};

