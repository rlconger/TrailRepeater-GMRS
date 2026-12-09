const EARTH_RADIUS_MILES = 3958.7613;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Haversine great-circle distance in statute miles.
 */
export function calculateDistanceMiles(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const radLat1 = toRadians(lat1);
  const radLat2 = toRadians(lat2);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(radLat1) * Math.cos(radLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_MILES * c;
}

/**
 * Initial forward compass bearing in degrees (0 to 359).
 */
export function calculateBearingDegrees(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const radLat1 = toRadians(lat1);
  const radLat2 = toRadians(lat2);
  const dLon = toRadians(lon2 - lon1);

  const y = Math.sin(dLon) * Math.cos(radLat2);
  const x =
    Math.cos(radLat1) * Math.sin(radLat2) -
    Math.sin(radLat1) * Math.cos(radLat2) * Math.cos(dLon);

  const rawDeg = toDegrees(Math.atan2(y, x));
  return Math.round((rawDeg + 360) % 360);
}

const CARDINAL_8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function degreesToCardinal(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return CARDINAL_8[index];
}

export function formatDistance(miles: number): string {
  if (miles < 10) return `${miles.toFixed(1)} mi`;
  if (miles < 100) return `${miles.toFixed(1)} mi`;
  return `${Math.round(miles)} mi`;
}

export function formatCoordinates(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${latDir}, ${Math.abs(lon).toFixed(4)}°${lonDir}`;
}

/**
 * Wraps any longitude into the standard [-180, 180] range (fixes Leaflet multi-world panning).
 */
export function normalizeLongitude(lon: number): number {
  if (!Number.isFinite(lon)) return lon;
  let wrapped = ((((lon + 180) % 360) + 360) % 360) - 180;
  if (wrapped === -180 && lon > 0) wrapped = 180;
  return wrapped;
}

function parseSingleCoordinate(raw: string, axis: 'lat' | 'lon'): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hemRegex = axis === 'lat' ? /[NS]/i : /[EW]/i;
  const hemMatch = trimmed.match(hemRegex);
  const hem = hemMatch ? hemMatch[0].toUpperCase() : null;

  // Support DMS format like 35°34'30"N or 114° 17' 24" W
  const dmsMatch = trimmed.match(
    /(-?\d{1,3})\s*[°d]\s*(\d{1,2})\s*['′m]\s*(\d{1,2}(?:\.\d+)?)?\s*["″s]?/i
  );
  let value: number;
  if (dmsMatch) {
    const deg = Number.parseFloat(dmsMatch[1]);
    const min = Number.parseFloat(dmsMatch[2]);
    const sec = dmsMatch[3] ? Number.parseFloat(dmsMatch[3]) : 0;
    const sign = deg < 0 ? -1 : 1;
    value = sign * (Math.abs(deg) + min / 60 + sec / 3600);
  } else {
    // Support signed decimal with optional degree symbol, spaces, or prefix/suffix hemisphere
    const numMatch = trimmed.match(/[-+]?\d{1,3}(?:\.\d+)?/);
    if (!numMatch) return null;
    value = Number.parseFloat(numMatch[0]);
  }

  if (!Number.isFinite(value)) return null;

  if (hem === 'S' || hem === 'W') {
    value = -Math.abs(value);
  } else if (hem === 'N' || hem === 'E') {
    value = Math.abs(value);
  }

  const maxAbs = axis === 'lat' ? 90 : 180;
  if (Math.abs(value) > maxAbs) return null;

  return value;
}

export function parseLatitudeInput(raw: string): number | null {
  return parseSingleCoordinate(raw, 'lat');
}

export function parseLongitudeInput(raw: string): number | null {
  return parseSingleCoordinate(raw, 'lon');
}

/**
 * Parses decimal or cardinal-hemisphere coordinate pairs pasted into a single box:
 * e.g. "37.1358, -113.8442", "35.5750°N, 114.2900°W", "N35.5750 W114.2900"
 */
export function parseCoordinatePair(input: string): { lat: number; lon: number } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Split by comma or semicolon first if present
  const delimited = trimmed.split(/[,;]+/).map((p) => p.trim()).filter(Boolean);
  if (delimited.length === 2) {
    const lat = parseLatitudeInput(delimited[0]);
    const lon = parseLongitudeInput(delimited[1]);
    if (lat !== null && lon !== null) {
      return { lat, lon };
    }
  }

  // Fallback: whitespace-separated pair with optional prefix or suffix cardinal directions
  const match = trimmed.match(
    /([NS])?\s*([-+]?\d{1,2}(?:\.\d+)?)\s*°?\s*([NS])?\s+([EW])?\s*([-+]?\d{1,3}(?:\.\d+)?)\s*°?\s*([EW])?/i
  );
  if (!match) return null;

  const latPart = `${match[1] ?? ''}${match[2]}${match[3] ?? ''}`;
  const lonPart = `${match[4] ?? ''}${match[5]}${match[6] ?? ''}`;
  const lat = parseLatitudeInput(latPart);
  const lon = parseLongitudeInput(lonPart);
  if (lat === null || lon === null) return null;

  return { lat, lon };
}

