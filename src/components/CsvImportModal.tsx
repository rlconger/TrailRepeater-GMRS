import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Download,
  FileSpreadsheet,
  RadioTower,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { Repeater } from '../types/repeater';
import {
  exportRepeatersToChirpCsv,
  parseRepeaterCsv,
  SAMPLE_CHIRP_CSV,
} from '../utils/csvParser';
import {
  buildSetupGroupKey,
  formatToneDisplay,
  isStandardPairRepeater,
  isValidGmrsRepeaterFreq,
} from '../utils/radioTranslator';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRepeaters: Repeater[];
  onImportMerge: (imported: Repeater[]) => Promise<void>;
  onImportReplace: (imported: Repeater[]) => Promise<void>;
  onResetStarter: () => Promise<void>;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  currentRepeaters,
  onImportMerge,
  onImportReplace,
  onResetStarter,
}) => {
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [mobileOverrides, setMobileOverrides] = useState<Record<string, boolean>>({});
  const [blankDuplexAsMobile, setBlankDuplexAsMobile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsed = useMemo(() => {
    if (!csvText.trim()) return null;
    return parseRepeaterCsv(csvText);
  }, [csvText]);

  const blankDuplexSet = useMemo(
    () => new Set(parsed?.blankDuplexIds ?? []),
    [parsed]
  );

  // Apply user's Simplex/Mobile preview selections onto parsed rows
  const effectiveRepeaters = useMemo(() => {
    if (!parsed) return [];
    return parsed.repeaters.map((r) => {
      const isBlankDuplex = blankDuplexSet.has(r.id);
      const hasOverride = Object.prototype.hasOwnProperty.call(mobileOverrides, r.id);
      let isMobile = Boolean(r.isMobileChannel);

      if (hasOverride) {
        isMobile = mobileOverrides[r.id];
      } else if (blankDuplexAsMobile && isBlankDuplex && !r.hasCoordinates) {
        isMobile = true;
      }

      if (isMobile === Boolean(r.isMobileChannel)) {
        return r;
      }

      if (isMobile) {
        return {
          ...r,
          isMobileChannel: true,
          offset: isBlankDuplex ? 0 : r.offset,
          latitude: null,
          longitude: null,
          elevationFt: null,
          hasCoordinates: false,
          coordsAutoMatched: false,
          region: r.region === 'CSV Import' ? 'Mobile / Trail' : r.region,
        };
      }

      return {
        ...r,
        isMobileChannel: false,
        offset: isValidGmrsRepeaterFreq(r.outputFreq) && r.offset === 0 ? 5.0 : r.offset,
        region: r.region === 'Mobile / Trail' ? 'CSV Import' : r.region,
      };
    });
  }, [parsed, blankDuplexSet, mobileOverrides, blankDuplexAsMobile]);

  const previewStats = useMemo(() => {
    const keys = new Set(effectiveRepeaters.map((r) => buildSetupGroupKey(r)));
    const mobileCount = effectiveRepeaters.filter((r) => r.isMobileChannel).length;
    const rxOnlyCount = effectiveRepeaters.filter((r) => r.isRxOnly).length;
    const matchedGpsCount = effectiveRepeaters.filter(
      (r) => !r.isMobileChannel && r.hasCoordinates
    ).length;
    const missingGpsCount = effectiveRepeaters.filter(
      (r) => !r.isMobileChannel && !r.isRxOnly && !r.hasCoordinates
    ).length;
    const blankDuplexUnmatchedCount = parsed
      ? parsed.repeaters.filter((r) => blankDuplexSet.has(r.id) && !r.hasCoordinates).length
      : 0;

    return {
      uniqueSetupCount: keys.size,
      mobileCount,
      rxOnlyCount,
      matchedGpsCount,
      missingGpsCount,
      blankDuplexUnmatchedCount,
    };
  }, [effectiveRepeaters, parsed, blankDuplexSet]);

  if (!isOpen) return null;

  const resetPreviewState = () => {
    setMobileOverrides({});
    setBlankDuplexAsMobile(false);
    setStatusMessage(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    resetPreviewState();
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result ?? ''));
    };
    reader.readAsText(file);
  };

  const handleDownloadBackup = () => {
    const csv = exportRepeatersToChirpCsv(currentRepeaters);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'trailrepeater-gmrs-i15.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleConfirmImport = async (mode: 'merge' | 'replace') => {
    if (effectiveRepeaters.length === 0) return;
    if (mode === 'merge') {
      await onImportMerge(effectiveRepeaters);
    } else {
      await onImportReplace(effectiveRepeaters);
    }
    setCsvText('');
    setFileName(null);
    resetPreviewState();
    onClose();
  };

  const handleReset = async () => {
    await onResetStarter();
    setStatusMessage('Restored the 12 open I-15 corridor starter repeaters.');
  };

  const toggleRowMobile = (id: string, nextValue: boolean) => {
    setMobileOverrides((prev) => ({
      ...prev,
      [id]: nextValue,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-700 dark:bg-[#14181F]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet
              className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2
                id="csv-modal-title"
                className="text-base font-bold text-slate-950 dark:text-slate-50 truncate"
              >
                Import Repeater CSV
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Smart CHIRP / RepeaterBook / myGMRS parser · Auto-detects Mobile &amp; Trail channels
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
            >
              <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{fileName ? `Loaded: ${fileName}` : 'Choose CSV File'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCsvText(SAMPLE_CHIRP_CSV);
                setFileName('sample-chirp-i15.csv');
                resetPreviewState();
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936] cursor-pointer"
            >
              <span>Load Sample CHIRP CSV</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:bg-[#222936] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Export Current CSV</span>
            </button>
          </div>

          <div>
            <label
              htmlFor="csv-paste-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Or paste CHIRP / myGMRS CSV rows (factory slots 1–30 and non-GMRS rows are skipped; ADV / TRAIL / SIMPLEX / TAC / CAMP / CAR auto-tag as Mobile)
            </label>
            <textarea
              id="csv-paste-input"
              rows={5}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                resetPreviewState();
              }}
              placeholder="Location,Name,Frequency,Duplex,Offset,Tone,rToneFreq,cToneFreq,DtcsCode,DtcsPolarity,Mode,Comment..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
            />
          </div>

          {/* Live Parsed Summary & Preview */}
          {parsed && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0E1116]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {parsed.detectedFormat} · {effectiveRepeaters.length} named channels ({previewStats.uniqueSetupCount} unique{' '}
                  {previewStats.uniqueSetupCount === 1 ? 'setup' : 'setups'})
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {parsed.skippedNonGmrs > 0 && `${parsed.skippedNonGmrs} non-GMRS skipped`}
                  {parsed.skippedNonGmrs > 0 && parsed.skippedUnnamed > 0 && ' · '}
                  {parsed.skippedUnnamed > 0 && `${parsed.skippedUnnamed} factory/generic skipped`}
                </span>
              </div>

              <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                {previewStats.matchedGpsCount} GPS matched
                {previewStats.mobileCount > 0
                  ? ` · ${previewStats.mobileCount} Mobile / Trail`
                  : ''}
                {previewStats.rxOnlyCount > 0
                  ? ` · ${previewStats.rxOnlyCount} RX Only (Listen Only)`
                  : ''}
                {previewStats.missingGpsCount > 0
                  ? ` · ${previewStats.missingGpsCount} fixed repeater${previewStats.missingGpsCount === 1 ? '' : 's'} missing GPS`
                  : ''}
              </p>

              {/* Blank Duplex Bulk Option */}
              {previewStats.blankDuplexUnmatchedCount > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/75 px-3 py-2 dark:border-sky-500/30 dark:bg-sky-950/35">
                  <span className="text-[11px] font-medium text-sky-950 dark:text-sky-200">
                    Unmatched rows with blank Duplex:
                  </span>
                  <div className="inline-flex items-center rounded-lg border border-sky-200 bg-white p-0.5 dark:border-sky-500/30 dark:bg-[#14181F]">
                    <button
                      type="button"
                      onClick={() => {
                        setBlankDuplexAsMobile(false);
                        setMobileOverrides({});
                      }}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        !blankDuplexAsMobile
                          ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                      }`}
                    >
                      Auto-Detect
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBlankDuplexAsMobile(true);
                        setMobileOverrides({});
                      }}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        blankDuplexAsMobile
                          ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                      }`}
                    >
                      Simplex / Mobile
                    </button>
                  </div>
                </div>
              )}

              {effectiveRepeaters.length > 0 ? (
                <div className="mt-3 max-h-56 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                  {effectiveRepeaters.map((r) => {
                    const isBlankDuplex = blankDuplexSet.has(r.id);
                    const isMobile = Boolean(r.isMobileChannel);
                    const showTypeToggle = isBlankDuplex || isMobile || !r.hasCoordinates;

                    return (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                      >
                        <div className="min-w-0 flex items-center flex-wrap gap-x-2 gap-y-1">
                          {typeof r.memoryChannel === 'number' && (
                            <span className="font-mono font-bold text-sky-800 dark:text-sky-300">
                              CH {r.memoryChannel}
                            </span>
                          )}
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {r.siteName}
                          </span>
                          <span
                            className={`text-[11px] ${
                              r.isRxOnly
                                ? 'font-semibold text-amber-700 dark:text-amber-300'
                                : isMobile
                                  ? 'font-semibold text-sky-700 dark:text-sky-300'
                                  : r.hasCoordinates
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'font-semibold text-red-600 dark:text-red-400'
                            }`}
                          >
                            {r.isRxOnly
                              ? 'RX Only · Listen Only'
                              : isMobile
                                ? 'Mobile / Simplex'
                                : r.hasCoordinates
                                  ? r.coordsAutoMatched
                                    ? 'I-15 GPS matched'
                                    : 'CSV GPS'
                                  : 'GPS Unknown'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1.5 font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300">
                            <span>{r.outputFreq.toFixed(4)}</span>
                            <span>·</span>
                            <span>{formatToneDisplay(r.txTone, r.txToneType, r.dtcsPolarity)}</span>
                            {!isMobile && (
                              <>
                                <span>·</span>
                                <span
                                  className={
                                    isStandardPairRepeater(r)
                                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                      : 'text-amber-700 dark:text-amber-400 font-semibold'
                                  }
                                >
                                  {isStandardPairRepeater(r) ? 'Std' : 'Split'}
                                </span>
                              </>
                            )}
                          </div>

                          {showTypeToggle && (
                            <button
                              type="button"
                              onClick={() => toggleRowMobile(r.id, !isMobile)}
                              title={
                                isMobile
                                  ? 'Switch to Fixed Repeater'
                                  : 'Mark as Simplex / Mobile (No GPS alert)'
                              }
                              className={`inline-flex min-h-[28px] items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                isMobile
                                  ? 'border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-500/20 dark:text-sky-200'
                                  : 'border-slate-300 bg-white text-slate-700 hover:border-sky-300 hover:text-sky-800 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300'
                              }`}
                            >
                              {isMobile ? (
                                <>
                                  <Compass className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  <span>Simplex/Mobile</span>
                                </>
                              ) : (
                                <>
                                  <RadioTower className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  <span>Repeater</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">
                  No valid named GMRS rows (462.550–462.725 MHz) were found. Check that your CSV includes named channel rows.
                </p>
              )}
            </div>
          )}

          {statusMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Saved locally: {currentRepeaters.length} total channels
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restore I-15 Starter List</span>
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 px-5 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={effectiveRepeaters.length === 0}
            onClick={() => handleConfirmImport('replace')}
            className="min-h-[44px] rounded-xl border border-amber-600 px-4 py-2 text-sm font-semibold text-amber-800 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-amber-500/60 dark:text-amber-300 dark:hover:bg-amber-500/15 cursor-pointer"
          >
            Replace List
          </button>

          <button
            type="button"
            disabled={effectiveRepeaters.length === 0}
            onClick={() => handleConfirmImport('merge')}
            className="min-h-[44px] rounded-xl bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
          >
            Import &amp; Merge ({effectiveRepeaters.length})
          </button>
        </div>
      </div>
    </div>
  );
};
