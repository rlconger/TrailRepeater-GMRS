import React from 'react';
import { Plus, Radio, Settings, Trophy } from 'lucide-react';

interface HeaderBarProps {
  onOpenAddRepeater: () => void;
  onOpenSettings: () => void;
  onOpenLeaderboard: () => void;
  pendingSubmissionCount?: number;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  onOpenAddRepeater,
  onOpenSettings,
  onOpenLeaderboard,
  pendingSubmissionCount = 0,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0E1116]/95">
      <div className="mx-auto flex h-15 sm:h-16 max-w-7xl items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6">
        {/* Brand Logo & Title */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
            <Radio className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
          </div>
          <span className="font-display text-lg sm:text-2xl font-extrabold tracking-tight text-slate-950 dark:text-slate-50 truncate">
            TrailRepeater GMRS
          </span>
        </div>

        {/* Right Actions: Leaderboard Trophy + Prominent "+ Add" + Settings Gear */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            aria-label={
              pendingSubmissionCount > 0
                ? `Community Leaderboard (${pendingSubmissionCount} pending submissions)`
                : 'Open Community Trail Contributors Leaderboard'
            }
            title={
              pendingSubmissionCount > 0
                ? `Community Leaderboard · ${pendingSubmissionCount} pending offline`
                : 'Community Trail Contributors'
            }
            className="relative flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-amber-600 transition-colors hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:border-slate-700/80 dark:bg-[#171B22] dark:text-amber-400 dark:hover:border-amber-500/50 dark:hover:bg-[#1F2530] cursor-pointer"
          >
            <Trophy className="h-5 w-5" aria-hidden="true" />
            {pendingSubmissionCount > 0 && (
              <span className="absolute -right-1 -top-1 inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-amber-600 px-1 font-mono text-[10px] font-bold text-white ring-2 ring-white dark:bg-amber-400 dark:text-slate-950 dark:ring-[#0E1116]">
                {pendingSubmissionCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAddRepeater}
            aria-label="Add a single repeater"
            title="Add Single Repeater"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-slate-950 px-3 sm:px-3.5 text-xs sm:text-sm font-bold text-white shadow-xs transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0 stroke-[2.5]" aria-hidden="true" />
            <span>Add</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings and Data"
            title="Settings & Data"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 dark:border-slate-700/80 dark:bg-[#171B22] dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-[#1F2530] dark:hover:text-white cursor-pointer"
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
};
