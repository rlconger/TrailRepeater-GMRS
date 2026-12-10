import React, { useEffect, useState } from 'react';
import {
  Crosshair,
  Loader2,
  Map as MapIcon,
  MapPin,
  Radio,
  Save,
  Send,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import type { SubmissionDraftPrefill } from '../types/community';
import type { AccessType, Repeater, ToneType, UserCoordinates } from '../types/repeater';
import { fetchElevationFt } from '../utils/elevation';
import {
  parseCoordinatePair,
  parseLatitudeInput,
  parseLongitudeInput,
} from '../utils/geo';
import { formatToneDisplay } from '../utils/radioTranslator';
import { getRepeaterCheckKey } from '../utils/repeaterChecks';
import { MapPinPickerModal } from './MapPinPickerModal';

const STANDARD_CTCSS_TONES: string[] = [
  '67.0', '69.3', '71.9', '74.4', '77.0', '79.7', '82.5', '85.4', '88.5', '91.5',
  '94.8', '97.4', '100.0', '103.5', '107.2', '110.9', '114.8', '118.8', '123.0', '127.3',
  '131.8', '136.5', '141.3', '146.2', '151.4', '156.7', '159.8', '162.2', '165.5', '167.9',
  '171.3', '173.8', '177.3', '179.9', '183.5', '186.2', '189.9', '192.8', '196.6', '199.5',
  '203.5', '206.5', '210.7', '218.1', '225.7', '229.1', '233.6', '241.8', '250.3', '254.1',
];

function toneToSelectValue(tone: string, toneType: ToneType): { select: string; custom: string } {
  if (toneType === 'CSQ' || !tone || tone.toLowerCase() === 'none' || tone.toLowerCase() === 'csq') {
    return { select: 'CSQ', custom: '' };
  }
  if (toneType === 'DCS') {
    return { select: 'DCS', custom: tone.replace(/^D/i, '').trim() };
  }
  const num = Number.parseFloat(tone);
  const formatted = Number.isFinite(num) ? num.toFixed(1) : tone.trim();
  if (STANDARD_CTCSS_TONES.includes(formatted)) {
    return { select: formatted, custom: '' };
  }
  return { select: 'DCS', custom: tone.trim() };
}

function resolveToneChoice(
  selectVal: string,
  customVal: string
): { tone: string; toneType: ToneType } | null {
  if (selectVal === 'CSQ') {
    return { tone: 'None', toneType: 'CSQ' };
  }
  if (selectVal === 'DCS') {
    const cleaned = customVal.trim().toUpperCase();
    if (!cleaned) return null;
    if (/^\d{2,3}\.\d$/.test(cleaned)) {
      return { tone: cleaned, toneType: 'CTCSS' };
    }
    return { tone: cleaned.replace(/^D/, ''), toneType: 'DCS' };
  }
  return { tone: selectVal, toneType: 'CTCSS' };
}

export interface SiteGpsUpdate {
  id: string;
  siteName: string;
  region: string;
  txTone: string;
  txToneType: ToneType;
  rxTone: string;
  rxToneType: ToneType;
  access: AccessType;
  latitude: number | null;
  longitude: number | null;
  elevationFt: number | null;
  estimatedRangeMiles: number | null;
  callsign: string;
  notes: string;
  isRxOnly: boolean;
  publishForAllRiders?: boolean;
}

interface EditSiteGpsModalProps {
  site: Repeater | null;
  userCoords?: UserCoordinates | null;
  isAdmin?: boolean;
  onClose: () => void;
  onSave: (update: SiteGpsUpdate) => Promise<{ ok: true } | { ok: false; error: string } | void>;
  onOpenCommunitySubmit?: (draft: SubmissionDraftPrefill) => void;
}

export const EditSiteGpsModal: React.FC<EditSiteGpsModalProps> = ({
  site,
  userCoords,
  isAdmin = false,
  onClose,
  onSave,
  onOpenCommunitySubmit,
}) => {
  const [siteName, setSiteName] = useState('');
  const [region, setRegion] = useState('');
  const [txSelect, setTxSelect] = useState('CSQ');
  const [txCustom, setTxCustom] = useState('');
  const [rxSelect, setRxSelect] = useState('CSQ');
  const [rxCustom, setRxCustom] = useState('');
  const [matchRxToTx, setMatchRxToTx] = useState(true);
  const [access, setAccess] = useState<AccessType>('Open');
  const [quickPaste, setQuickPaste] = useState('');
  const [latStr, setLatStr] = useState('');
  const [lonStr, setLonStr] = useState('');
  const [elevStr, setElevStr] = useState('');
  const [rangeEnabled, setRangeEnabled] = useState(false);
  const [rangeStr, setRangeStr] = useState('');
  const [callsign, setCallsign] = useState('');
  const [notes, setNotes] = useState('');
  const [isRxOnly, setIsRxOnly] = useState(false);
  const [publishLive, setPublishLive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [fetchingElevation, setFetchingElevation] = useState(false);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  const canPublishLive = Boolean(site && isAdmin && getRepeaterCheckKey(site));

  useEffect(() => {
    if (!site) return;
    setSiteName(site.siteName ?? '');
    setRegion(site.region ?? '');
    const txInit = toneToSelectValue(site.txTone, site.txToneType);
    const rxInit = toneToSelectValue(site.rxTone, site.rxToneType);
    setTxSelect(txInit.select);
    setTxCustom(txInit.custom);
    setRxSelect(rxInit.select);
    setRxCustom(rxInit.custom);
    setMatchRxToTx(txInit.select === rxInit.select && txInit.custom === rxInit.custom);
    setAccess(site.access === 'Closed' ? 'Closed' : 'Open');
    setQuickPaste(
      site.latitude !== null && site.longitude !== null
        ? `${site.latitude.toFixed(5)}, ${site.longitude.toFixed(5)}`
        : ''
    );
    setLatStr(site.latitude !== null ? site.latitude.toFixed(5) : '');
    setLonStr(site.longitude !== null ? site.longitude.toFixed(5) : '');
    setElevStr(site.elevationFt !== null ? String(site.elevationFt) : '');
    const hasRange =
      typeof site.estimatedRangeMiles === 'number' && site.estimatedRangeMiles > 0;
    setRangeEnabled(hasRange);
    setRangeStr(hasRange ? String(site.estimatedRangeMiles) : '');
    setCallsign(site.callsign ?? '');
    setNotes(site.notes ?? '');
    setIsRxOnly(Boolean(site.isRxOnly));
    setPublishLive(Boolean(isAdmin && getRepeaterCheckKey(site)));
    setSaving(false);
    setError(null);
    setGpsStatus(null);
    setLocating(false);
    setFetchingElevation(false);
    setIsMapPickerOpen(false);
  }, [site, isAdmin]);

  if (!site) return null;

  const isAdding = !site.hasCoordinates;

  const handleQuickPasteChange = (value: string) => {
    setQuickPaste(value);
    setError(null);
    const parsed = parseCoordinatePair(value);
    if (parsed) {
      setLatStr(parsed.lat.toFixed(5));
      setLonStr(parsed.lon.toFixed(5));
    }
  };

  const handleUseCurrentLocation = () => {
    if (!('geolocation' in navigator)) {
      setError('GPS geolocation is not available in this browser.');
      return;
    }

    setLocating(true);
    setError(null);
    setGpsStatus(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setLatStr(lat.toFixed(5));
        setLonStr(lon.toFixed(5));
        setQuickPaste(`${lat.toFixed(5)}, ${lon.toFixed(5)}`);

        if (typeof pos.coords.altitude === 'number' && !Number.isNaN(pos.coords.altitude)) {
          const feet = Math.round(pos.coords.altitude * 3.28084);
          if (feet > 0) {
            setElevStr(String(feet));
          }
          setGpsStatus(
            `Filled live GPS & altitude (${feet.toLocaleString()} ft, ±${Math.round(pos.coords.accuracy)} m).`
          );
          setLocating(false);
        } else {
          setGpsStatus(`Filled live GPS (±${Math.round(pos.coords.accuracy)} m) — looking up elevation...`);
          setLocating(false);
          setFetchingElevation(true);
          try {
            const elevRes = await fetchElevationFt(lat, lon);
            if (elevRes) {
              setElevStr(String(elevRes.elevationFt));
              setGpsStatus(
                `Filled live GPS & terrain elevation (${elevRes.elevationFt.toLocaleString()} ft via ${elevRes.source}).`
              );
            } else {
              setGpsStatus(`Filled live GPS coordinates (±${Math.round(pos.coords.accuracy)} m).`);
            }
          } finally {
            setFetchingElevation(false);
          }
        }
      },
      (err) => {
        setLocating(false);
        setError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Enter decimal coordinates manually.'
            : 'Unable to acquire live GPS signal. Paste coordinates manually.'
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 10000,
      }
    );
  };

  const handleLookupElevationForCoords = async () => {
    const lat = parseLatitudeInput(latStr);
    const lon = parseLongitudeInput(lonStr);
    if (lat === null || lon === null) {
      setError('Enter valid Latitude & Longitude first to auto-lookup elevation.');
      return;
    }
    setFetchingElevation(true);
    setError(null);
    try {
      const elevRes = await fetchElevationFt(lat, lon);
      if (elevRes) {
        setElevStr(String(elevRes.elevationFt));
        setGpsStatus(
          `Elevation filled: ${elevRes.elevationFt.toLocaleString()} ft (${elevRes.source}).`
        );
      } else {
        setError('Elevation lookup unavailable offline. Enter elevation manually or leave blank.');
      }
    } finally {
      setFetchingElevation(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const cleanedSiteName = siteName.trim();
    if (!cleanedSiteName) {
      setError('Repeater site name cannot be empty.');
      return;
    }

    const txResolved = resolveToneChoice(txSelect, txCustom);
    if (!txResolved) {
      setError('Enter a valid TX DTCS code or select a CTCSS tone.');
      return;
    }

    const rxResolved = matchRxToTx
      ? txResolved
      : resolveToneChoice(rxSelect, rxCustom);
    if (!rxResolved) {
      setError('Enter a valid RX DTCS code or select a CTCSS tone.');
      return;
    }

    const latClean = latStr.trim();
    const lonClean = lonStr.trim();

    let latitude: number | null = null;
    let longitude: number | null = null;

    if (latClean || lonClean) {
      const latNum = parseLatitudeInput(latClean);
      const lonNum = parseLongitudeInput(lonClean);
      if (latNum === null || lonNum === null) {
        setError('Enter valid coordinates (e.g. Latitude 35.5750, Longitude -114.2900 or 114.2900°W).');
        return;
      }
      latitude = Number(latNum.toFixed(5));
      longitude = Number(lonNum.toFixed(5));
    } else if (quickPaste.trim()) {
      const parsed = parseCoordinatePair(quickPaste);
      if (!parsed) {
        setError('Could not read coordinate pair. Example format: 37.1358, -113.8442');
        return;
      }
      latitude = Number(parsed.lat.toFixed(5));
      longitude = Number(parsed.lon.toFixed(5));
    }

    let elevationFt: number | null = null;
    const elevClean = elevStr.trim().replace(/,/g, '');
    if (elevClean) {
      const elevNum = Number.parseInt(elevClean, 10);
      if (Number.isNaN(elevNum) || elevNum < -500 || elevNum > 25000) {
        setError('Enter a valid elevation in feet (optional).');
        return;
      }
      elevationFt = elevNum;
    }

    let estimatedRangeMiles: number | null = null;
    if (rangeEnabled) {
      const rangeClean = rangeStr.trim().replace(/[~a-z\s,]/gi, '');
      if (rangeClean) {
        const rangeNum = Number.parseFloat(rangeClean);
        if (Number.isNaN(rangeNum) || rangeNum <= 0 || rangeNum > 250) {
          setError('Enter an estimated range between 0.5 and 250 miles (e.g. 10 or 34.8).');
          return;
        }
        estimatedRangeMiles = Math.round(rangeNum * 10) / 10;
      }
    }

    setSaving(true);
    try {
      const result = await onSave({
        id: site.id,
        siteName: cleanedSiteName,
        region: region.trim() || site.region,
        txTone: txResolved.tone,
        txToneType: txResolved.toneType,
        rxTone: rxResolved.tone,
        rxToneType: rxResolved.toneType,
        access,
        latitude,
        longitude,
        elevationFt,
        estimatedRangeMiles,
        callsign: callsign.trim().toUpperCase(),
        notes: notes.trim(),
        isRxOnly,
        publishForAllRiders: canPublishLive && publishLive,
      });

      if (result && 'ok' in result && !result.ok) {
        setError(result.error);
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-gps-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-700 dark:bg-[#14181F]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            {canPublishLive ? (
              <ShieldCheck
                className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400"
                aria-hidden="true"
              />
            ) : (
              <MapPin
                className={`h-5 w-5 shrink-0 ${
                  isAdding ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
                }`}
                aria-hidden="true"
              />
            )}
            <div className="min-w-0">
              <h2
                id="edit-gps-modal-title"
                className="text-base font-bold text-slate-950 dark:text-slate-50 truncate"
              >
                {canPublishLive
                  ? 'Admin Curate & Edit Repeater'
                  : isAdding
                    ? 'Add GPS Coordinates'
                    : 'Edit Site GPS & Info'}
              </h2>
              <p className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                {site.siteName} · {site.outputFreq.toFixed(4)} MHz ·{' '}
                {formatToneDisplay(site.txTone, site.txToneType, site.dtcsPolarity)}
                {typeof site.memoryChannel === 'number' ? ` · CH ${site.memoryChannel}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close GPS editor"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Admin Live Sync Banner & Toggle */}
          {canPublishLive && (
            <div className="rounded-xl border border-indigo-300 bg-indigo-50/85 p-3 dark:border-indigo-500/45 dark:bg-indigo-950/35">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={publishLive}
                  onChange={(e) => setPublishLive(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-indigo-400 accent-indigo-600 dark:accent-indigo-400 cursor-pointer"
                />
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-indigo-950 dark:text-indigo-100">
                    Publish update live to all riders (Supabase)
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-indigo-900/80 dark:text-indigo-200/80">
                    Synced automatically to buddies&apos; phones next time they&apos;re online and cached offline.
                  </span>
                </span>
              </label>
            </div>
          )}

          {/* Site Name & Region + Access */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-site-name"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Repeater / Site Name
              </label>
              <input
                id="edit-site-name"
                type="text"
                maxLength={120}
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="edit-site-region"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                City / Region
              </label>
              <input
                id="edit-site-region"
                type="text"
                maxLength={100}
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                placeholder="e.g. Las Vegas, NV"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
              />
            </div>
          </div>

          {/* Tones (TX & RX CTCSS / DTCS) & Access */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 space-y-2.5 dark:border-slate-800 dark:bg-[#0E1116]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                TX &amp; RX Tones
              </span>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={matchRxToTx}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setMatchRxToTx(checked);
                    if (checked) {
                      setRxSelect(txSelect);
                      setRxCustom(txCustom);
                    }
                  }}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-amber-600 dark:accent-amber-500 cursor-pointer"
                />
                <span>Match RX to TX</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="edit-tx-tone"
                  className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                >
                  TX Tone (Uplink)
                </label>
                <select
                  id="edit-tx-tone"
                  value={txSelect}
                  onChange={(e) => {
                    const next = e.target.value;
                    setTxSelect(next);
                    if (matchRxToTx) {
                      setRxSelect(next);
                    }
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 font-mono text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                >
                  <option value="CSQ">None / CSQ (Carrier Open)</option>
                  {STANDARD_CTCSS_TONES.map((t) => (
                    <option key={t} value={t}>
                      {t} Hz (CTCSS)
                    </option>
                  ))}
                  <option value="DCS">Custom DTCS / Tone...</option>
                </select>
                {txSelect === 'DCS' && (
                  <input
                    type="text"
                    value={txCustom}
                    onChange={(e) => {
                      setTxCustom(e.target.value);
                      if (matchRxToTx) setRxCustom(e.target.value);
                    }}
                    placeholder="e.g. 071 or 023N"
                    className="mt-1.5 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                  />
                )}
              </div>

              <div>
                <label
                  htmlFor="edit-rx-tone"
                  className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400"
                >
                  RX Tone (Downlink)
                </label>
                <select
                  id="edit-rx-tone"
                  disabled={matchRxToTx}
                  value={matchRxToTx ? txSelect : rxSelect}
                  onChange={(e) => setRxSelect(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-2.5 font-mono text-xs font-bold text-slate-900 disabled:opacity-60 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                >
                  <option value="CSQ">None / CSQ (Carrier Open)</option>
                  {STANDARD_CTCSS_TONES.map((t) => (
                    <option key={t} value={t}>
                      {t} Hz (CTCSS)
                    </option>
                  ))}
                  <option value="DCS">Custom DTCS / Tone...</option>
                </select>
                {!matchRxToTx && rxSelect === 'DCS' && (
                  <input
                    type="text"
                    value={rxCustom}
                    onChange={(e) => setRxCustom(e.target.value)}
                    placeholder="e.g. 071 or 023N"
                    className="mt-1.5 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                  />
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Repeater Access
              </span>
              <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-[#14181F]">
                <button
                  type="button"
                  onClick={() => setAccess('Open')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    access === 'Open'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => setAccess('Closed')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    access === 'Closed'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Closed / Permission
                </button>
              </div>
            </div>
          </div>

          {/* Channel Mode: TX / RX (Two-Way) vs. RX Only (Listen Only) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-[#0E1116]">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                Channel Mode
              </span>
              <span
                className={`text-[11px] font-semibold ${
                  isRxOnly
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {isRxOnly ? 'Transmit disabled — monitor only' : 'Two-way transmit enabled'}
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label="Channel Mode: TX / RX Two-Way vs. RX Only Listen Only"
              className="grid grid-cols-2 gap-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={!isRxOnly}
                onClick={() => setIsRxOnly(false)}
                className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-500 ${
                  !isRxOnly
                    ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:bg-[#222936]'
                }`}
              >
                <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>TX / RX (Two-Way)</span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={isRxOnly}
                onClick={() => setIsRxOnly(true)}
                className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                  isRxOnly
                    ? 'border-amber-500 bg-amber-500 text-slate-950 dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:bg-[#222936]'
                }`}
              >
                <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>RX Only (Listen Only)</span>
              </button>
            </div>
          </div>

          {/* Quick Location Pickers: Live Phone GPS OR Drop a Pin on Map */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={locating}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-amber-500/70 bg-amber-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-amber-950 transition-colors hover:bg-amber-100 dark:border-amber-500/50 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
            >
              <Crosshair
                className={`h-4 w-4 shrink-0 ${locating ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{locating ? 'Acquiring GPS...' : 'Use My Location'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setIsMapPickerOpen(true);
              }}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-sky-500/70 bg-sky-50 px-3.5 py-2 text-xs sm:text-sm font-bold text-sky-950 transition-colors hover:bg-sky-100 dark:border-sky-500/50 dark:bg-sky-500/15 dark:text-sky-200 dark:hover:bg-sky-500/25 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500"
            >
              <MapIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Pick on Map</span>
            </button>
          </div>

          {gpsStatus && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {gpsStatus}
            </p>
          )}

          {/* Quick Paste Single Box */}
          <div>
            <label
              htmlFor="gps-quick-paste"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Paste Lat, Lon Pair (Google Maps / myGMRS)
            </label>
            <input
              id="gps-quick-paste"
              type="text"
              value={quickPaste}
              onChange={(e) => handleQuickPasteChange(e.target.value)}
              placeholder="e.g. 37.1358, -113.8442"
              className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
            />
          </div>

          {/* Separate Lat / Lon Inputs */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="gps-lat-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Latitude
              </label>
              <input
                id="gps-lat-input"
                type="text"
                value={latStr}
                onChange={(e) => {
                  setLatStr(e.target.value);
                  setError(null);
                }}
                placeholder="37.1358"
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="gps-lon-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Longitude <span className="font-normal text-slate-400">(- for West)</span>
              </label>
              <input
                id="gps-lon-input"
                type="text"
                value={lonStr}
                onChange={(e) => {
                  setLonStr(e.target.value);
                  setError(null);
                }}
                placeholder="-113.8442"
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
              />
            </div>
          </div>

          {(() => {
            const parsedLon = parseLongitudeInput(lonStr);
            if (
              parsedLon !== null &&
              parsedLon > 50 &&
              (!userCoords || userCoords.longitude < 0)
            ) {
              const fixedLon = -Math.abs(parsedLon);
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200">
                  <span>
                    <strong>{parsedLon.toFixed(4)}°E</strong> is in the Eastern Hemisphere (Asia).
                    US longitudes are negative (<strong>°W</strong>).
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextLon = fixedLon.toFixed(5);
                      setLonStr(nextLon);
                      const parsedLat = parseLatitudeInput(latStr);
                      if (parsedLat !== null) {
                        setQuickPaste(`${parsedLat.toFixed(5)}, ${nextLon}`);
                      }
                    }}
                    className="rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer whitespace-nowrap"
                  >
                    Fix to {fixedLon.toFixed(4)} (°W)
                  </button>
                </div>
              );
            }
            return null;
          })()}

          {/* Optional Elevation & Callsign */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-1">
                <label
                  htmlFor="gps-elev-input"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Elevation (ft)
                </label>
                {latStr.trim() && lonStr.trim() && (
                  <button
                    type="button"
                    onClick={handleLookupElevationForCoords}
                    disabled={fetchingElevation}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-bold text-sky-700 hover:bg-sky-50 disabled:opacity-50 dark:text-sky-400 dark:hover:bg-sky-950/50 cursor-pointer"
                    title="Auto-lookup ground elevation for the entered coordinates"
                  >
                    {fetchingElevation ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : null}
                    <span>{fetchingElevation ? 'Looking up...' : 'Auto-fill'}</span>
                  </button>
                )}
              </div>
              <input
                id="gps-elev-input"
                type="text"
                inputMode="numeric"
                value={elevStr}
                onChange={(e) => setElevStr(e.target.value)}
                placeholder="e.g. 5300"
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="gps-callsign-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Callsign <span className="font-normal text-slate-400">optional</span>
              </label>
              <input
                id="gps-callsign-input"
                type="text"
                value={callsign}
                onChange={(e) => setCallsign(e.target.value)}
                placeholder="e.g. WRUG625"
                className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 font-mono text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
              />
            </div>
          </div>

          {/* Optional Estimated Range (~ mi) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 dark:border-slate-800 dark:bg-[#0E1116]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rangeEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setRangeEnabled(checked);
                    setError(null);
                    if (!checked) {
                      setRangeStr('');
                    }
                  }}
                  className="h-4 w-4 rounded border-slate-300 accent-amber-600 dark:border-slate-600 dark:accent-amber-500 cursor-pointer"
                />
                <span>Set Estimated Range (~ mi)</span>
              </label>

              {rangeEnabled && (
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
                    ~
                  </span>
                  <input
                    id="gps-range-input"
                    type="text"
                    inputMode="decimal"
                    value={rangeStr}
                    onChange={(e) => {
                      setRangeStr(e.target.value);
                      setError(null);
                    }}
                    placeholder="e.g. 34.8"
                    className="min-h-[38px] w-24 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs font-bold tabular-nums text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
                  />
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    mi
                  </span>
                </div>
              )}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Draws a coverage circle on Map View and flags if you are outside this repeater&apos;s
              reach (e.g., 10 mi vs. 34.8 mi).
            </p>
          </div>

          {/* Optional Notes */}
          <div>
            <label
              htmlFor="gps-notes-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Trail Coverage Notes <span className="font-normal text-slate-400">optional</span>
            </label>
            <textarea
              id="gps-notes-input"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Covers Sand Hollow & Virgin River Gorge north exit"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-slate-700 dark:bg-[#0E1116] dark:text-slate-100"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-4 dark:border-slate-800">
          {onOpenCommunitySubmit && !canPublishLive ? (
            <button
              type="button"
              onClick={() => {
                const parsedLat = parseLatitudeInput(latStr);
                const parsedLon = parseLongitudeInput(lonStr);
                const parsedElev = Number.parseInt(elevStr.trim().replace(/,/g, ''), 10);
                const parsedRange = rangeEnabled
                  ? Number.parseFloat(rangeStr.trim().replace(/[~a-z\s,]/gi, ''))
                  : Number.NaN;
                const txRes = resolveToneChoice(txSelect, txCustom);
                const rxRes = matchRxToTx ? txRes : resolveToneChoice(rxSelect, rxCustom);
                onClose();
                onOpenCommunitySubmit({
                  kind: 'gps-fix',
                  callsign: callsign.trim().toUpperCase() || site.callsign,
                  repeaterName: siteName.trim() || site.siteName,
                  stateRegion: region.trim() || site.region,
                  outputFreq: site.outputFreq,
                  offset: isRxOnly ? 0 : site.offset,
                  txTone: txRes?.tone ?? site.txTone,
                  txToneType: txRes?.toneType ?? site.txToneType,
                  rxTone: rxRes?.tone ?? site.rxTone,
                  rxToneType: rxRes?.toneType ?? site.rxToneType,
                  latitude: parsedLat !== null ? parsedLat : site.latitude,
                  longitude: parsedLon !== null ? parsedLon : site.longitude,
                  elevationFt: !Number.isNaN(parsedElev) ? parsedElev : site.elevationFt,
                  estimatedRangeMiles:
                    !Number.isNaN(parsedRange) && parsedRange > 0
                      ? Math.round(parsedRange * 10) / 10
                      : site.estimatedRangeMiles ?? null,
                  accessStatus: isRxOnly ? 'rx-only' : 'open',
                  notes: notes.trim() || site.notes,
                });
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-sky-950/35 dark:text-sky-200 dark:hover:bg-sky-950/55 whitespace-nowrap cursor-pointer"
            >
              <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Submit Repeater / GPS Fix</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={saving}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 text-sm font-bold disabled:opacity-60 cursor-pointer ${
                canPublishLive && publishLive
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400'
                  : 'bg-slate-900 text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400'
              }`}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : canPublishLive && publishLive ? (
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {saving
                  ? 'Publishing...'
                  : canPublishLive && publishLive
                    ? 'Publish to All Riders'
                    : 'Save on This Phone'}
              </span>
            </button>
          </div>
        </div>
      </form>

      <MapPinPickerModal
        isOpen={isMapPickerOpen}
        siteLabel={siteName || site.siteName}
        initialCoords={(() => {
          const lat = parseLatitudeInput(latStr);
          const lon = parseLongitudeInput(lonStr);
          if (lat !== null && lon !== null) {
            return { latitude: lat, longitude: lon };
          }
          return null;
        })()}
        userCoords={userCoords}
        estimatedRangeMiles={(() => {
          if (!rangeEnabled) return null;
          const r = Number.parseFloat(rangeStr.trim().replace(/[~a-z\s,]/gi, ''));
          return !Number.isNaN(r) && r > 0 ? r : null;
        })()}
        onConfirm={({ latitude, longitude, elevationFt }) => {
          setLatStr(latitude.toFixed(5));
          setLonStr(longitude.toFixed(5));
          setQuickPaste(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
          if (elevationFt !== null) {
            setElevStr(String(elevationFt));
          }
          setError(null);
          setGpsStatus(
            elevationFt !== null
              ? `Pinned on map (${latitude.toFixed(5)}, ${longitude.toFixed(5)} · ${elevationFt.toLocaleString()} ft). Save to apply.`
              : `Pinned on map (${latitude.toFixed(5)}, ${longitude.toFixed(5)}). Save to apply.`
          );
        }}
        onClose={() => setIsMapPickerOpen(false)}
      />
    </div>
  );
};
