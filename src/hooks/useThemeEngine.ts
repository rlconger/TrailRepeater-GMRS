import { useEffect, useState } from 'react';
import type { ResolvedTheme, ThemeMode } from '../types/repeater';

function resolveByClock(): ResolvedTheme {
  const hour = new Date().getHours();
  // Day: 6:00 AM through 6:59 PM; Night: 7:00 PM through 5:59 AM
  return hour >= 6 && hour < 19 ? 'day' : 'night';
}

export function useThemeEngine(mode: ThemeMode) {
  const [autoResolved, setAutoResolved] = useState<ResolvedTheme>(() => resolveByClock());
  const [ambientSource, setAmbientSource] = useState<'clock' | 'sensor'>('clock');

  useEffect(() => {
    if (mode !== 'auto') return;

    const updateClock = () => {
      if (ambientSource === 'clock') {
        setAutoResolved(resolveByClock());
      }
    };

    updateClock();
    const timer = window.setInterval(updateClock, 60_000);

    // Optional AmbientLightSensor support where available in Chromium mobile
    let sensor: { start?: () => void; stop?: () => void; illuminance?: number; onreading?: () => void } | null = null;
    try {
      const win = window as unknown as {
        AmbientLightSensor?: new () => {
          start: () => void;
          stop: () => void;
          illuminance?: number;
          onreading?: () => void;
        };
      };
      if (typeof win.AmbientLightSensor === 'function') {
        sensor = new win.AmbientLightSensor();
        sensor.onreading = () => {
          if (typeof sensor?.illuminance === 'number') {
            setAmbientSource('sensor');
            setAutoResolved(sensor.illuminance < 25 ? 'night' : 'day');
          }
        };
        sensor.start?.();
      }
    } catch {
      // Fallback smoothly to clock-based Auto switching
    }

    return () => {
      window.clearInterval(timer);
      try {
        sensor?.stop?.();
      } catch {
        // ignore
      }
    };
  }, [mode, ambientSource]);

  const resolvedTheme: ResolvedTheme = mode === 'auto' ? autoResolved : mode;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'night') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedTheme === 'night' ? '#0B0D10' : '#F4F5F7');
    }
  }, [resolvedTheme]);

  return {
    resolvedTheme,
    ambientSource,
  };
}
