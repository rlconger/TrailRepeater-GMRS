import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Smartphone, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import type { Repeater } from '../types/repeater';
import { formatToneDisplay } from '../utils/radioTranslator';
import {
  CHECK_REASON_LABELS,
  formatHowLongAgo,
  getRepeaterCheckKey,
  recordRepeaterCheck,
  useRepeaterCheck,
  type CheckReason,
} from '../utils/repeaterChecks';

interface RepeaterCheckControlsProps {
  site: Repeater;
  onShareLocalToCommunity?: (site: Repeater) => void;
}

const REASONS: CheckReason[] = ['no_response', 'no_access', 'owner_down'];

/**
 * "Worked" / "Not working" buttons plus a one-line status
 * ("Last worked 3 days ago", "2 riders reported trouble", "Likely down").
 * Works offline: taps are saved on the phone and sent when there's signal.
 */
export const RepeaterCheckControls: React.FC<RepeaterCheckControlsProps> = ({
  site,
  onShareLocalToCommunity,
}) => {
  const key = site.isMobileChannel || site.isRxOnly ? null : getRepeaterCheckKey(site);
  const view = useRepeaterCheck(key);
  const [askingWhy, setAskingWhy] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  useEffect(() => {
    if (!savedNote) return;
    const timer = window.setTimeout(() => setSavedNote(null), 4000);
    return () => window.clearTimeout(timer);
  }, [savedNote]);

  // Repeaters kept only on this phone (imported from a radio file, or added with
  // "Save Locally Only") have nobody to share a report with.
  if (!key && site.source === 'imported' && !site.isMobileChannel && !site.isRxOnly) {
    return (
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-amber-300/90 bg-amber-50/50 px-2.5 py-1.5 text-[11px] text-amber-950/85 dark:border-amber-500/35 dark:bg-amber-950/20 dark:text-amber-200/90">
        <span className="inline-flex items-center gap-1.5">
          <Smartphone className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>Saved on this phone only — not visible to buddies</span>
        </span>
        {onShareLocalToCommunity && (
          <button
            type="button"
            onClick={() => onShareLocalToCommunity(site)}
            className="font-bold text-amber-800 underline decoration-amber-500/70 underline-offset-2 hover:text-amber-950 dark:text-amber-300 dark:hover:text-amber-200 whitespace-nowrap cursor-pointer"
          >
            Share to Community
          </button>
        )}
      </div>
    );
  }

  if (!key || !view) return null;

  const { health, mine } = view;
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;

  const save = (result: 'worked' | 'not_working', reason: CheckReason | null = null) => {
    recordRepeaterCheck(key, result, reason);
    setAskingWhy(false);
    setSavedNote(
      online ? 'Thanks, saved.' : 'Saved on your phone. It will send when you have signal.'
    );
  };

  // ---- Status line -------------------------------------------------------
  let status: React.ReactNode;
  if (health?.status === 'likely_down') {
    status = (
      <span className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Likely down: {health.downReports} riders reported trouble
      </span>
    );
  } else if (health?.status === 'reported') {
    status = (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {health.downReports === 1 ? '1 rider' : `${health.downReports} riders`} reported trouble
        {health.lastReportAt ? ` ${formatHowLongAgo(health.lastReportAt)}` : ''}
        {health.lastWorkedAt ? ` · last worked ${formatHowLongAgo(health.lastWorkedAt)}` : ''}
      </span>
    );
  } else if (health?.lastWorkedAt) {
    status = (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Last worked {formatHowLongAgo(health.lastWorkedAt)}
      </span>
    );
  } else {
    status = (
      <span className="text-xs text-slate-500 dark:text-slate-400">
        No rider reports yet
      </span>
    );
  }

  const tone = formatToneDisplay(site.txTone, site.txToneType, site.dtcsPolarity);

  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {status}
        {mine && !mine.uploaded && (
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <Clock className="h-3 w-3" aria-hidden="true" />
            Your report is waiting for signal
          </span>
        )}
      </div>

      {!askingWhy ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => save('worked')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-sm font-bold text-emerald-800 active:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200"
          >
            <ThumbsUp className="h-4 w-4" aria-hidden="true" />
            Worked
          </button>
          <button
            type="button"
            onClick={() => setAskingWhy(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 text-sm font-bold text-rose-800 active:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200"
          >
            <ThumbsDown className="h-4 w-4" aria-hidden="true" />
            Not working
          </button>
        </div>
      ) : (
        <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 dark:border-rose-500/30 dark:bg-rose-950/30">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              What happened?
            </p>
            <button
              type="button"
              onClick={() => setAskingWhy(false)}
              aria-label="Cancel"
              className="-m-1 inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-300">
            Quick check first: tone <span className="font-bold">{tone}</span>, radio set to
            repeater mode (+5 MHz offset), and you're within range.
          </p>
          <div className="grid gap-2">
            {REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => save('not_working', reason)}
                className="min-h-[44px] rounded-xl border border-rose-300 bg-white px-3 text-left text-sm font-semibold text-rose-900 active:bg-rose-100 dark:border-rose-500/40 dark:bg-[#14181F] dark:text-rose-100"
              >
                {CHECK_REASON_LABELS[reason]}
              </button>
            ))}
          </div>
        </div>
      )}

      {savedNote && (
        <p role="status" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
          {savedNote}
        </p>
      )}
    </div>
  );
};
