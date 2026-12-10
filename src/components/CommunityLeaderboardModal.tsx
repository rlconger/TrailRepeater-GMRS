import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  CloudOff,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  PlusCircle,
  RefreshCw,
  Trash2,
  Trophy,
  UploadCloud,
  User,
  X,
} from 'lucide-react';
import type { CommunitySubmission, LeaderboardEntry } from '../types/community';
import {
  buildGitHubIssueHref,
  buildSubmissionMailtoHref,
  formatSubmissionPayload,
} from '../utils/communityService';

interface CommunityLeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  contributorHandle: string;
  onSaveContributorHandle: (handle: string) => void;
  leaderboardEntries: LeaderboardEntry[];
  leaderboardLoading: boolean;
  leaderboardFromCache: boolean;
  onRefreshLeaderboard: () => void;
  pendingSubmissions: CommunitySubmission[];
  submittedHistory: CommunitySubmission[];
  syncingOutbox: boolean;
  outboxSyncError: string | null;
  outboxSyncSuccess: string | null;
  onSyncPendingNow: () => void;
  onOpenNewSubmission: () => void;
  onClearPendingSubmission: (id: string) => void;
  onClearAllPendingSubmissions?: () => void;
}

export const CommunityLeaderboardModal: React.FC<CommunityLeaderboardModalProps> = ({
  isOpen,
  onClose,
  contributorHandle,
  onSaveContributorHandle,
  leaderboardEntries,
  leaderboardLoading,
  leaderboardFromCache,
  onRefreshLeaderboard,
  pendingSubmissions,
  submittedHistory,
  syncingOutbox,
  outboxSyncError,
  outboxSyncSuccess,
  onSyncPendingNow,
  onOpenNewSubmission,
  onClearPendingSubmission,
  onClearAllPendingSubmissions,
}) => {
  const [editingHandle, setEditingHandle] = useState(false);
  const [handleInput, setHandleInput] = useState(contributorHandle);
  const [copiedQueue, setCopiedQueue] = useState(false);

  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

  const allLocalSubmissions = useMemo(() => {
    const map = new Map<string, CommunitySubmission>();
    for (const s of [...submittedHistory, ...pendingSubmissions]) {
      map.set(s.id, s);
    }
    return Array.from(map.values());
  }, [pendingSubmissions, submittedHistory]);

  const currentUserBoardEntry = useMemo(
    () => leaderboardEntries.find((entry) => entry.isCurrentUser) ?? null,
    [leaderboardEntries]
  );

  if (!isOpen) return null;

  const displayPoints = currentUserBoardEntry
    ? currentUserBoardEntry.totalSubmissions
    : allLocalSubmissions.length;

  const handleSaveHandleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveContributorHandle(handleInput.trim());
    setEditingHandle(false);
  };

  const handleCopyAllPending = async () => {
    if (pendingSubmissions.length === 0) return;
    try {
      await navigator.clipboard.writeText(formatSubmissionPayload(pendingSubmissions));
      setCopiedQueue(true);
      window.setTimeout(() => setCopiedQueue(false), 2400);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leaderboard-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-700 dark:bg-[#14181F]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <Trophy
              className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2
                id="leaderboard-modal-title"
                className="text-base font-bold text-slate-950 dark:text-slate-50 truncate"
              >
                Community Trail Contributors
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Live leaderboard · Cached offline automatically
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Community Leaderboard"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Current User Profile Card */}
          <section
            aria-label="Your Contributor Profile"
            className="rounded-2xl border border-amber-200/90 bg-amber-50/70 p-4 dark:border-amber-500/35 dark:bg-amber-950/20"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300">
                  <User className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-900/75 dark:text-amber-300/80">
                    Your Contributor Handle / Callsign
                  </div>
                  {editingHandle ? (
                    <form
                      onSubmit={handleSaveHandleSubmit}
                      className="mt-1 flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={handleInput}
                        onChange={(e) => setHandleInput(e.target.value)}
                        placeholder="e.g. WRKP550"
                        autoFocus
                        className="h-8 w-44 rounded-lg border border-amber-500 bg-white px-2.5 font-mono text-xs font-bold text-slate-950 focus:outline-none dark:bg-[#0E1116] dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        className="h-8 rounded-lg bg-amber-600 px-2.5 text-xs font-bold text-white hover:bg-amber-700 cursor-pointer"
                      >
                        Save
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm sm:text-base font-bold text-slate-950 dark:text-slate-50 truncate">
                        {contributorHandle || 'Not set yet'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setHandleInput(contributorHandle);
                          setEditingHandle(true);
                        }}
                        className="text-xs font-semibold text-amber-700 underline hover:text-amber-900 dark:text-amber-400 cursor-pointer"
                      >
                        {contributorHandle ? 'Edit' : 'Set Callsign'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-mono text-lg font-extrabold tabular-nums leading-none text-slate-950 dark:text-amber-300">
                    {displayPoints}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    {currentUserBoardEntry
                      ? `Rank #${currentUserBoardEntry.rank}`
                      : pendingSubmissions.length > 0
                        ? `${pendingSubmissions.length} queued offline`
                        : 'submissions'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenNewSubmission();
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 whitespace-nowrap cursor-pointer"
                >
                  <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Submit Repeater</span>
                </button>
              </div>
            </div>
          </section>

          {outboxSyncSuccess && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900 dark:border-emerald-500/45 dark:bg-emerald-950/35 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{outboxSyncSuccess}</span>
            </div>
          )}

          {/* Pending Offline Outbox Queue (if any) */}
          {pendingSubmissions.length > 0 && (
            <section
              aria-label="Pending offline submissions"
              className="rounded-2xl border border-amber-300 bg-white p-4 space-y-3 dark:border-amber-500/45 dark:bg-[#10141B]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CloudOff
                    className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <span className="text-xs sm:text-sm font-bold text-slate-950 dark:text-slate-100">
                    {pendingSubmissions.length} Pending — Ready to sync
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onSyncPendingNow}
                    disabled={syncingOutbox}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  >
                    {syncingOutbox ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        <span>Syncing...</span>
                      </>
                    ) : (
                      <>
                        <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sync Now</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyAllPending}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 cursor-pointer"
                  >
                    {copiedQueue ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Payload</span>
                      </>
                    )}
                  </button>
                  <a
                    href={buildSubmissionMailtoHref(pendingSubmissions)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Email</span>
                  </a>
                  <a
                    href={buildGitHubIssueHref(pendingSubmissions)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>GitHub</span>
                  </a>
                  {onClearAllPendingSubmissions && (
                    <button
                      type="button"
                      onClick={onClearAllPendingSubmissions}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/35 dark:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear Queue</span>
                    </button>
                  )}
                </div>
              </div>

              {outboxSyncError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-800 dark:border-red-500/45 dark:bg-red-950/45 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div className="min-w-0 break-words">
                    <div className="font-bold">Supabase Sync Error:</div>
                    <div className="mt-0.5 font-mono text-[11px] font-normal leading-relaxed">
                      {outboxSyncError}
                    </div>
                  </div>
                </div>
              )}

              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {pendingSubmissions.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {item.repeaterName}
                      </span>{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        ({item.stateRegion}) · {item.outputFreq.toFixed(4)} MHz ·{' '}
                        {item.kind === 'gps-fix' ? 'GPS Fix' : 'New Repeater'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onClearPendingSubmission(item.id)}
                      title="Remove from outbox"
                      aria-label={`Remove ${item.repeaterName} from outbox`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Top Trail Contributors Table */}
          <section aria-labelledby="top-contributors-heading" className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="top-contributors-heading"
                className="flex items-center gap-1.5 text-sm font-bold text-slate-950 dark:text-slate-100"
              >
                <Award className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>Top Trail Contributors</span>
              </h3>

              <div className="flex items-center gap-2">
                {leaderboardFromCache && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    Offline Cache
                  </span>
                )}
                {isOnline && (
                  <button
                    type="button"
                    onClick={onRefreshLeaderboard}
                    disabled={leaderboardLoading}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${leaderboardLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Refresh</span>
                  </button>
                )}
              </div>
            </div>

            {leaderboardLoading && leaderboardEntries.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-[#10141B] dark:text-slate-400">
                Loading live contributor leaderboard...
              </div>
            ) : leaderboardEntries.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-8 text-center space-y-2 dark:border-slate-800 dark:bg-[#10141B]">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Be the first contributor on the leaderboard
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
                  Submit a verified GMRS repeater or GPS coordinate fix to claim the #1 spot across
                  all TrailRepeater GMRS riders.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-[#10141B] dark:text-slate-400">
                      <th className="px-3 py-2.5 w-14">Rank</th>
                      <th className="px-3 py-2.5">Callsign / Handle</th>
                      <th className="px-3 py-2.5">Region</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Submissions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                    {leaderboardEntries.map((row) => (
                      <tr
                        key={row.id}
                        className={
                          row.isCurrentUser
                            ? 'bg-amber-50/80 dark:bg-amber-500/15'
                            : 'bg-white dark:bg-[#14181F]'
                        }
                      >
                        <td className="px-3 py-2.5 font-mono font-bold tabular-nums text-slate-700 dark:text-slate-300">
                          #{row.rank}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-950 dark:text-slate-100">
                              {row.handle}
                            </span>
                            {row.isCurrentUser && (
                              <span className="rounded-md bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-amber-400 dark:text-slate-950">
                                You
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">
                          {row.primaryRegion}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums whitespace-nowrap text-slate-950 dark:text-amber-300">
                          {row.totalSubmissions}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            No login required · Saves offline and syncs automatically with signal.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl bg-slate-900 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800 dark:bg-slate-700 dark:text-white dark:hover:bg-slate-600 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
