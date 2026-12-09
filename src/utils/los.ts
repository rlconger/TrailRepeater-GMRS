export type LosStatus = 'strong' | 'fringe' | 'blocked';

export interface LosEstimate {
  status: LosStatus;
  label: string;
  elevationAdvantageFt: number; // repeaterElev - userElev
  horizonMiles: number;
  hint: string;
}

/**
 * Estimates UHF GMRS line-of-sight viability using:
 *   horizonMiles = 1.41 * (sqrt(userHeightFt) + sqrt(repeaterHeightFt))
 * Heights are computed relative to the lower local elevation plane (with standard
 * mobile/handheld and repeater tower clearance minimums) so valley-to-peak and
 * ridge-to-valley geometries yield realistic UHF radio horizons.
 */
export function calculateLosEstimate(
  distanceMiles: number,
  repeaterElevationFt: number,
  userElevationFt: number
): LosEstimate {
  const elevationAdvantageFt = Math.round(repeaterElevationFt - userElevationFt);
  const basePlaneFt = Math.min(userElevationFt, repeaterElevationFt);

  const userHeightFt = Math.max(15, userElevationFt - basePlaneFt);
  const repeaterHeightFt = Math.max(60, repeaterElevationFt - basePlaneFt);

  const horizonMiles = Number(
    (1.41 * (Math.sqrt(userHeightFt) + Math.sqrt(repeaterHeightFt))).toFixed(1)
  );

  if (distanceMiles > horizonMiles) {
    return {
      status: 'blocked',
      label: 'Likely Blocked / Out of Range',
      elevationAdvantageFt,
      horizonMiles,
      hint: `Exceeds ~${Math.round(horizonMiles)} mi UHF horizon`,
    };
  }

  const nearHorizonEdge = distanceMiles > horizonMiles * 0.65;
  const lowAdvantage = elevationAdvantageFt < 300 && distanceMiles > 12;

  if (nearHorizonEdge || lowAdvantage) {
    return {
      status: 'fringe',
      label: 'Check Terrain / Fringe',
      elevationAdvantageFt,
      horizonMiles,
      hint: 'Check Map View for blocking ridges',
    };
  }

  return {
    status: 'strong',
    label: 'Strong Line-of-Sight',
    elevationAdvantageFt,
    horizonMiles,
    hint: `Well within ~${Math.round(horizonMiles)} mi horizon`,
  };
}

export function formatElevationAdvantage(advantageFt: number): string {
  const abs = Math.abs(Math.round(advantageFt)).toLocaleString();
  if (advantageFt > 25) return `+${abs} ft above you`;
  if (advantageFt < -25) return `-${abs} ft below you`;
  return 'Level with you';
}

export type EstimatedRangeStatus = 'inside' | 'edge' | 'outside';

export function formatRangeMiles(miles: number): string {
  return Number.isInteger(miles) ? String(miles) : miles.toFixed(1).replace(/\.0$/, '');
}

export function getEstimatedRangeStatus(
  distanceMiles: number,
  estimatedRangeMiles: number
): EstimatedRangeStatus {
  if (distanceMiles > estimatedRangeMiles) return 'outside';
  if (distanceMiles > estimatedRangeMiles * 0.85) return 'edge';
  return 'inside';
}

/**
 * Determines whether a repeater or trail channel is considered "In Range":
 * - Mobile / Trail channels stay visible (no fixed GPS required)
 * - Non-GMRS listen-only monitor channels without fixed GPS stay visible
 * - If the repeater has an explicit `estimatedRangeMiles` (> 0):
 *     the user MUST be within `estimatedRangeMiles` (so a closer 10-mi repeater at 15 mi
 *     is properly treated as out of range, while a further 34.8-mi repeater at 25 mi is in range).
 * - Otherwise, fixed GPS repeaters must be within `maxRangeMiles` (default 60 mi)
 *   AND not flagged as "Likely Blocked / Out of Range" (exceeding UHF radio horizon).
 */
export function isSiteInRange(
  site: {
    isMobileChannel?: boolean;
    isRxOnly?: boolean;
    hasCoordinates: boolean;
    distanceMiles: number | null;
    los: LosEstimate | null;
    estimatedRangeMiles?: number | null;
  },
  isGmrs462Channel: boolean,
  maxRangeMiles: number
): boolean {
  if (site.isMobileChannel) return true;
  if (site.isRxOnly && !isGmrs462Channel && !site.hasCoordinates) return true;
  if (!site.hasCoordinates || site.distanceMiles === null) return false;

  const hasEstRange =
    typeof site.estimatedRangeMiles === 'number' &&
    Number.isFinite(site.estimatedRangeMiles) &&
    site.estimatedRangeMiles > 0;

  if (hasEstRange) {
    return site.distanceMiles <= site.estimatedRangeMiles!;
  }

  if (site.los && site.los.status === 'blocked') return false;
  return site.distanceMiles <= maxRangeMiles;
}

