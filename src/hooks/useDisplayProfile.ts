import { useEffect, useState } from 'react';

export type DisplayClass = 'handheld' | 'tablet' | 'console' | 'wall';

export interface DisplayProfile {
  width: number;
  height: number;
  dpr: number;
  touch: boolean;
  reducedMotion: boolean;
  lowHeight: boolean;
  displayClass: DisplayClass;
  compact: boolean;
}

function measureDisplayProfile(): DisplayProfile {
  if (typeof window === 'undefined') {
    return {
      width: 1440,
      height: 900,
      dpr: 1,
      touch: false,
      reducedMotion: false,
      lowHeight: false,
      displayClass: 'console',
      compact: false,
    };
  }

  const matches = (query: string) =>
    typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false;

  const width = window.innerWidth;
  const height = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  const touch = matches('(pointer: coarse)');
  const reducedMotion = matches('(prefers-reduced-motion: reduce)');
  const lowHeight = height < 680;
  const displayClass: DisplayClass =
    width < 768
      ? 'handheld'
      : width < 1120
        ? 'tablet'
        : width >= 1920 && height >= 980
          ? 'wall'
          : 'console';

  return {
    width,
    height,
    dpr,
    touch,
    reducedMotion,
    lowHeight,
    displayClass,
    compact: displayClass === 'handheld' || lowHeight,
  };
}

export function useDisplayProfile(forceCompact = false): DisplayProfile {
  const [profile, setProfile] = useState<DisplayProfile>(() => measureDisplayProfile());

  useEffect(() => {
    const sync = () => setProfile(measureDisplayProfile());
    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
    };
  }, []);

  if (forceCompact && !profile.compact) {
    return { ...profile, compact: true };
  }
  return profile;
}
