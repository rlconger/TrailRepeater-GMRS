import type { LosEstimate } from '../utils/los';

export type ToneType = 'CTCSS' | 'DCS' | 'CSQ';

export type AccessType = 'Open' | 'Closed';

export type ChannelLabelMode = 'both' | 'rptr-15-22' | 'ch-23-30';

export type ChannelTypeFilter = 'all' | 'repeaters' | 'mobile' | 'rx-only';

export type RigActivityMode = 'mobile' | 'jeep' | 'moto' | 'utv' | 'overland' | 'hiking';

export type ThemeMode = 'auto' | 'day' | 'night';

export type ResolvedTheme = 'day' | 'night';

export type RegionalPackId = 'southwest' | 'california' | 'mountain-west' | 'pacific-nw';

export interface Repeater {
  id: string;
  callsign: string;
  siteName: string;
  region: string;
  outputFreq: number; // MHz, e.g., 462.725
  offset: number; // MHz, standard GMRS is +5.0 (0 for simplex/mobile/rx-only)
  txTone: string; // e.g., "141.3", "071", "None"
  txToneType: ToneType;
  rxTone: string; // e.g., "141.3", "071", "None"
  rxToneType: ToneType;
  dtcsPolarity?: string; // e.g., "NN", "NR", "RN", "RR"
  latitude: number | null;
  longitude: number | null;
  elevationFt: number | null;
  hasCoordinates: boolean;
  isMobileChannel?: boolean; // True for custom Mobile / Simplex trail channels (no fixed GPS required)
  isRxOnly?: boolean; // True for Receive-Only / Monitor-Only channels (Duplex=off or non-GMRS bands)
  access: AccessType;
  notes: string;
  source: 'starter' | 'imported' | 'community';
  communityId?: string; // Raw Supabase community_repeaters row ID for RPC verification
  verifiedCount?: number; // Number of on-air verifications by riders
  packId?: RegionalPackId; // Built-in Western US starter pack identifier
  memoryChannel?: number; // Exact CHIRP programmed memory slot (e.g. 106)
  coordsAutoMatched?: boolean; // True when coordinates came from corridor dictionary
  estimatedRangeMiles?: number | null; // Optional user/known estimated coverage radius in miles (e.g. 10 or 34.8)
  isInactive?: boolean; // Admin-marked inactive (hidden from riders until reactivated)
  inactiveReason?: string | null; // Optional admin note (e.g. "Removed from myGMRS / RepeaterBook")
  inactiveUpdatedAt?: string | null;
  hasAdminOverride?: boolean; // True when live admin overrides from Supabase are applied
}

export interface LocationPreset {
  id: string;
  label: string;
  shortLabel: string;
  state: string;
  latitude: number;
  longitude: number;
  elevationFt: number;
  corridorNote: string;
}

export interface UserCoordinates {
  latitude: number;
  longitude: number;
  altitudeFt: number | null;
  accuracyMeters?: number;
  source: 'gps' | 'simulated';
  label: string;
  updatedAt: number;
}

export interface RepeaterWithDistance extends Repeater {
  distanceMiles: number | null;
  bearingDeg: number | null;
  cardinal: string | null;
  standardChannelNumber: number | null; // 1..7 or 15..22
  bankChannelNumber: number | null; // 23..30 (repeater channels)
  isStandardPair: boolean;
  los: LosEstimate | null;
  isInRange?: boolean;
  isWithinEstimatedRange?: boolean | null; // true = inside ~range, false = outside ~range, null = no ~range set
}

export interface ChannelSetupGroup {
  groupKey: string;
  outputFreq: number;
  offset: number;
  txTone: string;
  txToneType: ToneType;
  rxTone: string;
  rxToneType: ToneType;
  dtcsPolarity?: string;
  standardChannelNumber: number | null;
  bankChannelNumber: number | null;
  isStandardPair: boolean;
  closestDistanceMiles: number | null;
  sites: RepeaterWithDistance[];
  outOfRangeSites?: RepeaterWithDistance[];
  hasClosedOnly: boolean;
  allMissingGps: boolean;
  hasAnyMissingGps: boolean;
  allMobileChannels: boolean;
  hasMobileChannels: boolean;
  allRxOnly: boolean;
  hasRxOnly: boolean;
  isNoaaWeather?: boolean;
  importedMemoryChannels: number[];
}
