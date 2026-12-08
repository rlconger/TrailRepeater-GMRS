import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import type { Repeater } from '../types/repeater';
import { isGenericBaseChannelEntry } from '../utils/csvParser';

interface DatabaseSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  repeaters: Repeater[];
  onMergeDatabase: (incoming: Repeater[]) => Promise<void>;
  onReplaceDatabase: (incoming: Repeater[]) => Promise<void>;
}

interface BackupPayload {
  format: 'trailrepeater-gmrs-backup-v1';
  exportedAt: string;
  repeaterCount: number;
  repeaters: Repeater[];
}

function parseSharedJsonDatabase(rawText: string): Repeater[] | null {
  try {
    const parsed = JSON.parse(rawText);

    // 1. Standard Full Backup format
    if (parsed && Array.isArray(parsed.repeaters)) {
      const valid: Repeater[] = parsed.repeaters.filter(
        (r: unknown): r is Repeater =>
          Boolean(
            r &&
              typeof r === 'object' &&
              typeof (r as Repeater).siteName === 'string' &&
              typeof (r as Repeater).outputFreq === 'number' &&
              !isGenericBaseChannelEntry(r as Repeater)
          )
      );
      return valid.map((r: Repeater, i: number) => ({
        ...r,
        id: r.id || `sync-${Date.now()}-${i}`,
        latitude: typeof r.latitude === 'number' && !Number.isNaN(r.latitude) ? r.latitude : null,
        longitude: typeof r.longitude === 'number' && !Number.isNaN(r.longitude) ? r.longitude : null,
        elevationFt:
          typeof r.elevationFt === 'number' && !Number.isNaN(r.elevationFt) ? r.elevationFt : null,
        hasCoordinates:
          typeof r.latitude === 'number' &&
          typeof r.longitude === 'number' &&
          !Number.isNaN(r.latitude) &&
          !Number.isNaN(r.longitude),
        isMobileChannel: Boolean(r.isMobileChannel),
      }));
    }

    // 2. Plain array of Repeaters
    if (Array.isArray(parsed)) {
      const valid: Repeater[] = parsed.filter(
        (r: unknown): r is Repeater =>
          Boolean(
            r &&
              typeof r === 'object' &&
              typeof (r as Repeater).siteName === 'string' &&
              typeof (r as Repeater).outputFreq === 'number' &&
              !isGenericBaseChannelEntry(r as Repeater)
          )
      );
      if (valid.length > 0) return valid;
    }

    return null;
  } catch {
    return null;
  }
}

export const DatabaseSyncModal: React.FC<DatabaseSyncModalProps> = ({
  isOpen,
  onClose,
  repeaters,
  onMergeDatabase,
  onReplaceDatabase,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [incomingRepeaters, setIncomingRepeaters] = useState<Repeater[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const withGpsCount = repeaters.filter((r) => r.hasCoordinates).length;
  const mobileCount = repeaters.filter((r) => r.isMobileChannel).length;
  const missingGpsCount = repeaters.filter(
    (r) => !r.hasCoordinates && !r.isMobileChannel
  ).length;

  const buildBackupJson = () => {
    const payload: BackupPayload = {
      format: 'trailrepeater-gmrs-backup-v1',
      exportedAt: new Date().toISOString(),
      repeaterCount: repeaters.length,
      repeaters,
    };
    return JSON.stringify(payload, null, 2);
  };

  const getBackupFileName = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    return `trailrepeater-gmrs-backup-${dateStamp}.json`;
  };

  const triggerDownload = (jsonStr: string, fileName: string) => {
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleShareOrExportFullDb = async () => {
    setError(null);
    const jsonStr = buildBackupJson();
    const fileName = getBackupFileName();

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([jsonStr], fileName, { type: 'application/json' });
        const canShareFiles =
          typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

        if (canShareFiles) {
          await navigator.share({
            title: 'TrailRepeater GMRS Full Database',
            text: `TrailRepeater GMRS database (${repeaters.length} repeaters, ${withGpsCount} with GPS). Import via Sync / Backup.`,
            files: [file],
          });
          setStatusMessage(`Shared ${fileName} via AirDrop / Quick Share.`);
          return;
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    triggerDownload(jsonStr, fileName);
    setStatusMessage(`Downloaded ${fileName} (${repeaters.length} repeaters).`);
  };

  const handleDownloadOnly = () => {
    setError(null);
    const jsonStr = buildBackupJson();
    const fileName = getBackupFileName();
    triggerDownload(jsonStr, fileName);
    setStatusMessage(`Saved ${fileName} locally.`);
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setStatusMessage(null);
    setLoadedFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseSharedJsonDatabase(String(reader.result ?? ''));
      if (!parsed || parsed.length === 0) {
        setIncomingRepeaters(null);
        setError(
          'Could not read repeaters from this JSON file. Make sure it was exported from TrailRepeater GMRS Sync / Backup.'
        );
        return;
      }
      setIncomingRepeaters(parsed);
    };
    reader.readAsText(file);
  };

  const handleConfirmSync = async (mode: 'merge' | 'replace') => {
    if (!incomingRepeaters || incomingRepeaters.length === 0) return;
    if (mode === 'merge') {
      await onMergeDatabase(incomingRepeaters);
    } else {
      await onReplaceDatabase(incomingRepeaters);
    }
    setIncomingRepeaters(null);
    setLoadedFileName(null);
    setError(null);
    setStatusMessage(null);
    onClose();
  };

  const incomingGpsCount = incomingRepeaters
    ? incomingRepeaters.filter((r) => r.hasCoordinates).length
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-700 dark:bg-[#14181F]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <Database
              className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2
                id="sync-modal-title"
                className="text-base font-bold text-slate-950 dark:text-slate-50 truncate"
              >
                Group Database Sync &amp; Backup
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Share all custom GPS fixes &amp; notes offline at the trailhead
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sync & Backup modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Current Local Database Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs dark:border-slate-800 dark:bg-[#0E1116]">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              On This Device
            </span>
            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
              {repeaters.length} total · {withGpsCount} with GPS
              {mobileCount > 0 ? ` · ${mobileCount} mobile` : ''}
              {missingGpsCount > 0 ? ` · ${missingGpsCount} missing GPS` : ''}
            </span>
          </div>

          {/* 1. Share / Export Full Database (.json) */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-950 dark:text-slate-100">
              1. Share / Export Full Database (.json)
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Exports every repeater along with your manually added GPS coordinates, elevations, callsigns, and notes into one `.json` file ready for AirDrop or Quick Share.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleShareOrExportFullDb}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
              >
                <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Share via AirDrop / Quick Share</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadOnly}
                title="Download backup JSON directly"
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936] cursor-pointer"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </section>

          <hr className="border-slate-200 dark:border-slate-800" />

          {/* 2. Load Shared Database (.json) */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-slate-950 dark:text-slate-100">
              2. Load Shared Database (.json)
            </h3>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Import a `.json` backup beamed from a riding buddy to instantly sync all custom GPS coordinates and elevations offline.
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFilePick}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-900 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936] cursor-pointer"
            >
              <Upload className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>
                {loadedFileName ? `Selected: ${loadedFileName}` : 'Choose Shared .JSON File'}
              </span>
            </button>

            {incomingRepeaters && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 space-y-3 dark:border-emerald-500/35 dark:bg-emerald-950/30">
                <div className="text-xs font-semibold text-emerald-950 dark:text-emerald-200">
                  Ready to sync: {incomingRepeaters.length} repeaters ({incomingGpsCount} with GPS coordinates)
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleConfirmSync('merge')}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 cursor-pointer"
                  >
                    Merge &amp; Update GPS
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmSync('replace')}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-emerald-700 px-3.5 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-400 dark:text-emerald-200 dark:hover:bg-emerald-500/20 cursor-pointer"
                  >
                    Replace Full DB
                  </button>
                </div>
              </div>
            )}
          </section>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}

          {statusMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
