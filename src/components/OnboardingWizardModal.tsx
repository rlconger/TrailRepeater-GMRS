import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Car,
  Check,
  Compass,
  Crosshair,
  Footprints,
  HelpCircle,
  Radio,
  SignalHigh,
  Sparkles,
  Truck,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import type { ChannelLabelMode, RigActivityMode } from '../types/repeater';
import { RIG_ACTIVITY_OPTIONS } from '../utils/radioTranslator';

const ONBOARDING_STORAGE_KEY = 'hasCompletedOnboarding';

export function loadHasCompletedOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveHasCompletedOnboarding(completed: boolean): void {
  try {
    localStorage.setItem(ONBOARDING_STORAGE_KEY, completed ? 'true' : 'false');
  } catch {
    // Ignore private-mode storage errors
  }
}

interface OnboardingWizardModalProps {
  isOpen: boolean;
  initialChannelLabelMode: ChannelLabelMode;
  initialRigActivityMode: RigActivityMode;
  initialContributorHandle: string;
  onComplete: (result: {
    channelLabelMode: ChannelLabelMode;
    rigActivityMode: RigActivityMode;
    contributorHandle: string;
    enableLiveGps: boolean;
  }) => void;
  onSkip: (result: {
    channelLabelMode: ChannelLabelMode;
    rigActivityMode: RigActivityMode;
    contributorHandle: string;
  }) => void;
}

interface RadioLabelCardOption {
  id: ChannelLabelMode;
  title: string;
  radios: string;
  sampleBadge: string;
  recommended?: boolean;
}

const RADIO_LABEL_CARDS: RadioLabelCardOption[] = [
  {
    id: 'rptr-15-22',
    title: 'RPTR 15–22',
    radios: 'BTECH GMRS-PRO, Rugged Radios, Midland',
    sampleBadge: 'RPTR 20',
  },
  {
    id: 'ch-23-30',
    title: 'CH 23–30',
    radios: 'Baofeng UV-5G / UV-9G series',
    sampleBadge: 'CH 28',
  },
  {
    id: 'both',
    title: 'Show Both (15/23 – 22/30)',
    radios: 'Recommended if riding with mixed radios',
    sampleBadge: 'RPTR 20 / CH 28',
    recommended: true,
  },
];

const RIG_ORDER: RigActivityMode[] = ['jeep', 'moto', 'utv', 'overland', 'hiking', 'mobile'];

function renderRigIcon(mode: RigActivityMode, className = 'h-5 w-5 shrink-0') {
  switch (mode) {
    case 'jeep':
      return <Car className={className} aria-hidden="true" />;
    case 'moto':
      return <Bike className={className} aria-hidden="true" />;
    case 'utv':
      return <Compass className={className} aria-hidden="true" />;
    case 'overland':
      return <Truck className={className} aria-hidden="true" />;
    case 'hiking':
      return <Footprints className={className} aria-hidden="true" />;
    default:
      return <Radio className={className} aria-hidden="true" />;
  }
}

export const OnboardingWizardModal: React.FC<OnboardingWizardModalProps> = ({
  isOpen,
  initialChannelLabelMode,
  initialRigActivityMode,
  initialContributorHandle,
  onComplete,
  onSkip,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [channelLabelMode, setChannelLabelMode] = useState<ChannelLabelMode>(
    initialChannelLabelMode
  );
  const [rigActivityMode, setRigActivityMode] = useState<RigActivityMode>(
    initialRigActivityMode
  );
  const [handleInput, setHandleInput] = useState<string>(initialContributorHandle);

  // Sync draft state and reset to Step 1 every time the wizard opens
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setChannelLabelMode(initialChannelLabelMode);
      setRigActivityMode(initialRigActivityMode);
      setHandleInput(initialContributorHandle);
    }
  }, [isOpen, initialChannelLabelMode, initialRigActivityMode, initialContributorHandle]);

  if (!isOpen) return null;

  const orderedRigOptions = RIG_ORDER.map(
    (id) => RIG_ACTIVITY_OPTIONS.find((opt) => opt.id === id)!
  ).filter(Boolean);

  const handleFinish = (enableLiveGps: boolean) => {
    saveHasCompletedOnboarding(true);
    onComplete({
      channelLabelMode,
      rigActivityMode,
      contributorHandle: handleInput.trim(),
      enableLiveGps,
    });
  };

  const handleSkipNow = () => {
    saveHasCompletedOnboarding(true);
    onSkip({
      channelLabelMode,
      rigActivityMode,
      contributorHandle: handleInput.trim(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-[580] flex items-center justify-center bg-slate-950/75 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-wizard-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#14181F]">
        {/* Header + 3-Step Progress Bar */}
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shadow-xs">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Step {step} of 3
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Welcome &amp; Quick Setup
                  </span>
                </div>
                <h2
                  id="onboarding-wizard-title"
                  className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-slate-50"
                >
                  {step === 1
                    ? 'Choose Your Radio & Channel Labeling'
                    : step === 2
                      ? 'Choose Your Rig & Trail Handle'
                      : 'Quick Trail Tips & Live GPS'}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSkipNow}
              aria-label="Skip and close setup wizard"
              className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* 3-Segment Step Bar */}
          <div className="mt-3.5 grid grid-cols-3 gap-2" aria-hidden="true">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-colors ${
                  idx <= step
                    ? 'bg-amber-500 dark:bg-amber-400'
                    : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Scrollable Step Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 sm:py-5">
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                GMRS radios number the 8 repeater channels in two different ways depending on the
                brand. Pick the style that matches your radio so TrailRepeater translates every
                repeater card for you automatically:
              </p>

              <div
                role="radiogroup"
                aria-label="Choose your radio channel labeling"
                className="space-y-2.5"
              >
                {RADIO_LABEL_CARDS.map((card) => {
                  const selected = channelLabelMode === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setChannelLabelMode(card.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl border-2 p-4 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                        selected
                          ? 'border-amber-500 bg-amber-50/90 dark:border-amber-400 dark:bg-amber-500/15'
                          : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-[#1B212C] dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-slate-50">
                            {card.title}
                          </span>
                          {card.recommended && (
                            <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                              Recommended
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                          {card.radios}
                        </p>
                        <span className="mt-2 inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800 dark:border-slate-700 dark:bg-[#0F1319] dark:text-amber-300">
                          Card preview: {card.sampleBadge}
                        </span>
                      </div>

                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                          selected
                            ? 'border-amber-600 bg-amber-500 text-slate-950 dark:border-amber-400 dark:bg-amber-400'
                            : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-transparent'
                        }`}
                      >
                        {selected && <Check className="h-4 w-4 stroke-[3]" aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              {/* Rig / Activity Selector */}
              <div className="space-y-2.5">
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  Pick your main rig or trail activity to customize your simplex readout labels (you
                  can change this anytime in Settings):
                </p>

                <div
                  role="radiogroup"
                  aria-label="Choose your rig or activity"
                  className="grid grid-cols-2 gap-2.5 sm:grid-cols-3"
                >
                  {orderedRigOptions.map((opt) => {
                    const selected = rigActivityMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setRigActivityMode(opt.id)}
                        className={`flex min-h-[88px] flex-col items-start justify-between rounded-xl border-2 p-3 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-500 ${
                          selected
                            ? 'border-sky-500 bg-sky-50/90 dark:border-sky-400 dark:bg-sky-500/15'
                            : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100/70 dark:border-slate-800 dark:bg-[#1B212C] dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span
                            className={
                              selected
                                ? 'text-sky-700 dark:text-sky-300'
                                : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {renderRigIcon(opt.id)}
                          </span>
                          {selected && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-600 text-white dark:bg-sky-400 dark:text-slate-950">
                              <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                        <div className="mt-2 min-w-0 w-full">
                          <div className="text-xs sm:text-sm font-bold text-slate-950 dark:text-slate-50 leading-tight">
                            {opt.label}
                          </div>
                          <div className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate">
                            {opt.directLabel}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Callsign / Trail Handle */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-[#0F1319]">
                <label
                  htmlFor="onboarding-handle-input"
                  className="flex items-center gap-1.5 text-sm font-bold text-slate-950 dark:text-slate-100"
                >
                  <User className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>Callsign or Trail Handle</span>
                  <span className="ml-1 rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                    Optional
                  </span>
                </label>
                <input
                  id="onboarding-handle-input"
                  type="text"
                  maxLength={32}
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder='e.g. "WRXX123" or "TrailLeader"'
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-950 placeholder:font-normal placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/25 dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-50"
                />
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Used for the Community Leaderboard when you log or verify repeaters. You can skip
                  this now or add/edit it anytime later.
                </p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3.5">
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                You&apos;re all set! Here are 3 quick things to know before you hit the trail:
              </p>

              {/* 3-Bullet Beginner Cheat Sheet */}
              <ol className="space-y-2.5">
                <li className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/75 p-3.5 dark:border-emerald-500/35 dark:bg-emerald-950/25">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950">
                    <SignalHigh className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                      1. In Range Only
                    </h3>
                    <p className="mt-0.5 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      The list automatically filters to repeaters within your UHF radio horizon so
                      you only see towers you can actually hit from your current spot.
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/75 p-3.5 dark:border-amber-500/35 dark:bg-amber-950/25">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
                    <HelpCircle className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                      2. Tap Any Badge (?)
                    </h3>
                    <p className="mt-0.5 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      Tap{' '}
                      <span className="font-semibold text-slate-950 dark:text-amber-300">
                        Standard Pair
                      </span>
                      ,{' '}
                      <span className="font-semibold text-slate-950 dark:text-amber-300">
                        Strong LOS
                      </span>
                      , or{' '}
                      <span className="font-semibold text-slate-950 dark:text-amber-300">
                        RX Only
                      </span>{' '}
                      anytime for plain-English radio help — 100% offline.
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50/75 p-3.5 dark:border-sky-500/35 dark:bg-sky-950/25">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950">
                    <WifiOff className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-950 dark:text-slate-50">
                      3. 100% Offline Ready
                    </h3>
                    <p className="mt-0.5 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                      Install to your Home Screen and cache topo map tiles on Wi-Fi in{' '}
                      <strong className="font-semibold">Map View</strong> before leaving pavement.
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="border-t border-slate-200 bg-slate-50/90 px-5 py-3.5 dark:border-slate-800 dark:bg-[#0E1116]">
          {step === 1 && (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleSkipNow}
                className="text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer px-2 py-2"
              >
                Skip for Now
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
              >
                <span>Next: Rig &amp; Handle</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}

          {step === 2 && (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936] cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
              >
                <span>Next: Trail Tips</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => handleFinish(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm sm:text-base font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
              >
                <Crosshair className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Enable Live GPS &amp; Start</span>
              </button>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleFinish(false)}
                  className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 py-1 text-xs sm:text-sm font-semibold text-slate-600 underline decoration-slate-400 underline-offset-2 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  Skip for Now
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
