import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import type { LibertyRuntimeSnapshot } from '../shared/types.ts';

export type AssimilationEventKind = 'xp' | 'sweep' | 'shield' | 'sanctum' | 'combat';

export interface AssimilationEventItem {
  id: string;
  kind: AssimilationEventKind;
  label: string;
  xpAwarded: number;
  multiplier: number;
  shieldDelta: number;
  createdAt: number;
}

export interface DispatchAssimilationInput {
  kind: AssimilationEventKind;
  label: string;
  xpBase: number;
  shieldDelta?: number;
}

interface AssimilationPersistedState {
  totalXp: number;
  audioMuted: boolean;
  hudCollapsed: boolean;
  actionsCompleted: number;
}

const STORAGE_KEY = 'camelot_assimilation_hud_v1';

const RANK_THRESHOLDS: Array<{ minXp: number; level: number; title: string }> = [
  { minXp: 0, level: 1, title: 'Squire' },
  { minXp: 250, level: 2, title: 'Sentinel' },
  { minXp: 650, level: 3, title: 'Vanguard' },
  { minXp: 1300, level: 4, title: 'Paladin' },
  { minXp: 2400, level: 5, title: 'Arch-Knight' },
  { minXp: 4000, level: 6, title: 'Sovereign' },
];

function computeRankInfo(totalXp: number) {
  let current = RANK_THRESHOLDS[0];
  let next: { minXp: number; level: number; title: string } | null = RANK_THRESHOLDS[1];
  for (let i = 0; i < RANK_THRESHOLDS.length; i += 1) {
    if (totalXp >= RANK_THRESHOLDS[i].minXp) {
      current = RANK_THRESHOLDS[i];
      next = RANK_THRESHOLDS[i + 1] ?? null;
    }
  }
  const span = next ? Math.max(1, next.minXp - current.minXp) : 1000;
  const progressPct = next
    ? Math.min(100, Math.round(((totalXp - current.minXp) / span) * 100))
    : 100;
  return {
    level: current.level,
    title: current.title,
    nextTitle: next?.title ?? 'Max Rank',
    nextMinXp: next?.minXp ?? current.minXp,
    progressPct,
  };
}

function loadPersistedState(): AssimilationPersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AssimilationPersistedState>;
      return {
        totalXp: typeof parsed.totalXp === 'number' && parsed.totalXp >= 0 ? parsed.totalXp : 120,
        audioMuted: Boolean(parsed.audioMuted),
        hudCollapsed: Boolean(parsed.hudCollapsed),
        actionsCompleted:
          typeof parsed.actionsCompleted === 'number' && parsed.actionsCompleted >= 0
            ? parsed.actionsCompleted
            : 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    totalXp: 120,
    audioMuted: false,
    hudCollapsed: false,
    actionsCompleted: 0,
  };
}

function playAssimilationCue(kind: AssimilationEventKind, leveledUp: boolean, muted: boolean) {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (
      startHz: number,
      endHz: number,
      durationSec: number,
      type: OscillatorType,
      peakGain: number,
      delaySec = 0,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startHz, now + delaySec);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endHz), now + delaySec + durationSec);
      gain.gain.setValueAtTime(0.0001, now + delaySec);
      gain.gain.linearRampToValueAtTime(peakGain, now + delaySec + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delaySec + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delaySec);
      osc.stop(now + delaySec + durationSec + 0.02);
    };

    if (kind === 'shield') {
      tone(190, 95, 0.16, 'triangle', 0.08);
    } else if (kind === 'sweep') {
      tone(520, 780, 0.11, 'sine', 0.06);
      tone(780, 1040, 0.12, 'sine', 0.05, 0.07);
    } else if (kind === 'combat') {
      tone(340, 620, 0.12, 'triangle', 0.07);
    } else if (kind === 'sanctum') {
      tone(440, 660, 0.13, 'sine', 0.055);
    } else {
      tone(493.88, 659.25, 0.12, 'sine', 0.055);
    }

    if (leveledUp) {
      tone(523.25, 523.25, 0.14, 'triangle', 0.07, 0.08);
      tone(659.25, 783.99, 0.24, 'sine', 0.08, 0.18);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => null);
    }, 650);
  } catch {
    // ignore audio autoplay restrictions
  }
}

interface AssimilationHudContextValue {
  totalXp: number;
  level: number;
  rankTitle: string;
  nextTitle: string;
  nextMinXp: number;
  rankProgressPct: number;
  streakCount: number;
  streakMultiplier: number;
  streakRemainingSec: number;
  shieldIntegrityPct: number;
  actionsCompleted: number;
  audioMuted: boolean;
  hudCollapsed: boolean;
  libertyRuntime: LibertyRuntimeSnapshot | null;
  recentEvents: AssimilationEventItem[];
  dispatchAssimilation: (input: DispatchAssimilationInput) => void;
  setShieldOverride: (nextPct: number) => void;
  toggleAudioMuted: () => void;
  toggleHudCollapsed: () => void;
  resetStreak: () => void;
  refreshLibertyRuntime: () => Promise<void>;
}

const AssimilationHudContext = createContext<AssimilationHudContextValue | null>(null);

export function AssimilationHudProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(() => loadPersistedState(), []);
  const [totalXp, setTotalXp] = useState<number>(initial.totalXp);
  const [audioMuted, setAudioMuted] = useState<boolean>(initial.audioMuted);
  const [hudCollapsed, setHudCollapsed] = useState<boolean>(initial.hudCollapsed);
  const [actionsCompleted, setActionsCompleted] = useState<number>(initial.actionsCompleted);

  const [streakCount, setStreakCount] = useState<number>(0);
  const [streakExpiresAt, setStreakExpiresAt] = useState<number>(0);
  const [streakRemainingSec, setStreakRemainingSec] = useState<number>(0);
  const [shieldIntegrityPct, setShieldIntegrityPct] = useState<number>(98);
  const [libertyRuntime, setLibertyRuntime] = useState<LibertyRuntimeSnapshot | null>(null);
  const [recentEvents, setRecentEvents] = useState<AssimilationEventItem[]>([]);

  const totalXpRef = useRef(totalXp);
  totalXpRef.current = totalXp;
  const mutedRef = useRef(audioMuted);
  mutedRef.current = audioMuted;
  const streakCountRef = useRef(streakCount);
  streakCountRef.current = streakCount;
  const streakExpiresRef = useRef(streakExpiresAt);
  streakExpiresRef.current = streakExpiresAt;

  // Persist user progress cleanly in localStorage
  useEffect(() => {
    try {
      const payload: AssimilationPersistedState = {
        totalXp,
        audioMuted,
        hudCollapsed,
        actionsCompleted,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [totalXp, audioMuted, hudCollapsed, actionsCompleted]);

  // Streak decay countdown timer
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (streakExpiresRef.current > now) {
        setStreakRemainingSec(Math.ceil((streakExpiresRef.current - now) / 1000));
      } else if (streakCountRef.current > 0) {
        setStreakCount(0);
        setStreakExpiresAt(0);
        setStreakRemainingSec(0);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, []);

  // Prune floating toast events automatically after 4 seconds
  useEffect(() => {
    if (recentEvents.length === 0) return;
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - 4000;
      setRecentEvents((prev) => prev.filter((item) => item.createdAt > cutoff));
    }, 600);
    return () => window.clearInterval(timer);
  }, [recentEvents.length]);

  const refreshLibertyRuntime = useCallback(async () => {
    try {
      const res = await fetch('/api/empire/tenants/liberty-runtime', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { runtime?: LibertyRuntimeSnapshot };
      if (data.runtime) {
        setLibertyRuntime(data.runtime);
      }
    } catch {
      // ignore transient offline polls
    }
  }, []);

  useEffect(() => {
    void refreshLibertyRuntime();
    const timer = window.setInterval(() => {
      void refreshLibertyRuntime();
    }, 4500);
    return () => window.clearInterval(timer);
  }, [refreshLibertyRuntime]);

  const dispatchAssimilation = useCallback((input: DispatchAssimilationInput) => {
    const now = Date.now();
    const activeStreak = streakExpiresRef.current > now ? streakCountRef.current : 0;
    const nextStreak = activeStreak + 1;
    const multiplier = Math.min(5, 1 + Math.floor(nextStreak / 3));
    const xpAwarded = Math.max(0, Math.round(input.xpBase * multiplier));
    const prevRank = computeRankInfo(totalXpRef.current);
    const nextTotalXp = totalXpRef.current + xpAwarded;
    const nextRank = computeRankInfo(nextTotalXp);
    const leveledUp = nextRank.level > prevRank.level;

    setStreakCount(nextStreak);
    setStreakExpiresAt(now + 18000);
    setStreakRemainingSec(18);
    setTotalXp(nextTotalXp);
    setActionsCompleted((c) => c + 1);

    if (typeof input.shieldDelta === 'number' && input.shieldDelta !== 0) {
      setShieldIntegrityPct((prev) =>
        Math.max(0, Math.min(100, Math.round(prev + input.shieldDelta!))),
      );
    }

    setRecentEvents((prev) =>
      [
        {
          id: `${now}-${Math.random().toString(36).slice(2, 6)}`,
          kind: input.kind,
          label: leveledUp ? `Rank Up: ${nextRank.title}! · ${input.label}` : input.label,
          xpAwarded,
          multiplier,
          shieldDelta: input.shieldDelta ?? 0,
          createdAt: now,
        },
        ...prev,
      ].slice(0, 3),
    );

    playAssimilationCue(input.kind, leveledUp, mutedRef.current);
  }, []);

  const setShieldOverride = useCallback((nextPct: number) => {
    setShieldIntegrityPct(Math.max(0, Math.min(100, Math.round(nextPct))));
  }, []);

  const toggleAudioMuted = useCallback(() => {
    setAudioMuted((prev) => !prev);
  }, []);

  const toggleHudCollapsed = useCallback(() => {
    setHudCollapsed((prev) => !prev);
  }, []);

  const resetStreak = useCallback(() => {
    setStreakCount(0);
    setStreakExpiresAt(0);
    setStreakRemainingSec(0);
  }, []);

  const rank = useMemo(() => computeRankInfo(totalXp), [totalXp]);
  const streakMultiplier = Math.min(5, 1 + Math.floor(streakCount / 3));

  const value: AssimilationHudContextValue = {
    totalXp,
    level: rank.level,
    rankTitle: rank.title,
    nextTitle: rank.nextTitle,
    nextMinXp: rank.nextMinXp,
    rankProgressPct: rank.progressPct,
    streakCount,
    streakMultiplier,
    streakRemainingSec,
    shieldIntegrityPct,
    actionsCompleted,
    audioMuted,
    hudCollapsed,
    libertyRuntime,
    recentEvents,
    dispatchAssimilation,
    setShieldOverride,
    toggleAudioMuted,
    toggleHudCollapsed,
    resetStreak,
    refreshLibertyRuntime,
  };

  return (
    <AssimilationHudContext.Provider value={value}>
      {children}
    </AssimilationHudContext.Provider>
  );
}

export function useAssimilationHud() {
  const ctx = useContext(AssimilationHudContext);
  if (!ctx) {
    throw new Error('useAssimilationHud must be used inside AssimilationHudProvider');
  }
  return ctx;
}
