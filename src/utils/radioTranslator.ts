import type {
  ChannelLabelMode,
  ChannelSetupGroup,
  Repeater,
  RepeaterWithDistance,
  RigActivityMode,
  ToneType,
} from '../types/repeater';

export interface RigActivityOption {
  id: RigActivityMode;
  label: string;
  directLabel: string;
  shortPreview: string;
}

export const RIG_ACTIVITY_OPTIONS: RigActivityOption[] = [
  {
    id: 'mobile',
    label: 'Mobile',
    directLabel: 'Direct Mobile-to-Mobile',
    shortPreview: 'Mobile-to-Mobile',
  },
  {
    id: 'jeep',
    label: 'Jeep / 4x4',
    directLabel: 'Direct Jeep-to-Jeep',
    shortPreview: 'Jeep-to-Jeep',
  },
  {
    id: 'moto',
    label: 'Motorcycle / ADV',
    directLabel: 'Direct Bike-to-Bike',
    shortPreview: 'Bike-to-Bike',
  },
  {
    id: 'utv',
    label: 'SxS / UTV',
    directLabel: 'Direct UTV-to-UTV',
    shortPreview: 'UTV-to-UTV',
  },
  {
    id: 'overland',
    label: 'Truck / Overland',
    directLabel: 'Direct Rig-to-Rig',
    shortPreview: 'Rig-to-Rig',
  },
  {
    id: 'hiking',
    label: 'Hiking / Handheld',
    directLabel: 'Direct Handheld-to-Handheld',
    shortPreview: 'Handheld-to-Handheld',
  },
];

export function getRigActivityDirectLabel(mode: RigActivityMode): string {
  return (
    RIG_ACTIVITY_OPTIONS.find((opt) => opt.id === mode)?.directLabel ??
    'Direct Mobile-to-Mobile'
  );
}

export interface GmrsChannelSpec {
  standardChannel: number; // 15..22
  bankChannel: number; // 23..30
  outputFreq: number; // 462.5500..462.7250
  inputFreq: number; // 467.5500..467.7250
  filterKey: string; // "15/23" .. "22/30"
}

export const GMRS_REPEATER_CHANNELS: GmrsChannelSpec[] = [
  { standardChannel: 15, bankChannel: 23, outputFreq: 462.55, inputFreq: 467.55, filterKey: '15/23' },
  { standardChannel: 16, bankChannel: 24, outputFreq: 462.575, inputFreq: 467.575, filterKey: '16/24' },
  { standardChannel: 17, bankChannel: 25, outputFreq: 462.6, inputFreq: 467.6, filterKey: '17/25' },
  { standardChannel: 18, bankChannel: 26, outputFreq: 462.625, inputFreq: 467.625, filterKey: '18/26' },
  { standardChannel: 19, bankChannel: 27, outputFreq: 462.65, inputFreq: 467.65, filterKey: '19/27' },
  { standardChannel: 20, bankChannel: 28, outputFreq: 462.675, inputFreq: 467.675, filterKey: '20/28' },
  { standardChannel: 21, bankChannel: 29, outputFreq: 462.7, inputFreq: 467.7, filterKey: '21/29' },
  { standardChannel: 22, bankChannel: 30, outputFreq: 462.725, inputFreq: 467.725, filterKey: '22/30' },
];

export interface ChannelLabelOption {
  id: ChannelLabelMode;
  label: string;
  subtitle: string;
}

export const CHANNEL_LABEL_OPTIONS: ChannelLabelOption[] = [
  {
    id: 'both',
    label: 'Show Both (15/23 – 22/30)',
    subtitle: 'Universal · All Radios',
  },
  {
    id: 'rptr-15-22',
    label: 'RPTR 15–22',
    subtitle: 'Standard / BTECH / Rugged',
  },
  {
    id: 'ch-23-30',
    label: 'CH 23–30',
    subtitle: 'Baofeng / Extended Bank',
  },
];

/**
 * Standard 38-code EIA/TIA FRS/GMRS Privacy Code table (used by Rugged Radios, Midland, etc.)
 */
const CTCSS_PRIVACY_CODES: Record<string, number> = {
  '67.0': 1,
  '71.9': 2,
  '74.4': 3,
  '77.0': 4,
  '79.7': 5,
  '82.5': 6,
  '85.4': 7,
  '88.5': 8,
  '91.5': 9,
  '94.8': 10,
  '97.4': 11,
  '100.0': 12,
  '103.5': 13,
  '107.2': 14,
  '110.9': 15,
  '114.8': 16,
  '118.8': 17,
  '123.0': 18,
  '127.3': 19,
  '131.8': 20,
  '136.5': 21,
  '141.3': 22,
  '146.2': 23,
  '151.4': 24,
  '156.7': 25,
  '162.2': 26,
  '167.9': 27,
  '173.8': 28,
  '179.9': 29,
  '186.2': 30,
  '192.8': 31,
  '203.5': 32,
  '210.7': 33,
  '218.1': 34,
  '225.7': 35,
  '233.6': 36,
  '241.8': 37,
  '250.3': 38,
};

export interface GmrsSimplexSpec {
  channel: number; // 1..7
  freq: number;
}

export const GMRS_SIMPLEX_INTERSTITIAL_CHANNELS: GmrsSimplexSpec[] = [
  { channel: 1, freq: 462.5625 },
  { channel: 2, freq: 462.5875 },
  { channel: 3, freq: 462.6125 },
  { channel: 4, freq: 462.6375 },
  { channel: 5, freq: 462.6625 },
  { channel: 6, freq: 462.6875 },
  { channel: 7, freq: 462.7125 },
];

export interface NoaaWeatherChannel {
  id: string;
  wxNumber: number; // 1..7
  label: string; // "WX 1" .. "WX 7"
  freq: number; // 162.400 .. 162.550 MHz
  corridorNote: string | null;
  isPrimaryCorridor: boolean;
}

export const NOAA_WEATHER_CHANNELS: NoaaWeatherChannel[] = [
  {
    id: 'noaa-wx-1',
    wxNumber: 1,
    label: 'WX 1',
    freq: 162.55,
    corridorNote: null,
    isPrimaryCorridor: false,
  },
  {
    id: 'noaa-wx-2',
    wxNumber: 2,
    label: 'WX 2',
    freq: 162.4,
    corridorNote: null,
    isPrimaryCorridor: false,
  },
  {
    id: 'noaa-wx-3',
    wxNumber: 3,
    label: 'WX 3',
    freq: 162.475,
    corridorNote: null,
    isPrimaryCorridor: false,
  },
  {
    id: 'noaa-wx-4',
    wxNumber: 4,
    label: 'WX 4',
    freq: 162.425,
    corridorNote: null,
    isPrimaryCorridor: false,
  },
  {
    id: 'noaa-wx-5',
    wxNumber: 5,
    label: 'WX 5',
    freq: 162.45,
    corridorNote: null,
    isPrimaryCorridor: false,
  },
  {
    id: 'noaa-wx-6',
    wxNumber: 6,
    label: 'WX 6',
    freq: 162.5,
    corridorNote: null,
    isPrimaryCorridor: false,
  },
  {
    id: 'noaa-wx-7',
    wxNumber: 7,
    label: 'WX 7',
    freq: 162.525,
    corridorNote: null,
    isPrimaryCorridor: false,
  },
];

export function findNoaaWeatherChannel(freq: number): NoaaWeatherChannel | null {
  for (const wx of NOAA_WEATHER_CHANNELS) {
    if (Math.abs(wx.freq - freq) < 0.002) {
      return wx;
    }
  }
  return null;
}

export function isNoaaWeatherFreq(freq: number): boolean {
  return freq >= 162.395 && freq <= 162.555;
}

export function buildNoaaWeatherShareGroup(wx: NoaaWeatherChannel): ChannelSetupGroup {
  const site: RepeaterWithDistance = {
    id: wx.id,
    callsign: 'NOAA WX',
    siteName: `NOAA Weather ${wx.label}`,
    region: 'US Nationwide Weather Band',
    outputFreq: wx.freq,
    offset: 0,
    txTone: 'None',
    txToneType: 'CSQ',
    rxTone: 'None',
    rxToneType: 'CSQ',
    latitude: null,
    longitude: null,
    elevationFt: null,
    hasCoordinates: false,
    isMobileChannel: false,
    isRxOnly: true,
    access: 'Open',
    notes: 'Standard US NOAA Weather Radio frequency · Tune in VFO mode — RX Only, No Tone (CSQ).',
    source: 'starter',
    distanceMiles: null,
    bearingDeg: null,
    cardinal: null,
    standardChannelNumber: null,
    bankChannelNumber: null,
    isStandardPair: false,
    los: null,
  };

  return {
    groupKey: `noaa|${wx.freq.toFixed(4)}`,
    outputFreq: wx.freq,
    offset: 0,
    txTone: 'None',
    txToneType: 'CSQ',
    rxTone: 'None',
    rxToneType: 'CSQ',
    standardChannelNumber: null,
    bankChannelNumber: null,
    isStandardPair: false,
    closestDistanceMiles: null,
    sites: [site],
    hasClosedOnly: false,
    allMissingGps: false,
    hasAnyMissingGps: false,
    allMobileChannels: false,
    hasMobileChannels: false,
    allRxOnly: true,
    hasRxOnly: true,
    isNoaaWeather: true,
    importedMemoryChannels: [],
  };
}

export function findGmrsChannel(outputFreq: number): GmrsChannelSpec | null {
  for (const ch of GMRS_REPEATER_CHANNELS) {
    if (Math.abs(ch.outputFreq - outputFreq) < 0.0015) {
      return ch;
    }
  }
  return null;
}

export function findGmrsSimplexInterstitial(freq: number): GmrsSimplexSpec | null {
  for (const ch of GMRS_SIMPLEX_INTERSTITIAL_CHANNELS) {
    if (Math.abs(ch.freq - freq) < 0.0015) {
      return ch;
    }
  }
  return null;
}

/**
 * Returns true strictly for the 8 GMRS repeater output frequencies (462.550–462.725 MHz, 25 kHz steps).
 */
export function isValidGmrsRepeaterFreq(freq: number): boolean {
  return findGmrsChannel(freq) !== null;
}

/**
 * Returns true for any GMRS 462 MHz channel (CH 1–7 simplex interstitials or CH 15–22 main/repeater),
 * strictly within 462.550–462.725 MHz.
 */
export function isValidGmrs462Freq(freq: number): boolean {
  return findGmrsChannel(freq) !== null || findGmrsSimplexInterstitial(freq) !== null;
}

export function extractDtcsDigits(tone: string): string {
  const m = tone.trim().match(/(\d{1,3})/);
  return m ? m[1].padStart(3, '0') : tone.trim().toUpperCase();
}

export function normalizeToneFilterKey(tone: string, type: ToneType): string {
  if (type === 'CSQ' || !tone || tone === 'None') return 'CSQ';
  if (type === 'DCS') {
    return `DTCS ${extractDtcsDigits(tone)}`;
  }
  const num = Number.parseFloat(tone);
  if (!Number.isNaN(num)) return `${num.toFixed(1)} Hz`;
  return tone.trim();
}

export function getPrivacyCode(tone: string, toneType: ToneType): string | null {
  if (toneType === 'CSQ' || !tone || tone === 'None') return null;
  if (toneType === 'DCS') return null;
  const numeric = Number.parseFloat(tone);
  if (Number.isNaN(numeric)) return null;
  const key = numeric.toFixed(1);
  const code = CTCSS_PRIVACY_CODES[key];
  return code ? `Privacy Code ${code}` : null;
}

export function isStandardPairRepeater(
  repeater: Pick<Repeater, 'offset' | 'txTone' | 'txToneType' | 'rxTone' | 'rxToneType' | 'isRxOnly'>
): boolean {
  if (repeater.isRxOnly) return false;
  const hasStandardOffset = Math.abs(repeater.offset - 5.0) < 0.01;
  const bothCtcss = repeater.txToneType === 'CTCSS' && repeater.rxToneType === 'CTCSS';
  const sameTone =
    repeater.txTone !== 'None' &&
    repeater.txTone.trim().toLowerCase() === repeater.rxTone.trim().toLowerCase();
  return hasStandardOffset && bothCtcss && sameTone;
}

export function formatToneDisplay(tone: string, type: ToneType, polarity?: string): string {
  if (type === 'CSQ' || !tone || tone === 'None') return 'CSQ (Open)';
  if (type === 'DCS') {
    const digits = extractDtcsDigits(tone);
    const isInverted =
      tone.toUpperCase().endsWith('I') ||
      tone.toUpperCase().endsWith('R') ||
      (polarity && polarity.toUpperCase() !== 'NN');
    return isInverted ? `DTCS ${digits} (${polarity || 'Inv'})` : `DTCS ${digits}`;
  }
  const num = Number.parseFloat(tone);
  if (!Number.isNaN(num)) return `${num.toFixed(1)} Hz`;
  return tone;
}

export function formatChannelLabel(
  outputFreq: number,
  mode: ChannelLabelMode,
  isMobileChannel = false,
  isRxOnly = false
): { primary: string; secondary: string } {
  const noaaWx = findNoaaWeatherChannel(outputFreq);
  const ch = findGmrsChannel(outputFreq);
  const simplexCh = findGmrsSimplexInterstitial(outputFreq);
  const rxFreq = outputFreq.toFixed(4);

  if (noaaWx) {
    return {
      primary: `NOAA ${noaaWx.label}`,
      secondary: `Weather Radio · RX Only · ${outputFreq.toFixed(3)} MHz (No Tone / CSQ)`,
    };
  }

  if (isRxOnly && !ch && !simplexCh) {
    return {
      primary: `${outputFreq.toFixed(3)} MHz`,
      secondary: 'Monitor / Scanner Channel · RX Only (Listen Only)',
    };
  }

  if (isMobileChannel) {
    if (ch) {
      return {
        primary: `GMRS CH ${ch.standardChannel}`,
        secondary: isRxOnly
          ? `Monitor Only · ${rxFreq} MHz (Transmit Disabled)`
          : `Mobile / Simplex Trail Channel · ${rxFreq} MHz`,
      };
    }
    if (simplexCh) {
      return {
        primary: `GMRS CH ${simplexCh.channel}`,
        secondary: isRxOnly
          ? `Monitor Only · ${rxFreq} MHz (Transmit Disabled)`
          : `Simplex Trail Channel · ${rxFreq} MHz`,
      };
    }
    return { primary: `${rxFreq} MHz`, secondary: 'Custom Mobile / Trail Channel' };
  }

  if (simplexCh) {
    return {
      primary: `GMRS CH ${simplexCh.channel}`,
      secondary: isRxOnly
        ? `RX Only · Monitor Only · ${rxFreq} MHz`
        : `Simplex Channel · ${rxFreq} MHz`,
    };
  }

  if (!ch) {
    return { primary: `${rxFreq} MHz`, secondary: 'Custom GMRS' };
  }

  if (isRxOnly) {
    switch (mode) {
      case 'rptr-15-22':
        return {
          primary: `RPTR ${ch.standardChannel}`,
          secondary: `RX Only · Listen Only · Bank CH ${ch.bankChannel}`,
        };
      case 'ch-23-30':
        return {
          primary: `CH ${ch.bankChannel}`,
          secondary: `RX Only · Listen Only · RPTR ${ch.standardChannel}`,
        };
      case 'both':
      default:
        return {
          primary: `RPTR ${ch.standardChannel} / CH ${ch.bankChannel}`,
          secondary: `RX Only · Listen Only · ${rxFreq} MHz`,
        };
    }
  }

  switch (mode) {
    case 'rptr-15-22':
      return {
        primary: `RPTR ${ch.standardChannel}`,
        secondary: `Standard / BTECH / Rugged · Bank CH ${ch.bankChannel}`,
      };
    case 'ch-23-30':
      return {
        primary: `CH ${ch.bankChannel}`,
        secondary: `Baofeng / Extended Bank · RPTR ${ch.standardChannel}`,
      };
    case 'both':
    default:
      return {
        primary: `RPTR ${ch.standardChannel} / CH ${ch.bankChannel}`,
        secondary: `Out ${rxFreq} · In ${(outputFreq + 5).toFixed(4)} MHz (+5.0)`,
      };
  }
}

export function buildSetupGroupKey(
  r: Pick<
    Repeater,
    | 'outputFreq'
    | 'offset'
    | 'txTone'
    | 'txToneType'
    | 'rxTone'
    | 'rxToneType'
    | 'isMobileChannel'
    | 'isRxOnly'
  >
): string {
  const txKey = normalizeToneFilterKey(r.txTone, r.txToneType);
  const rxKey = normalizeToneFilterKey(r.rxTone, r.rxToneType);
  const kind = r.isMobileChannel ? 'mobile' : 'fixed';
  const rxMode = r.isRxOnly ? 'rxonly' : 'txrx';
  return `${kind}|${rxMode}|${r.outputFreq.toFixed(4)}|${r.offset.toFixed(2)}|${txKey}|${rxKey}`;
}

/**
 * Group repeaters sharing the exact same Kind + TX/RX Mode + Frequency + Offset + Tone/DTCS setup
 * into unified Channel Setup Cards. Sorts sites inside each card closest-first (known GPS above unknown),
 * and sorts the cards themselves by their closest site's distance.
 */
export function groupRepeatersByChannelSetup(
  repeaters: RepeaterWithDistance[]
): ChannelSetupGroup[] {
  const map = new Map<string, RepeaterWithDistance[]>();

  for (const r of repeaters) {
    const key = buildSetupGroupKey(r);
    const list = map.get(key);
    if (list) {
      list.push(r);
    } else {
      map.set(key, [r]);
    }
  }

  const groups: ChannelSetupGroup[] = [];

  for (const [groupKey, rawSites] of map.entries()) {
    const sites = [...rawSites].sort((a, b) => {
      // Repeaters explicitly beyond their stated ~Range sort below reachable sites
      const aBeyondEst = a.isWithinEstimatedRange === false ? 1 : 0;
      const bBeyondEst = b.isWithinEstimatedRange === false ? 1 : 0;
      if (aBeyondEst !== bBeyondEst) return aBeyondEst - bBeyondEst;

      if (a.distanceMiles !== null && b.distanceMiles !== null) {
        return a.distanceMiles - b.distanceMiles;
      }
      if (a.distanceMiles !== null) return -1;
      if (b.distanceMiles !== null) return 1;
      return a.siteName.localeCompare(b.siteName);
    });

    const first = sites[0];
    const reachableDistances = sites
      .filter((s) => s.isWithinEstimatedRange !== false)
      .map((s) => s.distanceMiles)
      .filter((d): d is number => d !== null);
    const knownDistances = sites
      .map((s) => s.distanceMiles)
      .filter((d): d is number => d !== null);
    const closestDistanceMiles =
      reachableDistances.length > 0
        ? Math.min(...reachableDistances)
        : knownDistances.length > 0
          ? Math.min(...knownDistances)
          : null;

    const memorySet = new Set<number>();
    for (const s of sites) {
      if (typeof s.memoryChannel === 'number') {
        memorySet.add(s.memoryChannel);
      }
    }
    const importedMemoryChannels = Array.from(memorySet).sort((a, b) => a - b);

    const allMobileChannels = sites.every((s) => Boolean(s.isMobileChannel));
    const hasMobileChannels = sites.some((s) => Boolean(s.isMobileChannel));
    const allRxOnly = sites.every((s) => Boolean(s.isRxOnly));
    const hasRxOnly = sites.some((s) => Boolean(s.isRxOnly));
    const isNoaaWeather = isNoaaWeatherFreq(first.outputFreq);

    // Non-GMRS RX-Only scanner / NOAA channels do not require fixed GPS coordinates
    const siteNeedsFixedGps = (s: RepeaterWithDistance) =>
      !s.hasCoordinates &&
      !s.isMobileChannel &&
      !(Boolean(s.isRxOnly) && !isValidGmrs462Freq(s.outputFreq));

    const allMissingGps =
      !allMobileChannels &&
      !(allRxOnly && !isValidGmrs462Freq(first.outputFreq)) &&
      sites.every(siteNeedsFixedGps);
    const hasAnyMissingGps = sites.some(siteNeedsFixedGps);

    groups.push({
      groupKey,
      outputFreq: first.outputFreq,
      offset: first.offset,
      txTone: first.txTone,
      txToneType: first.txToneType,
      rxTone: first.rxTone,
      rxToneType: first.rxToneType,
      dtcsPolarity: first.dtcsPolarity,
      standardChannelNumber: first.standardChannelNumber,
      bankChannelNumber: first.bankChannelNumber,
      isStandardPair: first.isStandardPair,
      closestDistanceMiles,
      sites,
      hasClosedOnly: sites.every((s) => s.access === 'Closed'),
      allMissingGps,
      hasAnyMissingGps,
      allMobileChannels,
      hasMobileChannels,
      allRxOnly,
      hasRxOnly,
      isNoaaWeather,
      importedMemoryChannels,
    });
  }

  // Sort unified cards: reachable sites first (so a further 34.8 mi repeater beats a closer 10 mi
  // repeater that cannot reach you), then known closest distance ascending, then mobile/trail, then RX-only, then missing GPS
  groups.sort((a, b) => {
    const aAllBeyondEst =
      a.sites.length > 0 && a.sites.every((s) => s.isWithinEstimatedRange === false) ? 1 : 0;
    const bAllBeyondEst =
      b.sites.length > 0 && b.sites.every((s) => s.isWithinEstimatedRange === false) ? 1 : 0;
    if (aAllBeyondEst !== bAllBeyondEst) {
      return aAllBeyondEst - bAllBeyondEst;
    }

    if (a.closestDistanceMiles !== null && b.closestDistanceMiles !== null) {
      return a.closestDistanceMiles - b.closestDistanceMiles;
    }
    if (a.closestDistanceMiles !== null) return -1;
    if (b.closestDistanceMiles !== null) return 1;
    if (a.allMobileChannels !== b.allMobileChannels) {
      return a.allMobileChannels ? -1 : 1;
    }
    if (a.allRxOnly !== b.allRxOnly) {
      return a.allRxOnly ? -1 : 1;
    }
    if (a.outputFreq !== b.outputFreq) return a.outputFreq - b.outputFreq;
    return a.txTone.localeCompare(b.txTone);
  });

  return groups;
}

export function buildGroupShareText(
  group: ChannelSetupGroup,
  mode: ChannelLabelMode,
  rigActivityMode: RigActivityMode = 'mobile'
): string {
  const chLabel = formatChannelLabel(
    group.outputFreq,
    mode,
    group.allMobileChannels,
    group.allRxOnly
  ).primary;
  const freq = group.outputFreq.toFixed(3);
  const txStr = formatToneDisplay(group.txTone, group.txToneType, group.dtcsPolarity);
  const rxStr = formatToneDisplay(group.rxTone, group.rxToneType, group.dtcsPolarity);

  const sameTone =
    normalizeToneFilterKey(group.txTone, group.txToneType) ===
    normalizeToneFilterKey(group.rxTone, group.rxToneType);

  const toneSummary = group.allRxOnly
    ? group.rxToneType === 'CSQ'
      ? 'No Tone (CSQ)'
      : `RX Tone: ${rxStr}`
    : sameTone
      ? `TX/RX Tone: ${txStr}`
      : `TX: ${txStr} / RX: ${rxStr}`;

  const siteNames = group.sites
    .slice(0, 3)
    .map((s) => (s.callsign ? `${s.siteName} (${s.callsign})` : s.siteName))
    .join(', ');
  const extraCount = group.sites.length > 3 ? ` +${group.sites.length - 3} more` : '';
  const isDirectSimplex = group.allMobileChannels && Math.abs(group.offset) < 0.01;
  const freqDetail = group.allRxOnly
    ? `${freq} MHz · Monitor Only`
    : isDirectSimplex
      ? `${freq} MHz · ${getRigActivityDirectLabel(rigActivityMode)}`
      : `${freq} MHz`;

  const rxPrefix = group.allRxOnly ? '[RX ONLY — LISTEN ONLY] ' : '';

  return `${rxPrefix}${siteNames}${extraCount}: ${chLabel} (${freqDetail}) | ${toneSummary}`;
}

export function buildRadioReadoutText(
  group: ChannelSetupGroup,
  rigActivityMode: RigActivityMode = 'mobile'
): {
  spokenLine: string;
  channelPart: string;
  freqPart: string;
  tonePart: string;
  privacyHint: string | null;
} {
  const noaaWx = findNoaaWeatherChannel(group.outputFreq);
  const ch = findGmrsChannel(group.outputFreq);
  const simplexCh = findGmrsSimplexInterstitial(group.outputFreq);
  const directLabel = getRigActivityDirectLabel(rigActivityMode);

  if (noaaWx) {
    const channelPart = `NOAA Weather ${noaaWx.label}`;
    const freqPart = `${noaaWx.freq.toFixed(3)} MHz (VFO Mode)`;
    const tonePart = 'No Tone (CSQ)';
    return {
      spokenLine: `[RX ONLY — LISTEN ONLY] Monitor ${channelPart} • ${freqPart} • ${tonePart}`,
      channelPart,
      freqPart,
      tonePart,
      privacyHint: null,
    };
  }

  const channelPart = group.allMobileChannels
    ? ch
      ? `GMRS Channel ${ch.standardChannel} (${directLabel})`
      : simplexCh
        ? `GMRS Channel ${simplexCh.channel} (${directLabel})`
        : `${group.outputFreq.toFixed(3)} MHz (${directLabel})`
    : ch
      ? `Repeater ${ch.standardChannel} (CH ${ch.bankChannel})`
      : `${group.outputFreq.toFixed(3)} MHz`;
  const freqPart = `Freq ${group.outputFreq.toFixed(3)}`;

  const txStr = formatToneDisplay(group.txTone, group.txToneType, group.dtcsPolarity);
  const rxStr = formatToneDisplay(group.rxTone, group.rxToneType, group.dtcsPolarity);
  const sameTone =
    normalizeToneFilterKey(group.txTone, group.txToneType) ===
    normalizeToneFilterKey(group.rxTone, group.rxToneType);

  const tonePart = group.allRxOnly
    ? group.rxToneType === 'CSQ'
      ? 'No Tone (CSQ)'
      : `RX Tone ${rxStr}`
    : sameTone
      ? group.txToneType === 'DCS'
        ? txStr
        : `Tone ${txStr}`
      : `TX ${txStr} / RX ${rxStr}`;

  const privacyHint =
    !group.allRxOnly && sameTone ? getPrivacyCode(group.txTone, group.txToneType) : null;

  const spokenLine = group.allRxOnly
    ? `[RX ONLY — LISTEN ONLY] Monitor ${channelPart} • ${freqPart} • ${tonePart}`
    : `Tune to ${channelPart} • ${freqPart} • ${tonePart}`;

  return {
    spokenLine,
    channelPart,
    freqPart,
    tonePart,
    privacyHint,
  };
}

export function buildQrPlainText(
  group: ChannelSetupGroup,
  rigActivityMode: RigActivityMode = 'mobile'
): string {
  const noaaWx = findNoaaWeatherChannel(group.outputFreq);
  const ch = findGmrsChannel(group.outputFreq);
  const simplexCh = findGmrsSimplexInterstitial(group.outputFreq);
  const directLabel = getRigActivityDirectLabel(rigActivityMode);

  if (noaaWx) {
    return [
      'TrailRepeater GMRS',
      '[RX ONLY — LISTEN ONLY]',
      `Channel: NOAA Weather ${noaaWx.label}`,
      `Frequency: ${noaaWx.freq.toFixed(3)} MHz (VFO Mode — Transmit Disabled)`,
      'Tone: No Tone (CSQ)',
      ...(noaaWx.corridorNote ? [`Coverage: ${noaaWx.corridorNote}`] : []),
    ].join('\n');
  }

  const chStr = group.allMobileChannels
    ? ch
      ? `GMRS CH ${ch.standardChannel} (Simplex)`
      : simplexCh
        ? `GMRS CH ${simplexCh.channel} (Simplex)`
        : 'Mobile / Trail GMRS'
    : ch
      ? `RPTR ${ch.standardChannel} / CH ${ch.bankChannel}`
      : 'Monitor / Scanner';

  const freqStr = group.allRxOnly
    ? `${group.outputFreq.toFixed(4)} MHz (Transmit Disabled — Monitor Only)`
    : group.allMobileChannels && Math.abs(group.offset) < 0.01
      ? `${group.outputFreq.toFixed(4)} MHz (${directLabel})`
      : `${group.outputFreq.toFixed(4)} MHz (+${group.offset.toFixed(1)} MHz)`;

  const txStr = formatToneDisplay(group.txTone, group.txToneType, group.dtcsPolarity);
  const rxStr = formatToneDisplay(group.rxTone, group.rxToneType, group.dtcsPolarity);
  const sameTone =
    normalizeToneFilterKey(group.txTone, group.txToneType) ===
    normalizeToneFilterKey(group.rxTone, group.rxToneType);

  const privacy = sameTone ? getPrivacyCode(group.txTone, group.txToneType) : null;
  const toneLine = group.allRxOnly
    ? `RX Tone: ${rxStr}`
    : sameTone
      ? `TX/RX Tone: ${txStr}${privacy ? ` (${privacy})` : ''}`
      : `TX Tone: ${txStr}\nRX Tone: ${rxStr}`;

  const sitesStr = group.sites
    .slice(0, 4)
    .map((s) => (s.callsign ? `${s.siteName} (${s.callsign})` : s.siteName))
    .join(', ');

  return [
    'TrailRepeater GMRS',
    ...(group.allRxOnly ? ['[RX ONLY — LISTEN ONLY]'] : []),
    `${group.allMobileChannels ? 'Channel Name' : 'Site'}: ${sitesStr}`,
    `Channel: ${chStr}`,
    `Frequency: ${freqStr}`,
    toneLine,
  ].join('\n');
}

export function buildRepeaterShareJson(
  group: ChannelSetupGroup,
  rigActivityMode: RigActivityMode = 'mobile'
): string {
  const noaaWx = findNoaaWeatherChannel(group.outputFreq);
  const ch = findGmrsChannel(group.outputFreq);
  const simplexCh = findGmrsSimplexInterstitial(group.outputFreq);
  const isDirectSimplex = !group.allRxOnly && group.allMobileChannels && Math.abs(group.offset) < 0.01;
  const payload = {
    app: 'TrailRepeater GMRS',
    channelMode: group.allRxOnly ? 'RX ONLY — LISTEN ONLY' : 'TX / RX (Two-Way)',
    isRxOnly: group.allRxOnly,
    channel: noaaWx
      ? `NOAA Weather ${noaaWx.label}`
      : group.allMobileChannels
        ? ch
          ? `GMRS CH ${ch.standardChannel} (Simplex)`
          : simplexCh
            ? `GMRS CH ${simplexCh.channel} (Simplex)`
            : null
        : ch
          ? `RPTR ${ch.standardChannel} / CH ${ch.bankChannel}`
          : null,
    isMobileChannel: group.allMobileChannels,
    simplexMode: isDirectSimplex ? getRigActivityDirectLabel(rigActivityMode) : undefined,
    outputFreqMHz: Number(group.outputFreq.toFixed(4)),
    inputFreqMHz: group.allRxOnly ? null : Number((group.outputFreq + group.offset).toFixed(4)),
    offsetMHz: group.allRxOnly ? 0 : group.offset,
    txTone: group.allRxOnly
      ? 'Disabled (RX Only)'
      : formatToneDisplay(group.txTone, group.txToneType, group.dtcsPolarity),
    rxTone: formatToneDisplay(group.rxTone, group.rxToneType, group.dtcsPolarity),
    standardPair: group.isStandardPair,
    sites: group.sites.map((s) => ({
      siteName: s.siteName,
      callsign: s.callsign || undefined,
      region: s.region,
      memoryChannel: s.memoryChannel,
      isMobileChannel: Boolean(s.isMobileChannel),
      isRxOnly: Boolean(s.isRxOnly),
      latitude: s.latitude,
      longitude: s.longitude,
      elevationFt: s.elevationFt,
      access: s.access,
      notes: s.notes || undefined,
    })),
  };
  return JSON.stringify(payload, null, 2);
}
