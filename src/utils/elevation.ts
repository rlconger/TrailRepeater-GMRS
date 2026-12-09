export interface ElevationLookupResult {
  elevationFt: number;
  source: 'USGS' | 'Open-Meteo';
}

const METERS_TO_FEET = 3.28084;

function isValidElevationFt(val: number): boolean {
  return Number.isFinite(val) && val >= -500 && val <= 29500;
}

function createCombinedSignal(
  timeoutMs: number,
  parentSignal?: AbortSignal
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const onParentAbort = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      controller.abort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      window.clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener('abort', onParentAbort);
      }
    },
  };
}

/**
 * Fetches ground elevation in feet for any lat/lon pair.
 * Tries USGS 3DEP Elevation Point Query Service first (high-resolution US terrain),
 * then seamlessly falls back to Open-Meteo Elevation API (global DEM, fast, CORS-enabled).
 * Returns null gracefully when offline or unavailable.
 */
export async function fetchElevationFt(
  latitude: number,
  longitude: number,
  signal?: AbortSignal
): Promise<ElevationLookupResult | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return null;
  }

  // 1. Primary: USGS National Map EPQS (10m/1m 3DEP DEM across the US, directly in feet)
  const usgsAttempt = createCombinedSignal(3200, signal);
  try {
    const usgsUrl = `https://epqs.nationalmap.gov/v1/json?x=${encodeURIComponent(
      longitude.toFixed(6)
    )}&y=${encodeURIComponent(latitude.toFixed(6))}&wkid=4326&units=Feet`;
    const res = await fetch(usgsUrl, {
      signal: usgsAttempt.signal,
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as { value?: number | string };
      const rawVal =
        typeof data?.value === 'number'
          ? data.value
          : typeof data?.value === 'string'
            ? Number.parseFloat(data.value)
            : Number.NaN;
      if (isValidElevationFt(rawVal)) {
        return {
          elevationFt: Math.round(rawVal),
          source: 'USGS',
        };
      }
    }
  } catch {
    if (signal?.aborted) {
      usgsAttempt.cleanup();
      return null;
    }
  } finally {
    usgsAttempt.cleanup();
  }

  if (signal?.aborted) return null;

  // 2. Fallback: Open-Meteo Elevation API (global DEM in meters -> converted to feet)
  const omAttempt = createCombinedSignal(3500, signal);
  try {
    const omUrl = `https://api.open-meteo.com/v1/elevation?latitude=${encodeURIComponent(
      latitude.toFixed(6)
    )}&longitude=${encodeURIComponent(longitude.toFixed(6))}`;
    const res = await fetch(omUrl, {
      signal: omAttempt.signal,
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as { elevation?: number[] };
      const meters = Array.isArray(data?.elevation) ? data.elevation[0] : Number.NaN;
      if (typeof meters === 'number' && Number.isFinite(meters)) {
        const feet = Math.round(meters * METERS_TO_FEET);
        if (isValidElevationFt(feet)) {
          return {
            elevationFt: feet,
            source: 'Open-Meteo',
          };
        }
      }
    }
  } catch {
    // Offline or blocked
  } finally {
    omAttempt.cleanup();
  }

  return null;
}
