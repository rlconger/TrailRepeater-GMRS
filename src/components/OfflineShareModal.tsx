import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileJson,
  Mic,
  QrCode,
  Share2,
  Volume2,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type {
  ChannelLabelMode,
  ChannelSetupGroup,
  RigActivityMode,
} from '../types/repeater';
import {
  buildGroupShareText,
  buildQrPlainText,
  buildRadioReadoutText,
  buildRepeaterShareJson,
  findGmrsChannel,
  findNoaaWeatherChannel,
} from '../utils/radioTranslator';

interface OfflineShareModalProps {
  group: ChannelSetupGroup | null;
  channelLabelMode: ChannelLabelMode;
  rigActivityMode: RigActivityMode;
  onClose: () => void;
}

async function copyTextFallback(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      return true;
    } catch {
      return false;
    } finally {
      document.body.removeChild(textarea);
    }
  }
}

export const OfflineShareModal: React.FC<OfflineShareModalProps> = ({
  group,
  channelLabelMode,
  rigActivityMode,
  onClose,
}) => {
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  const readout = useMemo(
    () => (group ? buildRadioReadoutText(group, rigActivityMode) : null),
    [group, rigActivityMode]
  );
  const qrPlainText = useMemo(
    () => (group ? buildQrPlainText(group, rigActivityMode) : ''),
    [group, rigActivityMode]
  );
  const summaryText = useMemo(
    () => (group ? buildGroupShareText(group, channelLabelMode, rigActivityMode) : ''),
    [group, channelLabelMode, rigActivityMode]
  );

  if (!group || !readout) return null;

  const noaaWx = findNoaaWeatherChannel(group.outputFreq);
  const chSpec = findGmrsChannel(group.outputFreq);
  const primarySiteLabel = group.sites
    .slice(0, 3)
    .map((s) => (s.callsign ? `${s.siteName} (${s.callsign})` : s.siteName))
    .join(' · ');

  const shareTitle = noaaWx
    ? `NOAA Weather ${noaaWx.label} (${noaaWx.freq.toFixed(3)} MHz) [RX ONLY]`
    : group.allMobileChannels
      ? chSpec
        ? `GMRS CH ${chSpec.standardChannel} Mobile (${group.outputFreq.toFixed(3)} MHz)`
        : `GMRS Mobile ${group.outputFreq.toFixed(3)} MHz`
      : chSpec
        ? `GMRS RPTR ${chSpec.standardChannel} / CH ${chSpec.bankChannel} (${group.outputFreq.toFixed(3)} MHz)${group.allRxOnly ? ' [RX ONLY]' : ''}`
        : `${group.outputFreq.toFixed(3)} MHz${group.allRxOnly ? ' [RX ONLY]' : ''}`;

  const flashStatus = (msg: string) => {
    setStatusFeedback(msg);
    window.setTimeout(() => setStatusFeedback(null), 3200);
  };

  const handleNativeDeviceShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: qrPlainText,
        });
        flashStatus('Sent via device share sheet.');
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    const ok = await copyTextFallback(qrPlainText);
    if (ok) {
      flashStatus('Copied to clipboard — AirDrop / Quick Share is available on mobile devices.');
    }
  };

  const handleShareJsonFile = async () => {
    const jsonContent = buildRepeaterShareJson(group, rigActivityMode);
    const slug = noaaWx
      ? `noaa-wx-${noaaWx.wxNumber}`
      : group.allMobileChannels
        ? chSpec
          ? `mobile-ch-${chSpec.standardChannel}`
          : 'gmrs-mobile'
        : chSpec
          ? `rptr-${chSpec.standardChannel}-ch-${chSpec.bankChannel}`
          : 'gmrs-channel';
    const fileName = `trailrepeater-${slug}.json`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([jsonContent], fileName, {
          type: 'application/json',
        });
        const canShareFiles =
          typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

        if (canShareFiles) {
          await navigator.share({
            title: shareTitle,
            text: summaryText,
            files: [file],
          });
          flashStatus(`Beamed ${fileName} via AirDrop / Quick Share.`);
          return;
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    // Offline local file download fallback
    const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    flashStatus(`Saved ${fileName} locally for peer-to-peer transfer.`);
  };

  const handleCopyPlainText = async () => {
    const ok = await copyTextFallback(summaryText);
    if (ok) {
      setCopiedText(true);
      flashStatus('Copied summary to clipboard.');
      window.setTimeout(() => setCopiedText(false), 2200);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-share-title"
    >
      <div className="flex max-h-[94vh] w-full max-w-lg flex-col rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-700 dark:bg-[#14181F]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode
              className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2
                id="offline-share-title"
                className="text-base font-bold text-slate-950 dark:text-slate-50 truncate"
              >
                Offline Group Share
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Works 100% offline · Zero cell service needed
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Offline Group Share modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {group.allRxOnly && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-400 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-950 dark:border-amber-500/50 dark:bg-amber-500/15 dark:text-amber-300">
              <Volume2 className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>[RX ONLY — LISTEN ONLY] Transmit disabled — monitor only.</span>
            </div>
          )}

          {/* 1. Over-the-Radio Readout Box */}
          <section
            aria-label="Over-the-Radio Readout"
            className="rounded-2xl border border-slate-800 bg-slate-950 p-4 sm:p-5 text-white dark:border-amber-500/45 dark:bg-[#0B0D10]"
          >
            <div className="flex items-center justify-between gap-2 text-xs font-bold tracking-wide text-amber-400">
              <span className="inline-flex items-center gap-1.5">
                <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Read Over Radio</span>
              </span>
              {readout.privacyHint && (
                <span className="font-mono text-amber-300">
                  {readout.privacyHint}
                </span>
              )}
            </div>

            <p className="mt-2.5 font-display text-2xl sm:text-3xl font-bold leading-snug tracking-tight text-white">
              &ldquo;{readout.spokenLine}&rdquo;
            </p>

            <p className="mt-2 text-xs font-medium text-slate-300">
              {primarySiteLabel}
              {group.sites.length > 3 ? ` +${group.sites.length - 3} more` : ''}
            </p>
          </section>

          {/* 2. Instant On-Screen QR Code (High-Contrast Black on White for Sunlight Scanning) */}
          <section
            aria-label="Offline QR Code"
            className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center dark:border-slate-800 dark:bg-[#0E1116]"
          >
            <div className="rounded-2xl border-2 border-slate-950 bg-white p-4 shadow-sm dark:border-slate-200">
              <QRCodeSVG
                value={qrPlainText}
                size={220}
                level="M"
                bgColor="#FFFFFF"
                fgColor="#000000"
                includeMargin={false}
                title={`QR code for ${shareTitle}`}
              />
            </div>

            <p className="mt-3 text-xs font-semibold text-slate-800 dark:text-slate-200">
              Point any rider&apos;s phone camera at this QR code
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Encodes plain text directly — opens offline with no app or internet required
            </p>

            <pre className="mt-3 w-full overflow-x-auto rounded-xl border border-slate-200 bg-white p-3 text-left font-mono text-[11px] leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-[#14181F] dark:text-slate-300">
              {qrPlainText}
            </pre>
          </section>

          {/* 3. Peer-to-Peer Device Share (AirDrop / Android Quick Share) & Copy */}
          <section aria-label="Peer-to-Peer Device Share" className="space-y-2.5">
            <button
              type="button"
              onClick={handleNativeDeviceShare}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
            >
              <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Share via AirDrop / Quick Share</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleShareJsonFile}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936] cursor-pointer"
              >
                <FileJson className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>Beam .JSON File</span>
              </button>

              <button
                type="button"
                onClick={handleCopyPlainText}
                className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  copiedText
                    ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950'
                    : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936]'
                }`}
              >
                {copiedText ? (
                  <>
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Copied Text</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    <span>Copy Summary</span>
                  </>
                )}
              </button>
            </div>

            {statusFeedback && (
              <p
                role="status"
                className="text-center text-xs font-semibold text-emerald-700 dark:text-emerald-400"
              >
                {statusFeedback}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
