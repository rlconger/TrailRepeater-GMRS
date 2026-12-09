import { lookupCorridorCoordinates } from '../data/corridorSites';
import type { AccessType, Repeater, ToneType } from '../types/repeater';
import {
  findNoaaWeatherChannel,
  isNoaaWeatherFreq,
  isValidGmrs462Freq,
  isValidGmrsRepeaterFreq,
} from './radioTranslator';

export interface CsvParseResult {
  repeaters: Repeater[];
  skippedNonGmrs: number;
  skippedUnnamed: number;
  autoMatchedCoordsCount: number;
  unknownCoordsCount: number;
  autoDetectedMobileCount: number;
  autoDetectedRxOnlyCount: number;
  blankDuplexIds: string[];
  detectedFormat: 'CHIRP' | 'RepeaterBook / myGMRS' | 'Generic CSV';
}

/**
 * Auto-detects Mobile / Simplex / Trail channels by tactical or mobile keywords
 * in the Name or Comment fields (e.g., "DK ADV 17", "TRAIL 1", "SIMPLEX", "TAC", "CAMP", "CAR").
 */
export function detectMobileChannelKeywords(name: string, comment = ''): boolean {
  const text = `${name} ${comment}`.trim();
  if (!text) return false;
  return /(?:^|[^a-z])(adv|adventure|simplex|simp|mobile|mob|trail|tac|camp|car)(?:$|[^a-z])/i.test(
    text
  );
}

/**
 * Identifies generic/factory GMRS channel names that do NOT represent a physical repeater site
 * (e.g. blank, "GMRS 462.xxx", "GMRS 467.xxx", "IMP-1".."IMP-30", "Channel 1".."Channel 30",
 * "CH 15", "RPTR 22", "GMRS 15", etc.).
 */
export function isGenericBaseChannelName(rawName: string): boolean {
  const name = rawName.trim();
  if (!name) return true;

  if (/^(?:gmrs\s*)?46[27]\.\d+/i.test(name)) return true;

  const impMatch = name.match(/^imp[-_\s]?(\d+)$/i);
  if (impMatch) {
    const n = Number.parseInt(impMatch[1], 10);
    if (n >= 1 && n <= 30) return true;
  }

  if (
    /^(?:(?:gmrs|frs)\s+)?(?:channel|ch|rptr|rpt|repeater)\s*#?\s*\d{1,2}r?$/i.test(name) ||
    /^(?:gmrs|frs)\s*#?\s*\d{1,2}r?$/i.test(name) ||
    /^\d{1,2}r?$/i.test(name)
  ) {
    return true;
  }

  return false;
}

/**
 * Returns true if an imported repeater record came from a generic factory base channel
 * (memory slot 1..30 or generic/auto-generated name/callsign) and should be purged.
 */
export function isGenericBaseChannelEntry(
  entry: Pick<Repeater, 'source' | 'siteName' | 'callsign' | 'memoryChannel'>
): boolean {
  if (entry.source !== 'imported') return false;

  if (
    typeof entry.memoryChannel === 'number' &&
    entry.memoryChannel >= 1 &&
    entry.memoryChannel <= 30
  ) {
    return true;
  }

  if (isGenericBaseChannelName(entry.siteName)) {
    return true;
  }

  const callImp = entry.callsign?.trim().match(/^imp[-_\s]?(\d+)$/i);
  if (callImp) {
    const n = Number.parseInt(callImp[1], 10);
    if (n >= 1 && n <= 30 && isGenericBaseChannelName(entry.siteName)) {
      return true;
    }
  }

  return false;
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeDtcsCode(raw: string, polarity = 'NN'): {
  tone: string;
  type: ToneType;
  polarity: string;
} {
  const cleaned = raw.trim().toUpperCase();
  const match = cleaned.match(/(\d{1,3})/);
  if (!match) {
    return { tone: 'None', type: 'CSQ', polarity: 'NN' };
  }
  const padded = match[1].padStart(3, '0');
  const polClean = polarity.trim().toUpperCase();
  const normalizedPol =
    polClean === 'NR' || polClean === 'RN' || polClean === 'RR' || polClean === 'NN'
      ? polClean
      : cleaned.endsWith('I') || cleaned.endsWith('R')
        ? 'RR'
        : 'NN';
  return {
    tone: padded,
    type: 'DCS',
    polarity: normalizedPol,
  };
}

function parseCtcssValue(raw: string | undefined): {
  tone: string;
  type: ToneType;
} {
  if (!raw) return { tone: 'None', type: 'CSQ' };
  const cleaned = raw.trim().toUpperCase();
  if (
    !cleaned ||
    cleaned === 'NONE' ||
    cleaned === 'CSQ' ||
    cleaned === 'OFF' ||
    cleaned === '0' ||
    cleaned === '0.0' ||
    cleaned === 'NO TONE'
  ) {
    return { tone: 'None', type: 'CSQ' };
  }

  const numMatch = cleaned.match(/(\d{2,3}(?:\.\d)?)/);
  if (numMatch) {
    const val = Number.parseFloat(numMatch[1]);
    if (val >= 60 && val <= 260) {
      return { tone: val.toFixed(1), type: 'CTCSS' };
    }
  }

  return { tone: 'None', type: 'CSQ' };
}

function parseGenericToneValue(
  raw: string | undefined,
  fallbackPolarity = 'NN'
): { tone: string; type: ToneType; polarity?: string } {
  if (!raw) return { tone: 'None', type: 'CSQ' };
  const cleaned = raw.trim().toUpperCase();
  if (
    !cleaned ||
    cleaned === 'NONE' ||
    cleaned === 'CSQ' ||
    cleaned === 'OFF' ||
    cleaned === '0' ||
    cleaned === '0.0'
  ) {
    return { tone: 'None', type: 'CSQ' };
  }

  if (/^(?:DCS|DTCS|D)\s*\d{2,3}/i.test(cleaned) || /^\d{3}[NIR]$/i.test(cleaned)) {
    return normalizeDtcsCode(cleaned, fallbackPolarity);
  }

  return parseCtcssValue(cleaned);
}

function inferAccess(text: string): AccessType {
  const lower = text.toLowerCase();
  if (
    lower.includes('closed') ||
    lower.includes('private') ||
    lower.includes('permission') ||
    lower.includes('members only') ||
    lower.includes('restricted')
  ) {
    return 'Closed';
  }
  return 'Open';
}

export function parseRepeaterCsv(csvText: string): CsvParseResult {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      repeaters: [],
      skippedNonGmrs: 0,
      skippedUnnamed: 0,
      autoMatchedCoordsCount: 0,
      unknownCoordsCount: 0,
      autoDetectedMobileCount: 0,
      autoDetectedRxOnlyCount: 0,
      blankDuplexIds: [],
      detectedFormat: 'Generic CSV',
    };
  }

  const rawHeaders = parseCsvLine(lines[0]);
  const headers = rawHeaders.map(normalizeHeader);

  const isChirp =
    headers.includes('rtonefreq') ||
    headers.includes('ctonefreq') ||
    (headers.includes('duplex') && headers.includes('offset'));

  const isRepeaterBook =
    headers.includes('outputfreq') ||
    headers.includes('uplinktone') ||
    headers.includes('nearestcity') ||
    headers.includes('landmark');

  const detectedFormat: CsvParseResult['detectedFormat'] = isChirp
    ? 'CHIRP'
    : isRepeaterBook
      ? 'RepeaterBook / myGMRS'
      : 'Generic CSV';

  const col = (...candidates: string[]): number => {
    for (const c of candidates) {
      const idx = headers.indexOf(normalizeHeader(c));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idxFreq = col('Frequency', 'Output Freq', 'OutputFreq', 'RX Freq', 'Freq', 'Downlink');
  const idxOffset = col('Offset', 'Shift');
  const idxDuplex = col('Duplex');
  const idxToneMode = col('Tone', 'Tone Mode', 'ToneMode');
  const idxRTone = col('rToneFreq', 'Uplink Tone', 'TX Tone', 'TxTone', 'Input Tone', 'PL', 'ToneIn');
  const idxCTone = col('cToneFreq', 'Downlink Tone', 'RX Tone', 'RxTone', 'Output Tone', 'ToneOut');
  const idxDtcs = col('DtcsCode', 'DCS', 'DTCS');
  const idxRxDtcs = col('RxDtcsCode');
  const idxDtcsPol = col('DtcsPolarity', 'Polarity');
  const idxCrossMode = col('CrossMode');
  const idxCallsign = col('Callsign', 'Call', 'Trustee');
  const idxName = col('Name', 'Site Name', 'Site', 'Landmark', 'Location Name', 'Title');
  const idxLocation = col('Location', 'Nearest City', 'City', 'Region', 'Area');
  const idxState = col('State', 'ST');
  const idxLat = col('Latitude', 'Lat');
  const idxLon = col('Longitude', 'Lon', 'Long', 'Lng');
  const idxElev = col('Elevation', 'ElevationFt', 'Elev', 'Altitude');
  const idxRange = col(
    'Range',
    'Est Range',
    'Estimated Range',
    'Range (mi)',
    'RangeMiles',
    'EstimatedRangeMiles',
    'Coverage Radius'
  );
  const idxAccess = col('Access', 'Use', 'Status', 'Open');
  const idxComment = col('Comment', 'Notes', 'Description', 'Coverage');

  const repeaters: Repeater[] = [];
  const blankDuplexIds: string[] = [];
  let skippedNonGmrs = 0;
  let skippedUnnamed = 0;
  let autoMatchedCoordsCount = 0;
  let unknownCoordsCount = 0;
  let autoDetectedMobileCount = 0;
  let autoDetectedRxOnlyCount = 0;

  for (let r = 1; r < lines.length; r++) {
    const row = parseCsvLine(lines[r]);
    const get = (idx: number) => (idx >= 0 && idx < row.length ? row[idx] : '');

    const rawDuplex = get(idxDuplex).trim();
    const isDuplexOff = rawDuplex.toLowerCase() === 'off';

    // 1. Frequency validation:
    // Accept valid GMRS 462 MHz channels, NOAA Weather (162.400-162.550 MHz),
    // and any explicitly transmit-disabled (Duplex = "off") VHF/UHF monitor channel.
    const freqVal = Number.parseFloat(get(idxFreq));
    const isGmrs462 = !Number.isNaN(freqVal) && isValidGmrs462Freq(freqVal);
    const isNoaaWx = !Number.isNaN(freqVal) && isNoaaWeatherFreq(freqVal);
    const isExplicitNonGmrsRxOnly =
      !Number.isNaN(freqVal) && !isGmrs462 && (isNoaaWx || (isDuplexOff && freqVal >= 100 && freqVal <= 999));

    if (Number.isNaN(freqVal) || (!isGmrs462 && !isExplicitNonGmrsRxOnly)) {
      skippedNonGmrs++;
      continue;
    }

    const rawLocation = get(idxLocation).trim();
    const rawName = get(idxName).trim();
    const rawCall = get(idxCallsign).trim();
    const rawState = get(idxState).trim();
    const rawComment = get(idxComment).trim();
    const rawAccess = get(idxAccess).trim();

    // Parse CHIRP numeric Location column (memory channel #)
    const locationIsSlotNumber = /^\d+$/.test(rawLocation);
    const memoryChannel = locationIsSlotNumber ? Number.parseInt(rawLocation, 10) : undefined;

    // 2. Strictly skip factory bank rows 1..30 (built-in simplex/repeater channels)
    // AND skip any row where Name is blank or purely a generic channel label (e.g. CH 15, RPTR 22, GMRS 15)
    if (typeof memoryChannel === 'number' && memoryChannel >= 1 && memoryChannel <= 30) {
      skippedUnnamed++;
      continue;
    }

    const noaaMatch = isNoaaWx ? findNoaaWeatherChannel(freqVal) : null;
    const candidateSiteName =
      rawName ||
      (!locationIsSlotNumber ? rawLocation : '') ||
      (noaaMatch ? `NOAA ${noaaMatch.label}` : '');
    if (isGenericBaseChannelName(candidateSiteName)) {
      skippedUnnamed++;
      continue;
    }

    // 3. Auto-detect RX Only (Duplex = "off" OR outside GMRS transmit band) & Mobile / Simplex channels
    const rawOffset = get(idxOffset).trim();
    const isBlankDuplex = rawDuplex === '' || rawDuplex.toLowerCase() === 'none';

    const isRxOnly = isDuplexOff || !isGmrs462;
    if (isRxOnly) {
      autoDetectedRxOnlyCount++;
    }

    const isInterstitialSimplex = isGmrs462 && !isValidGmrsRepeaterFreq(freqVal);
    const hasMobileKeyword = detectMobileChannelKeywords(candidateSiteName, rawComment);
    const isMobileChannel = !isRxOnly && (isInterstitialSimplex || hasMobileKeyword);

    let offset = isRxOnly || (isMobileChannel && isBlankDuplex) ? 0.0 : 5.0;
    if (!isRxOnly && rawOffset) {
      const parsedOff = Number.parseFloat(rawOffset);
      if (!Number.isNaN(parsedOff) && parsedOff > 0.001 && parsedOff <= 10) {
        offset = rawDuplex === '-' ? -parsedOff : parsedOff;
      }
    }

    // 4. Smart Tone Parsing (TSQL -> cToneFreq, DTCS -> DtcsCode, Tone -> rToneFreq, Cross -> both)
    const toneMode = get(idxToneMode).trim().toUpperCase();
    const dtcsCodeRaw = get(idxDtcs).trim();
    const rxDtcsCodeRaw = get(idxRxDtcs).trim();
    const dtcsPolRaw = get(idxDtcsPol).trim().toUpperCase() || 'NN';
    const crossMode = get(idxCrossMode).trim();

    let txParsed: { tone: string; type: ToneType; polarity?: string } = {
      tone: 'None',
      type: 'CSQ',
    };
    let rxParsed: { tone: string; type: ToneType; polarity?: string } = {
      tone: 'None',
      type: 'CSQ',
    };
    let dtcsPolarity: string | undefined;

    if (toneMode === 'DTCS' || toneMode === 'DCS') {
      const d = normalizeDtcsCode(dtcsCodeRaw, dtcsPolRaw);
      txParsed = d;
      rxParsed = { ...d };
      dtcsPolarity = d.polarity;
    } else if (toneMode === 'TSQL') {
      // Critical CHIRP rule: active CTCSS tone lives in cToneFreq when Tone = TSQL
      const cTone = parseCtcssValue(get(idxCTone) || get(idxRTone));
      txParsed = cTone;
      rxParsed = { ...cTone };
    } else if (toneMode === 'TONE') {
      txParsed = parseCtcssValue(get(idxRTone));
      rxParsed = { tone: 'None', type: 'CSQ' };
    } else if (toneMode === 'CROSS') {
      const parts = crossMode.split('->').map((p) => p.trim().toUpperCase());
      const txKind = parts[0] || 'TONE';
      const rxKind = parts[1] || 'TONE';
      txParsed =
        txKind === 'DTCS'
          ? normalizeDtcsCode(dtcsCodeRaw, dtcsPolRaw)
          : parseCtcssValue(get(idxRTone));
      rxParsed =
        rxKind === 'DTCS'
          ? normalizeDtcsCode(rxDtcsCodeRaw || dtcsCodeRaw, dtcsPolRaw)
          : rxKind === 'NONE' || rxKind === ''
            ? { tone: 'None', type: 'CSQ' }
            : parseCtcssValue(get(idxCTone));
      if (txParsed.type === 'DCS' || rxParsed.type === 'DCS') {
        dtcsPolarity = dtcsPolRaw;
      }
    } else {
      // RepeaterBook / myGMRS / Generic CSV
      const txRaw = get(idxRTone) || get(idxToneMode);
      const rxRaw = get(idxCTone);
      txParsed = parseGenericToneValue(txRaw, dtcsPolRaw);
      rxParsed = rxRaw ? parseGenericToneValue(rxRaw, dtcsPolRaw) : { ...txParsed };
      if (txParsed.type === 'DCS' || rxParsed.type === 'DCS') {
        dtcsPolarity = txParsed.polarity || rxParsed.polarity || dtcsPolRaw;
      }
    }

    // 5. Real Coordinates or Corridor Auto-Match (NEVER fake dummy coordinates or 4,500 ft!)
    const parsedLat = Number.parseFloat(get(idxLat));
    const parsedLon = Number.parseFloat(get(idxLon));
    const parsedElev = Number.parseInt(get(idxElev).replace(/[^0-9-]/g, ''), 10);

    const hasCsvCoords =
      !Number.isNaN(parsedLat) &&
      !Number.isNaN(parsedLon) &&
      Math.abs(parsedLat) <= 90 &&
      Math.abs(parsedLon) <= 180 &&
      !(parsedLat === 0 && parsedLon === 0);

    const corridorMatch =
      !hasCsvCoords && !isMobileChannel && isGmrs462
        ? lookupCorridorCoordinates(rawName, !locationIsSlotNumber ? rawLocation : '', rawComment)
        : null;

    let latitude: number | null = null;
    let longitude: number | null = null;
    let elevationFt: number | null = null;
    let coordsAutoMatched = false;

    if (hasCsvCoords) {
      latitude = parsedLat;
      longitude = parsedLon;
      elevationFt = !Number.isNaN(parsedElev) && parsedElev > 0 ? parsedElev : null;
    } else if (isMobileChannel) {
      autoDetectedMobileCount++;
    } else if (isRxOnly && !isGmrs462) {
      // Non-GMRS monitor / NOAA weather channels do not need fixed GPS warnings
    } else if (corridorMatch) {
      latitude = corridorMatch.latitude;
      longitude = corridorMatch.longitude;
      elevationFt =
        !Number.isNaN(parsedElev) && parsedElev > 0
          ? parsedElev
          : corridorMatch.elevationFt;
      coordsAutoMatched = true;
      autoMatchedCoordsCount++;
    } else {
      unknownCoordsCount++;
    }

    const siteName = candidateSiteName.trim();
    const regionParts = [
      !locationIsSlotNumber ? rawLocation : '',
      rawState,
    ].filter(Boolean);
    const region =
      regionParts.join(', ') ||
      corridorMatch?.region ||
      (noaaMatch?.corridorNote ?? (isNoaaWx ? 'NOAA Weather Radio' : '')) ||
      (isMobileChannel ? 'Mobile / Trail' : isRxOnly && !isGmrs462 ? 'RX Only Monitor' : 'CSV Import');
    const callsign = rawCall ? rawCall.toUpperCase() : '';

    const access = inferAccess(`${rawAccess} ${rawComment} ${siteName}`);
    const rowId = `imp-${Date.now()}-${r}-${Math.round(freqVal * 1000)}`;

    if (isBlankDuplex && !isRxOnly) {
      blankDuplexIds.push(rowId);
    }

    const rawRangeVal = idxRange !== -1 ? get(idxRange).replace(/[~a-z\s,]/gi, '') : '';
    const parsedRange = rawRangeVal ? Number.parseFloat(rawRangeVal) : Number.NaN;
    const estimatedRangeMiles =
      !Number.isNaN(parsedRange) && parsedRange > 0 && parsedRange <= 250
        ? Math.round(parsedRange * 10) / 10
        : null;

    repeaters.push({
      id: rowId,
      callsign,
      siteName,
      region,
      outputFreq: Number(freqVal.toFixed(4)),
      offset: Number(offset.toFixed(3)),
      txTone: txParsed.tone,
      txToneType: txParsed.type,
      rxTone: rxParsed.tone,
      rxToneType: rxParsed.type,
      dtcsPolarity,
      latitude,
      longitude,
      elevationFt,
      estimatedRangeMiles,
      hasCoordinates: latitude !== null && longitude !== null,
      isMobileChannel,
      isRxOnly,
      access,
      notes: rawComment || (coordsAutoMatched ? `Matched to ${corridorMatch?.canonicalName}` : ''),
      source: 'imported',
      memoryChannel,
      coordsAutoMatched,
    });
  }

  return {
    repeaters,
    skippedNonGmrs,
    skippedUnnamed,
    autoMatchedCoordsCount,
    unknownCoordsCount,
    autoDetectedMobileCount,
    autoDetectedRxOnlyCount,
    blankDuplexIds,
    detectedFormat,
  };
}

/**
 * Sample CHIRP CSV demonstrating:
 * - Unnamed default rows (Location 1..30) -> automatically skipped
 * - Public safety 155.x & 453.x rows -> automatically skipped
 * - Blank Duplex & 0.000000 Offset with Tone=TSQL & cToneFreq=107.2 (Henderso + AngelPK merged into 1 card!)
 * - DTCS code parsing (Logandal DTCS 071)
 * - Auto-matched corridor coordinates (UtahHill, IronCoun, NLakeUT)
 * - Auto-detected Mobile / Simplex channel (DK ADV 17)
 * - Unmatched fixed site gracefully showing "GPS Unknown (CSV Import)" (SVUT675)
 */
export const SAMPLE_CHIRP_CSV = `Location,Name,Frequency,Duplex,Offset,Tone,rToneFreq,cToneFreq,DtcsCode,DtcsPolarity,Mode,Comment
1,,462.562500,,0.000000,,88.5,88.5,023,NN,FM,Default blank FRS/GMRS row
15,GMRS 15,462.550000,,0.000000,,88.5,88.5,023,NN,FM,Factory bank channel 15 - skipped
23,,462.550000,+,5.000000,,88.5,88.5,023,NN,FM,Default unnamed repeater slot - skipped
30,RPTR 22,462.725000,+,5.000000,,88.5,88.5,023,NN,FM,Factory bank channel 30 - skipped
90,LVMPD,155.475000,,0.000000,,88.5,88.5,023,NN,FM,Public safety channel - ignored
91,UtahUHP,453.200000,,0.000000,,88.5,88.5,023,NN,FM,Public safety UHF - ignored
104,Henderso,462.550000,,0.000000,TSQL,88.5,107.2,023,NN,FM,Henderson / Black Mtn open GMRS
106,AngelPK,462.550000,,0.000000,TSQL,88.5,107.2,023,NN,FM,Angel Peak open GMRS
108,Logandal,462.600000,,0.000000,DTCS,88.5,88.5,071,NN,FM,Logandale / Moapa Valley DTCS 071
110,UtahHill,462.625000,,0.000000,TSQL,88.5,141.3,023,NN,FM,Virgin River Gorge north summit
112,IronCoun,462.700000,,0.000000,TSQL,88.5,141.3,023,NN,FM,Iron County / Cedar City corridor
114,NLakeUT,462.675000,,0.000000,TSQL,88.5,141.3,023,NN,FM,North Utah Lake / Lake Mountain
118,SVUT675,462.650000,,0.000000,TSQL,88.5,118.8,023,NN,FM,Unlisted named repeater test
119,DK ADV 17,462.600000,,0.000000,TSQL,88.5,141.3,023,NN,FM,Custom adventure trail group channel
120,NOAA WX2,162.400000,off,0.000000,,88.5,88.5,023,NN,FM,St. George / Utah Hill NOAA Weather RX Only`;

export function exportRepeatersToChirpCsv(repeaters: Repeater[]): string {
  const header =
    'Location,Name,Frequency,Duplex,Offset,Tone,rToneFreq,cToneFreq,DtcsCode,DtcsPolarity,Mode,Callsign,Region,Latitude,Longitude,Elevation,Access,Comment';

  const rows = repeaters.map((r, idx) => {
    let toneMode = '';
    if (r.txToneType === 'DCS') {
      toneMode = 'DTCS';
    } else if (r.txToneType === 'CTCSS' && r.rxToneType === 'CTCSS' && r.txTone === r.rxTone) {
      toneMode = 'TSQL';
    } else if (r.txToneType === 'CTCSS' && r.rxToneType === 'CSQ') {
      toneMode = 'Tone';
    } else if (r.txToneType === 'CTCSS' && r.rxToneType === 'CTCSS') {
      toneMode = 'Cross';
    }

    const rTone = r.txToneType === 'CTCSS' ? r.txTone : '88.5';
    const cTone = r.rxToneType === 'CTCSS' ? r.rxTone : '88.5';
    const dtcs =
      r.txToneType === 'DCS'
        ? r.txTone.replace(/[^0-9]/g, '').padStart(3, '0') || '023'
        : '023';
    const esc = (s: string) => `"${String(s).replace(/"/g, '""')}"`;

    const isSimplex = Boolean(r.isMobileChannel) && Math.abs(r.offset) < 0.01;
    const duplexCol = r.isRxOnly ? 'off' : isSimplex ? '' : '+';
    const offsetCol = r.isRxOnly ? '0.0000' : r.offset.toFixed(4);
    return [
      r.memoryChannel ?? idx + 1,
      esc(r.siteName),
      r.outputFreq.toFixed(4),
      duplexCol,
      offsetCol,
      toneMode,
      rTone,
      cTone,
      dtcs,
      r.dtcsPolarity ?? 'NN',
      'FM',
      esc(r.callsign),
      esc(r.region),
      r.latitude !== null ? r.latitude.toFixed(5) : '',
      r.longitude !== null ? r.longitude.toFixed(5) : '',
      r.elevationFt !== null ? r.elevationFt : '',
      r.access,
      esc(r.notes),
    ].join(',');
  });

  return [header, ...rows].join('\n');
}
