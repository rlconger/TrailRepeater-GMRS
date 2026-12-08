import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Hash,
  Lightbulb,
  Mountain,
  Radio,
  ShieldAlert,
  SignalHigh,
  Sliders,
  Volume2,
  Waves,
  X,
} from 'lucide-react';
import {
  GMRS_GLOSSARY,
  getGmrsTerm,
  type GlossaryBadgeIcon,
  type GlossaryBadgeTone,
  type GmrsGlossaryTerm,
  type GmrsTermId,
} from '../data/gmrsGlossary';

interface GmrsGlossaryModalProps {
  activeTermId: GmrsTermId | null;
  onSelectTerm: (termId: GmrsTermId) => void;
  onClose: () => void;
}

function getBadgeStyleClasses(tone: GlossaryBadgeTone): string {
  switch (tone) {
    case 'emerald':
      return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300';
    case 'amber':
      return 'border-amber-400 bg-amber-100/90 text-amber-950 dark:border-amber-500/50 dark:bg-amber-500/20 dark:text-amber-300';
    case 'red':
      return 'border-red-300 bg-red-50 text-red-800 dark:border-red-500/45 dark:bg-red-950/45 dark:text-red-300';
    case 'sky':
      return 'border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-300';
    default:
      return 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200';
  }
}

function renderBadgeIcon(icon: GlossaryBadgeIcon, className = 'h-3.5 w-3.5 shrink-0') {
  switch (icon) {
    case 'check':
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case 'sliders':
      return <Sliders className={className} aria-hidden="true" />;
    case 'signal':
      return <SignalHigh className={className} aria-hidden="true" />;
    case 'mountain':
      return <Mountain className={className} aria-hidden="true" />;
    case 'shield':
      return <ShieldAlert className={className} aria-hidden="true" />;
    case 'radio':
      return <Radio className={className} aria-hidden="true" />;
    case 'volume':
      return <Volume2 className={className} aria-hidden="true" />;
    case 'tone':
      return <Waves className={className} aria-hidden="true" />;
    case 'code':
      return <Hash className={className} aria-hidden="true" />;
  }
}

const TermBadgePreview: React.FC<{ term: GmrsGlossaryTerm }> = ({ term }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold whitespace-nowrap ${getBadgeStyleClasses(
      term.badgeTone
    )}`}
  >
    {renderBadgeIcon(term.badgeIcon)}
    <span>{term.badgeLabel}</span>
  </span>
);

export const GmrsGlossaryModal: React.FC<GmrsGlossaryModalProps> = ({
  activeTermId,
  onSelectTerm,
  onClose,
}) => {
  const [browseAll, setBrowseAll] = useState(false);

  // Reset to single-term view whenever a specific badge is tapped
  useEffect(() => {
    if (activeTermId !== null) {
      setBrowseAll(false);
    }
  }, [activeTermId]);

  // Close on Escape key
  useEffect(() => {
    if (activeTermId === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTermId, onClose]);

  if (activeTermId === null) return null;

  const activeTerm = getGmrsTerm(activeTermId);

  return (
    <div
      className="fixed inset-0 z-[600] flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gmrs-glossary-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#14181F]">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
              <BookOpen className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="gmrs-glossary-title"
                className="font-display text-base sm:text-lg font-bold leading-tight text-slate-950 dark:text-slate-50 truncate"
              >
                {browseAll ? 'All GMRS Quick Guide Terms' : 'GMRS Quick Guide'}
              </h2>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                100% offline beginner radio reference
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close GMRS Quick Guide"
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5 space-y-4">
          {!browseAll ? (
            <>
              {/* Term Title & Badge Preview */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 dark:border-slate-800 dark:bg-[#0F1319]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <TermBadgePreview term={activeTerm} />
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {activeTerm.category}
                  </span>
                </div>
                <h3 className="mt-2.5 font-display text-xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
                  {activeTerm.title}
                </h3>
                <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-amber-300">
                  {activeTerm.summary}
                </p>
              </div>

              {/* Plain-English Explanation */}
              <div className="space-y-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  What This Means in Plain English
                </h4>
                <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                  {activeTerm.plainEnglish}
                </p>
              </div>

              {/* What To Do On Your Radio */}
              <div className="rounded-xl border border-amber-300/90 bg-amber-50/85 p-3.5 dark:border-amber-500/40 dark:bg-amber-950/30">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-900 dark:text-amber-300">
                  <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>What to Do on Your Radio</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed font-medium text-amber-950 dark:text-amber-100">
                  {activeTerm.radioAction}
                </p>
              </div>

              {/* Optional Trail Tip */}
              {activeTerm.trailTip && (
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-[#1B212C]/70 dark:text-slate-300">
                  <Lightbulb
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-bold text-slate-900 dark:text-slate-100">Trail Tip: </span>
                    {activeTerm.trailTip}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setBrowseAll(false)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-300 dark:hover:bg-[#222936] dark:hover:text-white cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Back to {activeTerm.title}</span>
              </button>

              <div className="space-y-2.5">
                {GMRS_GLOSSARY.map((term) => {
                  const isCurrent = term.id === activeTerm.id;
                  return (
                    <div
                      key={term.id}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        isCurrent
                          ? 'border-amber-400 bg-amber-50/50 dark:border-amber-500/60 dark:bg-amber-950/20'
                          : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-[#0F1319]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <TermBadgePreview term={term} />
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTerm(term.id);
                            setBrowseAll(false);
                          }}
                          className="text-xs font-bold text-amber-700 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-300 cursor-pointer"
                        >
                          Focus →
                        </button>
                      </div>
                      <h3 className="mt-2 text-sm font-bold text-slate-950 dark:text-slate-50">
                        {term.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {term.plainEnglish}
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed font-semibold text-slate-900 dark:text-amber-200">
                        On your radio: <span className="font-medium">{term.radioAction}</span>
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/80 px-4 py-3 sm:px-5 dark:border-slate-800 dark:bg-[#0E1116]">
          {!browseAll ? (
            <button
              type="button"
              onClick={() => setBrowseAll(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-800 transition-colors hover:border-amber-400 hover:bg-amber-50 hover:text-amber-950 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:border-amber-500/60 dark:hover:bg-[#222936] cursor-pointer"
            >
              <BookOpen className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Browse All GMRS Terms ({GMRS_GLOSSARY.length})</span>
            </button>
          ) : (
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {GMRS_GLOSSARY.length} GMRS terms · Works offline
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-slate-950 px-4 py-2 text-xs sm:text-sm font-bold text-white transition-colors hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
};
