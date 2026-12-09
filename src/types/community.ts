import type { Repeater, ToneType } from './repeater';

export type SubmissionKind = 'new-repeater' | 'gps-fix';

export type SubmissionAccessStatus = 'open' | 'rx-only';

export type SubmissionSyncStatus = 'queued-offline' | 'pending-sync' | 'synced';

export interface CommunitySubmission {
  id: string;
  kind: SubmissionKind;
  contributorDeviceId: string;
  contributorHandle: string;
  callsign?: string;
  repeaterName: string;
  stateRegion: string;
  outputFreq: number;
  offset: number;
  txTone: string;
  txToneType: ToneType;
  rxTone: string;
  rxToneType: ToneType;
  latitude: number | null;
  longitude: number | null;
  elevationFt: number | null;
  estimatedRangeMiles?: number | null;
  accessStatus: SubmissionAccessStatus;
  status?: 'active' | 'pending';
  notes?: string;
  createdAt: string; // ISO-8601 timestamp
  syncStatus: SubmissionSyncStatus;
}

export interface SubmissionDraftPrefill {
  kind: SubmissionKind;
  callsign?: string;
  repeaterName?: string;
  stateRegion?: string;
  outputFreq?: number;
  offset?: number;
  txTone?: string;
  txToneType?: ToneType;
  rxTone?: string;
  rxToneType?: ToneType;
  latitude?: number | null;
  longitude?: number | null;
  elevationFt?: number | null;
  estimatedRangeMiles?: number | null;
  accessStatus?: SubmissionAccessStatus;
  notes?: string;
}

export interface RawLeaderboardRow {
  handle: string;
  primary_region: string | null;
  total_submissions: number;
}

export interface LeaderboardEntry {
  id: string;
  rank: number;
  handle: string;
  primaryRegion: string;
  totalSubmissions: number;
  isCurrentUser?: boolean;
}

export interface CommunitySubmitResult {
  submission: CommunitySubmission;
  syncedToSupabase: boolean;
  errorMessage?: string;
}

export interface OutboxSyncResult {
  syncedCount: number;
  remainingCount: number;
  errorMessage?: string;
}

export type DuplicateMatchType = 'physical-rf' | 'fuzzy-name';

export interface DuplicateMatchCandidate {
  repeater: Repeater;
  matchType: DuplicateMatchType;
  distanceMiles: number | null;
  editDistance: number | null;
  reason: string;
}

export interface VerifyRepeaterResult {
  ok: boolean;
  source: 'supabase-rpc' | 'local';
  verifiedCount?: number;
  errorMessage?: string;
}
