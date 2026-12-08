import React from 'react';
import { CloudRain, HelpCircle, QrCode, Volume2 } from 'lucide-react';
import type { GmrsTermId } from '../data/gmrsGlossary';
import {
  NOAA_WEATHER_CHANNELS,
  type NoaaWeatherChannel,
} from '../utils/radioTranslator';

interface WeatherTabViewProps {
  onShareNoaaWeather: (wx: NoaaWeatherChannel) => void;
  onExplainTerm: (termId: GmrsTermId) => void;
}

export const WeatherTabView: React.FC<WeatherTabViewProps> = ({
  onShareNoaaWeather,
  onExplainTerm,
}) => {
  return (
    <section aria-label="NOAA Weather Radio channels WX 1 through WX 7" className="space-y-4">
      {/* Compact Offline Weather Info Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-sky-200/90 bg-sky-50/75 px-4 py-3 dark:border-sky-500/35 dark:bg-sky-950/25">
        <div className="flex items-start gap-2.5 min-w-0">
          <CloudRain
            className="mt-0.5 h-5 w-5 shrink-0 text-sky-600 dark:text-sky-400"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-950 dark:text-slate-50">
              All 7 Standard NOAA Weather Radio Frequencies (Offline)
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Available anywhere in the US with zero cell service. Tune in{' '}
              <strong className="font-semibold text-slate-900 dark:text-slate-100">VFO mode</strong>{' '}
              with squelch tone OFF (CSQ) — transmit is disabled.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExplainTerm('rx-only');
          }}
          title="What does RX Only mean? Tap to explain"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-400 bg-amber-100/90 px-2.5 py-1 text-xs font-bold text-amber-950 transition-colors hover:border-amber-500 hover:bg-amber-200/80 dark:border-amber-500/50 dark:bg-amber-500/20 dark:text-amber-300 dark:hover:border-amber-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
        >
          <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>RX Only · No Tone (CSQ)</span>
          <HelpCircle className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
        </button>
      </div>

      {/* Large Glove-Friendly WX 1–7 Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {NOAA_WEATHER_CHANNELS.map((wx) => (
          <article
            key={wx.id}
            className="flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 transition-colors hover:border-sky-300 dark:border-slate-800 dark:bg-[#14181F] dark:hover:border-sky-500/45"
          >
            <div>
              {/* Card Header: WX Channel Badge + Capability Pill */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex min-h-[36px] min-w-[56px] items-center justify-center rounded-xl bg-sky-700 px-2.5 py-1 font-display text-lg font-extrabold tracking-tight text-white dark:bg-sky-500 dark:text-slate-950 whitespace-nowrap">
                    {wx.label}
                  </span>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      NOAA Weather
                    </div>
                    <div className="font-mono text-xs font-medium text-slate-600 dark:text-slate-300">
                      VHF FM · Narrow/Wide
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onExplainTerm('rx-only');
                  }}
                  title="What does RX Only mean? Tap to explain"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400 bg-amber-100/90 px-2 py-1 text-[11px] font-bold text-amber-950 transition-colors hover:border-amber-500 hover:bg-amber-200/80 dark:border-amber-500/50 dark:bg-amber-500/20 dark:text-amber-300 dark:hover:border-amber-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                >
                  <Volume2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>RX Only</span>
                  <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
                </button>
              </div>

              {/* Large Frequency Readout */}
              <div className="my-3.5 border-y border-slate-200 py-3.5 dark:border-slate-800">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Receive Frequency (VFO)
                </div>
                <div className="mt-1 font-mono text-2xl sm:text-[28px] font-bold tabular-nums leading-none tracking-tight text-slate-950 dark:text-amber-400 whitespace-nowrap">
                  {wx.freq.toFixed(3)} MHz
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExplainTerm('tx-rx-tone');
                    }}
                    title="What does No Tone (CSQ) mean? Tap to explain"
                    className="inline-flex items-center gap-1 rounded-md border border-amber-300/80 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900 transition-colors hover:border-amber-500 hover:bg-amber-100/80 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:border-amber-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
                  >
                    <span>RX Only · No Tone (CSQ)</span>
                    <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
                  </button>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Transmit disabled
                  </span>
                </div>
              </div>
            </div>

            {/* Glove-Friendly One-Tap Group Share / QR Button */}
            <button
              type="button"
              onClick={() => onShareNoaaWeather(wx)}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
            >
              <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Group Share / QR</span>
            </button>
          </article>
        ))}
      </div>
    </section>
  );
};
