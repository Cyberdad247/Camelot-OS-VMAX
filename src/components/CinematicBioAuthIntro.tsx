import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Film,
  KeyRound,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanFace,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Table2,
  Target,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  Auth2OperatorSession,
  QrEdgeAuthChallengeSummary,
} from '../shared/types.ts';
import { signInWithGoogleGate } from '../services/googleAuthClient.ts';
import {
  BIFROST_CLOUD_RELAY_IMG,
  BIFROST_SOVEREIGN_EMPIRE_IMG,
  CASTLE_GREAT_HALL_IMG,
  WATCHTOWER_RAMPART_IMG,
  WORLD_TREE_SANCTUM_IMG,
} from '../assets/camelotMediaAssets.ts';

export const SHOPIFY_INTRO_VIDEO_URL =
  'https://cdn.shopify.com/videos/c/o/v/be7aa2ea96ac4d3d86204a6dd0996846.mp4';

export const SWORD_AND_STONE_GATE_PNG =
  '/assets/aistudio/1788156461914-01a0566d-5413-7844-b215-dd24db02cb2a_5bd08a57.png';

const NATIVE_W = 1672;
const NATIVE_H = 941;

export type IntroUnlockMethod =
  | 'biometric-scan'
  | 'webauthn-passkey'
  | 'auth2-password'
  | 'google-firebase'
  | 'edge-qr-facial'
  | 'skip';

interface CinematicBioAuthIntroProps {
  onUnlocked: (method: IntroUnlockMethod, auth2Session?: Auth2OperatorSession) => void;
}

type OverlayIntent = 'preview' | 'auth';

type GateSceneId =
  | 'sword-stone'
  | 'great-hall'
  | 'bifrost-bridge'
  | 'cloud-relay'
  | 'world-tree'
  | 'watchtower';

interface PublicCredentialRow {
  identity: string;
  memberGroup: string;
  authMethod: 'auth2-password';
  status: 'Active' | 'Claimed';
  claimedAt: string;
  lastLoginAt?: string;
}

interface RealmHotspotDef {
  id: string;
  label: string;
  xPct: number;
  yPct: number;
  tone: 'cyan' | 'gold' | 'emerald';
  action: 'video' | 'focus-login' | 'google' | 'qr' | 'passkey' | 'notice';
  noticeTitle?: string;
  noticeDetail?: string;
}

interface GateSceneDef {
  id: GateSceneId;
  label: string;
  subtitle: string;
  contextNote: string;
  imageUrl: string;
  alt: string;
  hotspots?: RealmHotspotDef[];
}

const GATE_SCENES: GateSceneDef[] = [
  {
    id: 'sword-stone',
    label: 'Sword & Stone',
    subtitle: 'Primary Sovereign Authorization Gate',
    contextNote:
      'Authenticate via the Username & Password Table, Google Sign-In, Phone QR Face-ID, or Passkey. Clicking Excalibur or any rune hotspot triggers live animations and video playback.',
    imageUrl: SWORD_AND_STONE_GATE_PNG,
    alt: 'Camelot-OS Sword and Stone Interactive Authorization Gate',
  },
  {
    id: 'great-hall',
    label: 'Grand Hall',
    subtitle: 'Round Table Council Chamber',
    contextNote:
      'Command seat of the Avatar Knights and Merlin Forge. Use the Round Table beacon to focus credentials or launch the full-screen citadel briefing.',
    imageUrl: CASTLE_GREAT_HALL_IMG,
    alt: 'Camelot Castle Grand Hall with holographic Round Table',
    hotspots: [
      {
        id: 'hall-table',
        label: 'Round Table · Focus Login',
        xPct: 36,
        yPct: 58,
        tone: 'gold',
        action: 'focus-login',
      },
      {
        id: 'hall-arch',
        label: 'Citadel Arch · Play Intro',
        xPct: 24,
        yPct: 32,
        tone: 'cyan',
        action: 'video',
      },
      {
        id: 'hall-google',
        label: 'Left Conduit · Google Sign-In',
        xPct: 14,
        yPct: 72,
        tone: 'cyan',
        action: 'google',
      },
      {
        id: 'hall-qr',
        label: 'Sovereign Beacon · QR Face-ID',
        xPct: 48,
        yPct: 76,
        tone: 'emerald',
        action: 'qr',
      },
    ],
  },
  {
    id: 'bifrost-bridge',
    label: 'Bifrost Bridge',
    subtitle: 'Sovereign Empire Transit Span',
    contextNote:
      'Bridges authenticated operators directly into the 3D Heraldic Tenant ID Sigil Carousel to lock an empire before entering Camelot Castle.',
    imageUrl: BIFROST_SOVEREIGN_EMPIRE_IMG,
    alt: 'Bifrost Bridge illuminated citadel horizon',
    hotspots: [
      {
        id: 'bifrost-portal',
        label: 'Bifrost Spire · Play Intro',
        xPct: 34,
        yPct: 36,
        tone: 'gold',
        action: 'video',
      },
      {
        id: 'bifrost-gate',
        label: 'Bridge Crest · Focus Login',
        xPct: 28,
        yPct: 62,
        tone: 'cyan',
        action: 'focus-login',
      },
      {
        id: 'bifrost-qr',
        label: 'Edge Scanner · QR Face-ID',
        xPct: 16,
        yPct: 75,
        tone: 'emerald',
        action: 'qr',
      },
      {
        id: 'bifrost-oath',
        label: 'Bifrost Protocol · Mesh Oath',
        xPct: 48,
        yPct: 52,
        tone: 'gold',
        action: 'notice',
        noticeTitle: 'Bifrost Bridge Transit Protocol',
        noticeDetail:
          'Authenticate once at the gate to choose your locked Tenant ID empire on the Bifrost Bridge and enter Camelot Castle.',
      },
    ],
  },
  {
    id: 'cloud-relay',
    label: 'Cloud Relay',
    subtitle: 'Tailnet Mesh Relay Sanctum',
    contextNote:
      'Distributed WireGuard and Cloud Relay backbone coordinating remote VPS clusters, GPU notebooks, and encrypted operator sessions.',
    imageUrl: BIFROST_CLOUD_RELAY_IMG,
    alt: 'Cloud Relay orbital obsidian spires and data streams',
    hotspots: [
      {
        id: 'relay-core',
        label: 'Relay Core · Play Intro',
        xPct: 32,
        yPct: 40,
        tone: 'cyan',
        action: 'video',
      },
      {
        id: 'relay-auth',
        label: 'Auth2 Node · Focus Login',
        xPct: 22,
        yPct: 66,
        tone: 'gold',
        action: 'focus-login',
      },
      {
        id: 'relay-google',
        label: 'Identity Uplink · Google Sign-In',
        xPct: 45,
        yPct: 72,
        tone: 'cyan',
        action: 'google',
      },
      {
        id: 'relay-passkey',
        label: 'Hardware Key · Passkey',
        xPct: 15,
        yPct: 34,
        tone: 'gold',
        action: 'passkey',
      },
    ],
  },
  {
    id: 'world-tree',
    label: 'World Tree',
    subtitle: 'Tier 0 Memory & Provenance Sanctum',
    contextNote:
      'Immutable provenance ledger, ICM file shelves, and World Tree knowledge graph synchronizing context across every Camelot chamber.',
    imageUrl: WORLD_TREE_SANCTUM_IMG,
    alt: 'Camelot World Tree glowing golden data sanctum',
    hotspots: [
      {
        id: 'tree-canopy',
        label: 'World Tree · Play Intro',
        xPct: 33,
        yPct: 34,
        tone: 'gold',
        action: 'video',
      },
      {
        id: 'tree-roots',
        label: 'Archive Pedestal · Focus Login',
        xPct: 30,
        yPct: 68,
        tone: 'cyan',
        action: 'focus-login',
      },
      {
        id: 'tree-qr',
        label: 'Biometric Seal · QR Face-ID',
        xPct: 14,
        yPct: 60,
        tone: 'emerald',
        action: 'qr',
      },
      {
        id: 'tree-ledger',
        label: 'Provenance Ledger · Attestation',
        xPct: 48,
        yPct: 48,
        tone: 'gold',
        action: 'notice',
        noticeTitle: 'World Tree Provenance Ledger',
        noticeDetail:
          'Every operator sign-in, Google Auth2 exchange, and phone Face-ID verification is recorded with cryptographic provenance.',
      },
    ],
  },
  {
    id: 'watchtower',
    label: 'Watchtower',
    subtitle: 'Sentinel Perimeter Rampart',
    contextNote:
      'Zero-trust Tailscale ACL perimeter and Iron Gate sentinel verifying hardware identity, device passkeys, and biometric attestations.',
    imageUrl: WATCHTOWER_RAMPART_IMG,
    alt: 'Camelot Watchtower obsidian rampart overlooking cyberpunk horizon',
    hotspots: [
      {
        id: 'tower-beacon',
        label: 'Sentinel Beacon · Play Intro',
        xPct: 34,
        yPct: 35,
        tone: 'cyan',
        action: 'video',
      },
      {
        id: 'tower-gate',
        label: 'Rampart Gate · Focus Login',
        xPct: 26,
        yPct: 64,
        tone: 'gold',
        action: 'focus-login',
      },
      {
        id: 'tower-google',
        label: 'Watchtower OAuth · Google Sign-In',
        xPct: 14,
        yPct: 74,
        tone: 'cyan',
        action: 'google',
      },
      {
        id: 'tower-passkey',
        label: 'Iron Gate · Passkey',
        xPct: 46,
        yPct: 68,
        tone: 'emerald',
        action: 'passkey',
      },
    ],
  },
];

interface HotspotBurst {
  id: number;
  xPct: number;
  yPct: number;
  tone: 'cyan' | 'gold' | 'emerald';
  kind: 'rune-ring' | 'blade-beam' | 'banner-sweep';
  box?: { left: string; top: string; width: string; height: string };
}

function playSubtleChime(freqStart: number, freqEnd: number, durationSec: number) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqStart, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, ctx.currentTime + durationSec);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.055, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec + 0.02);
    window.setTimeout(() => void ctx.close().catch(() => {}), (durationSec + 0.1) * 1000);
  } catch {
    // Ignore audio context restrictions
  }
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CinematicBioAuthIntro({ onUnlocked }: CinematicBioAuthIntroProps) {
  const [activeSceneId, setActiveSceneId] = useState<GateSceneId>('sword-stone');
  const [agentIdentity, setAgentIdentity] = useState('');
  const [accessPass, setAccessPass] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showTouchspotMap, setShowTouchspotMap] = useState(true);
  const [loginTableOpen, setLoginTableOpen] = useState(true);
  const [contextHudOpen, setContextHudOpen] = useState(true);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [authBusy, setAuthBusy] = useState<'auth2' | 'google' | 'qr' | 'passkey' | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [floatingNotice, setFloatingNotice] = useState<{
    title: string;
    detail: string;
    tone: 'gold' | 'cyan' | 'emerald';
  } | null>(null);

  // Registered Operator Credentials Table State (Safe Public Directory from /api/auth2/credentials)
  const [credentialRows, setCredentialRows] = useState<PublicCredentialRow[]>([]);
  const [credentialsLoading, setCredentialsLoading] = useState(false);
  const [registerRowOpen, setRegisterRowOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newMemberGroup, setNewMemberGroup] = useState('Empire Architect');
  const [registerBusy, setRegisterBusy] = useState(false);

  // Synchronized Full-Viewport Stage Dimensions (True Edge-to-Edge Cover, Zero Letterboxing)
  const [viewport, setViewport] = useState<{ vw: number; vh: number }>(() => ({
    vw: typeof window !== 'undefined' ? window.innerWidth : 1440,
    vh: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  // Live CSS Rune Burst Queue & Portal Surge Transition
  const [bursts, setBursts] = useState<HotspotBurst[]>([]);
  const [portalSurge, setPortalSurge] = useState(false);
  const burstIdRef = useRef(1);

  // Active Auth2 session waiting to enter Tenant Carousel
  const [pendingSession, setPendingSession] = useState<Auth2OperatorSession | null>(null);
  const [pendingMethod, setPendingMethod] = useState<IntroUnlockMethod>('auth2-password');

  // Full-Screen Cinematic Transition Video State
  const [videoOverlayOpen, setVideoOverlayOpen] = useState(false);
  const [overlayIntent, setOverlayIntent] = useState<OverlayIntent>('preview');
  const [authorizedOperator, setAuthorizedOperator] = useState('Arch-Sovereign');
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoCurrentSec, setVideoCurrentSec] = useState(0);
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [grantingAccess, setGrantingAccess] = useState(false);

  // Edge Device QR Facial Auth Modal State
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrChallenge, setQrChallenge] = useState<QrEdgeAuthChallengeSummary | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrCopied, setQrCopied] = useState(false);
  const [qrSecondsLeft, setQrSecondsLeft] = useState(180);

  const identityInputRef = useRef<HTMLInputElement | null>(null);
  const passInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const unlockTimerRef = useRef<number | null>(null);
  const surgeTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const activeScene = useMemo(
    () => GATE_SCENES.find((s) => s.id === activeSceneId) ?? GATE_SCENES[0],
    [activeSceneId],
  );

  const fetchCredentialDirectory = useCallback(async () => {
    setCredentialsLoading(true);
    try {
      const res = await fetch('/api/auth2/credentials');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.credentials)) {
        setCredentialRows(data.credentials as PublicCredentialRow[]);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setCredentialsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCredentialDirectory();
  }, [fetchCredentialDirectory]);

  useEffect(() => {
    const onResize = () => {
      setViewport({ vw: window.innerWidth, vh: window.innerHeight });
    };
    const onFsChange = () => {
      setIsFullScreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const handleToggleFullScreen = useCallback(() => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        void document.documentElement
          .requestFullscreen()
          .then(() => setIsFullScreen(true))
          .catch(() => setIsFullScreen((v) => !v));
      } else if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().finally(() => setIsFullScreen(false));
      } else {
        setIsFullScreen((v) => !v);
      }
    } catch {
      setIsFullScreen((v) => !v);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (unlockTimerRef.current !== null) window.clearTimeout(unlockTimerRef.current);
      if (surgeTimerRef.current !== null) window.clearTimeout(surgeTimerRef.current);
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // True 100vw x 100dvh edge-to-edge cover plane (never shrinks to letterboxed contain)
  const stageLayout = useMemo(() => {
    const { vw, vh } = viewport;
    const coverScale = Math.max(vw / NATIVE_W, vh / NATIVE_H);
    const width = NATIVE_W * coverScale;
    const height = NATIVE_H * coverScale;

    let left = (vw - width) / 2;
    let top = (vh - height) / 2;

    // On Sword & Stone, subtly keep Excalibur (x ≈ 32%) framed cleanly on the left side when viewport is narrow
    if (activeSceneId === 'sword-stone' && width > vw) {
      const desiredExcaliburX = vw * 0.3;
      const excaliburBias = desiredExcaliburX - width * 0.32;
      left = Math.max(vw - width, Math.min(0, excaliburBias));
    }

    // Keep bottom HUD auth anchors visible inside ultrawide viewports
    if (height > vh) {
      const maxBottom = vh - 8 - height * 0.945;
      if (top > maxBottom) {
        top = Math.max(vh - height, Math.min(0, maxBottom));
      }
    }

    return { width, height, left, top };
  }, [viewport, activeSceneId]);

  const showNotice = useCallback(
    (title: string, detail: string, tone: 'gold' | 'cyan' | 'emerald' = 'gold') => {
      setFloatingNotice({ title, detail, tone });
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = window.setTimeout(() => {
        setFloatingNotice(null);
      }, 5200);
    },
    [],
  );

  const spawnBurst = useCallback(
    (
      xPct: number,
      yPct: number,
      tone: 'cyan' | 'gold' | 'emerald' = 'cyan',
      kind: 'rune-ring' | 'blade-beam' | 'banner-sweep' = 'rune-ring',
      box?: { left: string; top: string; width: string; height: string },
    ) => {
      const id = burstIdRef.current++;
      setBursts((prev) => [...prev.slice(-10), { id, xPct, yPct, tone, kind, box }]);
      window.setTimeout(() => {
        setBursts((prev) => prev.filter((item) => item.id !== id));
      }, 880);
    },
    [],
  );

  const focusLoginTable = useCallback((focusField: 'username' | 'password' = 'username') => {
    setLoginTableOpen(true);
    window.requestAnimationFrame(() => {
      if (focusField === 'password') {
        passInputRef.current?.focus();
      } else {
        identityInputRef.current?.focus();
      }
    });
  }, []);

  const closeOverlay = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.pause();
    }
    setVideoOverlayOpen(false);
    setVideoPlaying(false);
    setGrantingAccess(false);
  }, []);

  const handleSkipIntroNow = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.pause();
    }
    if (unlockTimerRef.current !== null) {
      window.clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
    onUnlocked(
      overlayIntent === 'auth' ? pendingMethod : 'skip',
      pendingSession ?? undefined,
    );
  }, [onUnlocked, overlayIntent, pendingMethod, pendingSession]);

  useEffect(() => {
    if (!videoOverlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (overlayIntent === 'auth') {
          handleSkipIntroNow();
        } else {
          closeOverlay();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [videoOverlayOpen, overlayIntent, closeOverlay, handleSkipIntroNow]);

  const openVideoOverlay = useCallback(
    (
      intent: OverlayIntent,
      operatorLabel?: string,
      method?: IntroUnlockMethod,
      session?: Auth2OperatorSession,
    ) => {
      setAuthError(null);
      setVideoError(null);
      setGrantingAccess(false);
      setOverlayIntent(intent);
      if (operatorLabel) setAuthorizedOperator(operatorLabel);
      if (method) setPendingMethod(method);
      if (session) setPendingSession(session);
      setVideoCurrentSec(0);
      setVideoOverlayOpen(true);

      if (soundEnabled) {
        playSubtleChime(intent === 'auth' ? 330 : 262, intent === 'auth' ? 659 : 523, 0.28);
      }

      window.requestAnimationFrame(() => {
        const el = videoRef.current;
        if (!el) return;
        el.currentTime = 0;
        el.muted = !soundEnabled;
        void el
          .play()
          .then(() => {
            setVideoPlaying(true);
          })
          .catch(() => {
            el.muted = true;
            void el
              .play()
              .then(() => setVideoPlaying(true))
              .catch(() => setVideoPlaying(false));
          });
      });
    },
    [soundEnabled],
  );

  // Unified post-approval sequence: CSS rune burst + portal surge -> Auto-play full-screen MP4 transition
  const launchApprovedTransition = useCallback(
    (
      operatorLabel: string,
      method: IntroUnlockMethod,
      session?: Auth2OperatorSession,
      origin: { x: number; y: number } = { x: 73.2, y: 58.0 },
    ) => {
      setAuthError(null);
      setPendingMethod(method);
      if (session) setPendingSession(session);
      setAuthorizedOperator(operatorLabel);

      spawnBurst(origin.x, origin.y, 'emerald', 'rune-ring');
      spawnBurst(32.0, 44.0, 'gold', 'blade-beam');
      setPortalSurge(true);
      if (soundEnabled) playSubtleChime(392, 784, 0.34);

      if (surgeTimerRef.current !== null) window.clearTimeout(surgeTimerRef.current);
      surgeTimerRef.current = window.setTimeout(() => {
        setPortalSurge(false);
        openVideoOverlay('auth', operatorLabel, method, session);
      }, 420);
    },
    [openVideoOverlay, soundEnabled, spawnBurst],
  );

  // Poll Edge QR challenge status + countdown while modal is open
  useEffect(() => {
    if (
      !qrModalOpen ||
      !qrChallenge ||
      qrChallenge.status === 'verified' ||
      qrChallenge.status === 'expired'
    ) {
      return;
    }

    const countdown = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((Date.parse(qrChallenge.expiresAt) - Date.now()) / 1000));
      setQrSecondsLeft(rem);
      if (rem <= 0) {
        setQrChallenge((prev) => (prev ? { ...prev, status: 'expired' } : null));
      }
    }, 1000);

    const poller = window.setInterval(async () => {
      try {
        const res = await fetch(
          `/api/auth2/qr/${encodeURIComponent(qrChallenge.challengeId)}/status?nonce=${encodeURIComponent(qrChallenge.nonce)}`,
        );
        if (!res.ok) return;
        const data = await res.json();
        const latest = data.challenge as QrEdgeAuthChallengeSummary | undefined;
        if (!latest) return;
        setQrChallenge(latest);

        if (latest.status === 'verified' && latest.session) {
          setQrModalOpen(false);
          const session = latest.session;
          const label = `${session.operator.displayName} · Edge Face-ID`;
          setAgentIdentity(session.operator.displayName);
          setAccessPass('••••••••••••');
          launchApprovedTransition(label, 'edge-qr-facial', session, { x: 47.0, y: 88.3 });
        }
      } catch {
        // tolerate transient poll errors
      }
    }, 1500);

    return () => {
      window.clearInterval(countdown);
      window.clearInterval(poller);
    };
  }, [qrModalOpen, qrChallenge, launchApprovedTransition]);

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (videoRef.current) {
        videoRef.current.muted = !next;
      }
      return next;
    });
  };

  const handleExcaliburClick = () => {
    spawnBurst(32.0, 44.0, 'cyan', 'blade-beam');
    spawnBurst(32.0, 56.0, 'gold', 'rune-ring');
    if (soundEnabled) playSubtleChime(294, 587, 0.3);
    window.setTimeout(() => {
      openVideoOverlay('preview', agentIdentity.trim() || 'Excalibur Monument');
    }, 260);
  };

  const handleLeftBannerClick = () => {
    spawnBurst(7.5, 39.5, 'gold', 'banner-sweep', {
      left: '3.4%',
      top: '21.5%',
      width: '8.2%',
      height: '36.5%',
    });
    if (soundEnabled) playSubtleChime(330, 494, 0.22);
    showNotice(
      'A Safer Tomorrow · Built Together',
      'Zero-trust local-first sovereign enclave protecting operator identity and hardware mesh sessions.',
      'gold',
    );
  };

  const handleRightBannerClick = () => {
    spawnBurst(43.3, 41.2, 'cyan', 'banner-sweep', {
      left: '40.2%',
      top: '25.5%',
      width: '6.3%',
      height: '31.5%',
    });
    if (soundEnabled) playSubtleChime(370, 554, 0.22);
    showNotice(
      'Higher Thought · A Brighter Humanity',
      'Human-governed intelligence backed by verifiable Auth2 credentials and cryptographic audit trails.',
      'cyan',
    );
  };

  const handleWorldTreeClick = () => {
    spawnBurst(61.8, 18.8, 'gold', 'rune-ring');
    handleToggleSound();
    showNotice(
      'Camelot-OS World Tree Crest',
      soundEnabled ? 'Gate acoustic chimes muted.' : 'Gate acoustic chimes enabled.',
      'gold',
    );
  };

  // Register a new Username & Password Operator in the Auth2 Table
  const handleRegisterOperator = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmedUser = newUsername.trim();
    const trimmedPass = newPassword.trim();
    if (trimmedUser.length < 2) {
      setAuthError('New operator username must be at least 2 characters.');
      return;
    }
    if (trimmedPass.length < 4) {
      setAuthError('New operator password must be at least 4 characters.');
      return;
    }

    setRegisterBusy(true);
    try {
      const res = await fetch('/api/auth2/credentials/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agentIdentity: trimmedUser,
          accessPass: trimmedPass,
          memberGroup: newMemberGroup,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Unable to register operator credential.');
        return;
      }
      if (Array.isArray(data.credentials)) {
        setCredentialRows(data.credentials as PublicCredentialRow[]);
      } else {
        void fetchCredentialDirectory();
      }
      setAgentIdentity(trimmedUser);
      setAccessPass(trimmedPass);
      setNewUsername('');
      setNewPassword('');
      setRegisterRowOpen(false);
      spawnBurst(32.0, 52.0, 'emerald', 'rune-ring');
      showNotice(
        'Operator Added to Credentials Table',
        `"${trimmedUser}" (${newMemberGroup}) is registered with salted scrypt verification and ready to access Camelot.`,
        'emerald',
      );
    } catch {
      setAuthError('Network error registering operator credential.');
    } finally {
      setRegisterBusy(false);
    }
  };

  // Username & Password Auth2 Token Exchange -> Auto-Play Full-Screen Transition
  const handleAccessCamelotSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const trimmedId = agentIdentity.trim();
    const trimmedPass = accessPass.trim();
    if (trimmedId.length < 2) {
      setAuthError('Enter your Username (Agent Identity, at least 2 characters).');
      spawnBurst(74.3, 41.6, 'cyan', 'rune-ring');
      focusLoginTable('username');
      return;
    }
    if (trimmedPass.length < 4) {
      setAuthError('Enter your Password (Access Pass, at least 4 characters).');
      spawnBurst(74.3, 49.4, 'cyan', 'rune-ring');
      focusLoginTable('password');
      return;
    }

    spawnBurst(73.2, 58.0, 'cyan', 'rune-ring');
    setAuthBusy('auth2');
    try {
      const res = await fetch('/api/auth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grant_type: 'password',
          agentIdentity: trimmedId,
          accessPass: trimmedPass,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.session) {
        setAuthError(data.error || 'Auth2 authentication failed.');
        return;
      }

      void fetchCredentialDirectory();
      const session = data.session as Auth2OperatorSession;
      launchApprovedTransition(session.operator.displayName, 'auth2-password', session, {
        x: 73.2,
        y: 58.0,
      });
    } catch {
      setAuthError('Network error reaching /api/auth2/token.');
    } finally {
      setAuthBusy(null);
    }
  };

  // Real Firebase Google Sign-In Popup -> Server Auth2 Exchange -> Auto-Play Full-Screen Transition
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    spawnBurst(29.6, 88.3, 'cyan', 'rune-ring');
    setAuthBusy('google');
    try {
      const account = await signInWithGoogleGate();
      const res = await fetch('/api/auth2/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(account),
      });
      const data = await res.json();
      if (!res.ok || !data.session) {
        throw new Error(data.error || 'Unable to exchange Google sign-in into Auth2 session.');
      }
      const session = data.session as Auth2OperatorSession;
      setAgentIdentity(session.operator.email || session.operator.displayName);
      setAccessPass('••••••••••••');
      launchApprovedTransition(session.operator.displayName, 'google-firebase', session, {
        x: 29.6,
        y: 88.3,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In was cancelled or blocked.';
      setAuthError(
        msg.includes('popup-closed-by-user')
          ? 'Google Sign-In popup was closed before completing.'
          : msg,
      );
    } finally {
      setAuthBusy(null);
    }
  };

  // Edge Device QR Access Challenge Generator
  const createQrChallenge = async () => {
    spawnBurst(47.0, 88.3, 'cyan', 'rune-ring');
    setAuthBusy('qr');
    setQrError(null);
    setQrCopied(false);
    try {
      const res = await fetch('/api/auth2/qr/create', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.challenge) {
        throw new Error(data.error || 'Unable to generate Edge QR challenge.');
      }
      const ch = data.challenge as QrEdgeAuthChallengeSummary;
      setQrChallenge(ch);
      setQrSecondsLeft(Math.max(1, Math.ceil((Date.parse(ch.expiresAt) - Date.now()) / 1000)));
      setQrModalOpen(true);
    } catch (err) {
      setQrError(err instanceof Error ? err.message : 'Failed to create QR edge challenge.');
      setQrModalOpen(true);
    } finally {
      setAuthBusy(null);
    }
  };

  const handleCopyQrLink = async () => {
    if (!qrChallenge?.verifyUrl) return;
    try {
      await navigator.clipboard.writeText(qrChallenge.verifyUrl);
      setQrCopied(true);
      window.setTimeout(() => setQrCopied(false), 2000);
    } catch {
      setQrError('Copy unavailable in this browser. Select the URL manually.');
    }
  };

  const handleWebAuthnPasskey = async () => {
    setAuthError(null);
    spawnBurst(63.3, 88.3, 'gold', 'rune-ring');
    if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) {
      showNotice(
        'Device Passkey Unavailable',
        'Use the Username & Password Table, Google Sign-In, or Phone QR Face-ID.',
        'gold',
      );
      return;
    }

    setAuthBusy('passkey');
    try {
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const userId = new Uint8Array(16);
      crypto.getRandomValues(userId);

      await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'Camelot-OS Sovereign Hub' },
          user: {
            id: userId,
            name: 'arch-sovereign@camelot.local',
            displayName: agentIdentity.trim() || 'Arch-Sovereign Operator',
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          authenticatorSelection: {
            userVerification: 'preferred',
          },
          timeout: 15000,
        },
      });
      const label = agentIdentity.trim() || 'Arch-Sovereign Passkey';
      setAgentIdentity(label);
      setAccessPass('••••••••••••');
      launchApprovedTransition(label, 'webauthn-passkey', undefined, { x: 63.3, y: 88.3 });
    } catch {
      showNotice(
        'Passkey Prompt Dismissed',
        'Use the Username & Password Table, Google Sign-In, or Phone QR Face-ID.',
        'gold',
      );
    } finally {
      setAuthBusy(null);
    }
  };

  const triggerRealmHotspot = (spot: RealmHotspotDef) => {
    spawnBurst(spot.xPct, spot.yPct, spot.tone, spot.action === 'video' ? 'blade-beam' : 'rune-ring');
    if (soundEnabled) playSubtleChime(310, 620, 0.24);

    if (spot.action === 'video') {
      window.setTimeout(() => {
        openVideoOverlay('preview', `${activeScene.label} Briefing`);
      }, 240);
      return;
    }
    if (spot.action === 'focus-login') {
      focusLoginTable('username');
      return;
    }
    if (spot.action === 'google') {
      void handleGoogleSignIn();
      return;
    }
    if (spot.action === 'qr') {
      void createQrChallenge();
      return;
    }
    if (spot.action === 'passkey') {
      void handleWebAuthnPasskey();
      return;
    }
    if (spot.action === 'notice') {
      showNotice(
        spot.noticeTitle || spot.label,
        spot.noticeDetail || activeScene.subtitle,
        spot.tone,
      );
    }
  };

  const togglePlayPause = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().then(() => setVideoPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setVideoPlaying(false);
    }
  };

  const handleReplayVideo = () => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = 0;
    setVideoCurrentSec(0);
    setGrantingAccess(false);
    void el.play().then(() => setVideoPlaying(true)).catch(() => {});
  };

  const handleVideoEnded = () => {
    setVideoPlaying(false);
    if (overlayIntent === 'auth') {
      setGrantingAccess(true);
      if (soundEnabled) playSubtleChime(440, 880, 0.34);
      unlockTimerRef.current = window.setTimeout(() => {
        onUnlocked(pendingMethod, pendingSession ?? undefined);
      }, 380);
    }
  };

  const progressPct =
    videoDurationSec > 0 ? Math.min(100, (videoCurrentSec / videoDurationSec) * 100) : 0;

  return (
    <div className="fixed inset-0 w-screen h-dvh overflow-hidden bg-[#04060a] text-white select-none">
      {/* FULL-SCREEN EDGE-TO-EDGE CINEMATIC CANVAS (100vw x 100dvh, Zero Letterboxing) */}
      <div className="absolute inset-0 w-screen h-dvh overflow-hidden bg-[#04060a]">
        <div
          style={{
            width: `${stageLayout.width}px`,
            height: `${stageLayout.height}px`,
            left: `${stageLayout.left}px`,
            top: `${stageLayout.top}px`,
          }}
          className="absolute overflow-hidden"
        >
          <img
            key={activeScene.id}
            src={activeScene.imageUrl}
            alt={activeScene.alt}
            referrerPolicy="no-referrer"
            draggable={false}
            className="absolute inset-0 w-full h-full object-cover select-none transition-opacity duration-500"
          />

          {/* Subtle cinematic contrast scrim on non-Sword&Stone realms so hotspots & table pop */}
          {activeSceneId !== 'sword-stone' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#04070e]/35 via-transparent to-[#04070e]/65"
            />
          )}

          {/* Live CSS Rune Burst & Blade Beam Animation Layer */}
          <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden="true">
            {bursts.map((burst) => {
              if (burst.kind === 'banner-sweep' && burst.box) {
                return (
                  <div key={burst.id} style={burst.box} className="absolute overflow-hidden">
                    <div
                      className={`banner-sweep-flash absolute inset-y-0 w-[65%] ${
                        burst.tone === 'gold'
                          ? 'bg-gradient-to-r from-transparent via-[#d4af37]/65 to-transparent'
                          : 'bg-gradient-to-r from-transparent via-cyan-300/60 to-transparent'
                      }`}
                    />
                  </div>
                );
              }

              if (burst.kind === 'blade-beam') {
                return (
                  <div
                    key={burst.id}
                    style={{ left: `${burst.xPct}%`, top: `${burst.yPct}%` }}
                    className="excalibur-beam-burst absolute w-[6%] h-[58%] rounded-full bg-gradient-to-t from-transparent via-cyan-300/80 to-[#d4af37]/90 blur-md"
                  />
                );
              }

              const ringBorder =
                burst.tone === 'emerald'
                  ? 'border-emerald-300 shadow-[0_0_28px_rgba(16,185,129,0.75)]'
                  : burst.tone === 'gold'
                    ? 'border-[#d4af37] shadow-[0_0_28px_rgba(212,175,55,0.75)]'
                    : 'border-cyan-300 shadow-[0_0_28px_rgba(34,211,238,0.75)]';

              const innerBorder =
                burst.tone === 'emerald'
                  ? 'border-emerald-200/80'
                  : burst.tone === 'gold'
                    ? 'border-amber-200/80'
                    : 'border-cyan-200/80';

              return (
                <div key={burst.id} className="contents">
                  <div
                    style={{ left: `${burst.xPct}%`, top: `${burst.yPct}%` }}
                    className={`rune-burst-outer absolute w-28 h-28 rounded-full border-2 border-dashed ${ringBorder}`}
                  />
                  <div
                    style={{ left: `${burst.xPct}%`, top: `${burst.yPct}%` }}
                    className={`rune-burst-inner absolute w-20 h-20 border ${innerBorder}`}
                  />
                </div>
              );
            })}
          </div>

          {/* SWORD & STONE PIXEL-LOCKED ARCHITECTURAL HOTSPOTS */}
          {activeSceneId === 'sword-stone' && (
            <>
              {/* Hotspot 1: Excalibur Sword & Stone Centerpiece -> Full-Screen Video */}
              <button
                type="button"
                onClick={handleExcaliburClick}
                aria-label="Excalibur Sword and Stone — trigger rune surge and play Camelot Intro Video"
                style={{ left: '21.5%', top: '10.5%', width: '21.0%', height: '63.5%' }}
                className={`group absolute z-20 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] transition-all ${
                  showTouchspotMap ? 'ring-1 ring-cyan-400/50 bg-cyan-400/[0.04]' : ''
                }`}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-[24%] top-[4%] bottom-[14%] rounded-full border border-cyan-400/0 group-hover:border-cyan-300/80 group-hover:shadow-[0_0_36px_rgba(34,211,238,0.5)] transition-all duration-300"
                />
                {showTouchspotMap && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center"
                  >
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400/45" />
                    <span className="relative inline-flex h-3 w-3 rotate-45 border border-cyan-200 bg-[#d4af37] shadow-[0_0_12px_rgba(34,211,238,0.9)]" />
                  </span>
                )}
                <span
                  className={`pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-2 transition-opacity inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#060b14]/92 border border-cyan-400/65 text-[11px] font-mono text-cyan-200 whitespace-nowrap shadow-lg ${
                    showTouchspotMap
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                  }`}
                >
                  <Sparkles className="w-3 h-3 text-[#d4af37]" />
                  Excalibur · Play Intro
                </span>
              </button>

              {/* Hotspot 2: Left Heraldic Banner ("A Safer Tomorrow") */}
              <button
                type="button"
                onClick={handleLeftBannerClick}
                aria-label="A Safer Tomorrow heraldic banner — view sovereign oath"
                style={{ left: '3.4%', top: '21.5%', width: '8.2%', height: '36.5%' }}
                className={`group absolute z-20 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-1 focus-visible:ring-[#d4af37] transition-all ${
                  showTouchspotMap
                    ? 'ring-1 ring-[#d4af37]/55 bg-[#d4af37]/[0.06]'
                    : 'hover:bg-[#d4af37]/10'
                }`}
              >
                <span
                  className={`pointer-events-none absolute left-1/2 -translate-x-1/2 -bottom-7 transition-opacity px-2 py-0.5 bg-[#060b14]/92 border border-[#d4af37]/55 text-[10px] font-mono text-[#d4af37] whitespace-nowrap ${
                    showTouchspotMap
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                  }`}
                >
                  Sovereign Oath
                </span>
              </button>

              {/* Hotspot 3: Right Heraldic Banner ("Higher Thought") */}
              <button
                type="button"
                onClick={handleRightBannerClick}
                aria-label="Higher Thought heraldic banner — view governance pledge"
                style={{ left: '40.2%', top: '25.5%', width: '6.3%', height: '31.5%' }}
                className={`group absolute z-20 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-300 transition-all ${
                  showTouchspotMap
                    ? 'ring-1 ring-cyan-400/55 bg-cyan-400/[0.06]'
                    : 'hover:bg-cyan-400/10'
                }`}
              >
                <span
                  className={`pointer-events-none absolute left-1/2 -translate-x-1/2 -bottom-7 transition-opacity px-2 py-0.5 bg-[#060b14]/92 border border-cyan-400/55 text-[10px] font-mono text-cyan-200 whitespace-nowrap ${
                    showTouchspotMap
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                  }`}
                >
                  Higher Thought
                </span>
              </button>

              {/* Hotspot 4: World Tree Crest (when login table minimized or unobscured) */}
              <button
                type="button"
                onClick={handleWorldTreeClick}
                aria-label="Camelot-OS World Tree Crest — toggle gate audio chimes"
                style={{ left: '57.5%', top: '11.2%', width: '32.5%', height: '15.2%' }}
                className={`group absolute z-20 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-1 focus-visible:ring-[#d4af37] transition-all ${
                  showTouchspotMap && !loginTableOpen
                    ? 'ring-1 ring-[#d4af37]/50 bg-[#d4af37]/5'
                    : ''
                }`}
              >
                {!loginTableOpen && (
                  <span
                    className={`pointer-events-none absolute right-2 top-1 transition-opacity inline-flex items-center gap-1 px-2 py-0.5 bg-[#060b14]/90 border border-[#d4af37]/50 text-[10px] font-mono text-[#d4af37] whitespace-nowrap ${
                      showTouchspotMap
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                    }`}
                  >
                    {soundEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                    {soundEnabled ? 'Chimes On' : 'Muted'}
                  </span>
                )}
              </button>

              {/* Hotspot 5: Sword & Stone Login Panel Trigger (when Auth Table is collapsed) */}
              {!loginTableOpen && (
                <button
                  type="button"
                  onClick={() => {
                    spawnBurst(73.2, 50.0, 'cyan', 'rune-ring');
                    focusLoginTable('username');
                  }}
                  aria-label="Open Sword and Stone Username and Password Table"
                  style={{ left: '58.5%', top: '31.0%', width: '31.5%', height: '39.0%' }}
                  className={`group absolute z-20 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 transition-all ${
                    showTouchspotMap
                      ? 'border border-cyan-400/65 bg-cyan-400/[0.06]'
                      : 'border border-transparent hover:border-cyan-300/75 hover:bg-cyan-400/[0.08]'
                  }`}
                >
                  <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-2 px-3.5 py-2 bg-[#050912]/92 border border-cyan-400/75 text-xs font-mono text-cyan-200 whitespace-nowrap shadow-xl">
                    <Table2 className="w-3.5 h-3.5 text-[#d4af37]" />
                    Open Username &amp; Password Table
                  </span>
                </button>
              )}

              {/* Hotspot 6: GATE STATUS · SECURE -> Google Sign-In */}
              <button
                type="button"
                disabled={authBusy !== null}
                onClick={() => void handleGoogleSignIn()}
                aria-label="Sign in with Google"
                style={{ left: '21.8%', top: '83.2%', width: '15.6%', height: '10.2%' }}
                className={`group absolute z-20 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] transition-all disabled:opacity-60 ${
                  showTouchspotMap
                    ? 'border border-cyan-400/65 bg-cyan-400/10'
                    : 'border border-transparent hover:border-cyan-300/80 hover:bg-cyan-400/10 hover:shadow-[0_0_22px_rgba(34,211,238,0.35)]'
                }`}
              >
                <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-7 inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#050a14]/92 group-hover:bg-[#081224] border border-white/25 group-hover:border-cyan-300/80 text-[10px] md:text-[11px] font-mono text-neutral-100 whitespace-nowrap shadow-md transition-colors">
                  {authBusy === 'google' ? (
                    <Loader2 className="w-3 h-3 animate-spin text-cyan-300" />
                  ) : (
                    <svg className="w-3 h-3 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.09A12 12 0 0 0 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.29 14.29A7.18 7.18 0 0 1 4.92 12c0-.8.14-1.57.37-2.29V6.62H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l4-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l4 3.09c.94-2.84 3.59-4.94 6.71-4.94z"
                      />
                    </svg>
                  )}
                  {authBusy === 'google' ? 'Google Auth...' : 'Google Sign-In'}
                </span>
              </button>

              {/* Hotspot 7: ALL SYSTEMS NOMINAL -> QR Face-ID */}
              <button
                type="button"
                disabled={authBusy !== null}
                onClick={() => void createQrChallenge()}
                aria-label="Authenticate via Phone QR Face-ID"
                style={{ left: '37.5%', top: '83.2%', width: '19.0%', height: '10.2%' }}
                className={`group absolute z-20 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] transition-all disabled:opacity-60 ${
                  showTouchspotMap
                    ? 'border border-cyan-400/65 bg-cyan-400/10'
                    : 'border border-transparent hover:border-cyan-300/80 hover:bg-cyan-400/10 hover:shadow-[0_0_22px_rgba(34,211,238,0.35)]'
                }`}
              >
                <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 -top-7 inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#050a14]/92 group-hover:bg-[#081224] border border-cyan-400/55 group-hover:border-cyan-300 text-[10px] md:text-[11px] font-mono text-cyan-200 whitespace-nowrap shadow-md transition-colors">
                  {authBusy === 'qr' ? (
                    <Loader2 className="w-3 h-3 animate-spin text-cyan-300" />
                  ) : (
                    <QrCode className="w-3 h-3 text-cyan-300" />
                  )}
                  {authBusy === 'qr' ? 'Generating QR...' : 'QR Face-ID'}
                </span>
              </button>

              {/* Hotspot 8: SYSTEM INTEGRITY · VERIFIED -> Device Passkey */}
              <button
                type="button"
                disabled={authBusy !== null}
                onClick={() => void handleWebAuthnPasskey()}
                aria-label="Authenticate with Device Passkey"
                style={{ left: '56.6%', top: '83.2%', width: '13.4%', height: '10.2%' }}
                className={`group absolute z-20 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] transition-all disabled:opacity-60 ${
                  showTouchspotMap
                    ? 'border border-[#d4af37]/65 bg-[#d4af37]/10'
                    : 'border border-transparent hover:border-[#d4af37]/80 hover:bg-[#d4af37]/10'
                }`}
              >
                <span
                  className={`pointer-events-none absolute left-1/2 -translate-x-1/2 -top-7 transition-opacity inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#050a14]/92 border border-[#d4af37]/60 text-[10px] md:text-[11px] font-mono text-[#d4af37] whitespace-nowrap shadow-md ${
                    showTouchspotMap || authBusy === 'passkey'
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                  }`}
                >
                  <KeyRound className="w-3 h-3 text-[#d4af37]" />
                  {authBusy === 'passkey' ? 'Passkey...' : 'Passkey'}
                </span>
              </button>
            </>
          )}

          {/* ALTERNATE REALM SCENE ARCHITECTURAL HOTSPOT TRIGGERS */}
          {activeScene.hotspots &&
            activeScene.hotspots.map((spot) => {
              const accentClass =
                spot.tone === 'emerald'
                  ? 'border-emerald-400/75 text-emerald-200'
                  : spot.tone === 'gold'
                    ? 'border-[#d4af37]/80 text-[#d4af37]'
                    : 'border-cyan-400/80 text-cyan-200';
              const pingClass =
                spot.tone === 'emerald'
                  ? 'bg-emerald-400/50'
                  : spot.tone === 'gold'
                    ? 'bg-[#d4af37]/50'
                    : 'bg-cyan-400/50';
              const coreClass =
                spot.tone === 'emerald'
                  ? 'bg-emerald-300 border-emerald-100'
                  : spot.tone === 'gold'
                    ? 'bg-[#d4af37] border-amber-100'
                    : 'bg-cyan-300 border-cyan-100';

              return (
                <button
                  key={spot.id}
                  type="button"
                  disabled={authBusy !== null}
                  onClick={() => triggerRealmHotspot(spot)}
                  style={{ left: `${spot.xPct}%`, top: `${spot.yPct}%` }}
                  aria-label={spot.label}
                  className="group absolute z-20 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
                >
                  <span className="relative flex h-9 w-9 items-center justify-center">
                    <span
                      className={`absolute inline-flex h-full w-full rounded-full animate-ping ${pingClass}`}
                    />
                    <span
                      className={`relative inline-flex h-4 w-4 rotate-45 border shadow-[0_0_18px_rgba(34,211,238,0.85)] transition-transform group-hover:scale-125 ${coreClass}`}
                    />
                  </span>
                  <span
                    className={`px-2.5 py-1 bg-[#050912]/92 backdrop-blur-md border text-[11px] font-mono whitespace-nowrap shadow-lg transition-opacity ${accentClass} ${
                      showTouchspotMap
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                    }`}
                  >
                    {spot.label}
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      {/* TOP-LEFT FLOATING CINEMATIC SCENE SWITCHER */}
      <div className="fixed top-3.5 left-3.5 right-[230px] sm:right-auto z-30 flex items-center gap-1 overflow-x-auto max-w-[calc(100vw-250px)] sm:max-w-[62vw] rounded-2xl apple-vibrancy border border-white/14 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.58)]">
        {GATE_SCENES.map((scene) => {
          const isActive = scene.id === activeSceneId;
          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => {
                setActiveSceneId(scene.id);
                spawnBurst(35, 45, 'gold', 'rune-ring');
                if (soundEnabled) playSubtleChime(280, 440, 0.18);
              }}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-mono transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer border ${
                isActive
                  ? 'bg-[#d4af37]/20 text-[#e5c158] border-[#d4af37]/55 font-semibold'
                  : 'text-neutral-300 hover:text-white border-transparent hover:bg-white/[0.06]'
              }`}
            >
              {scene.label}
            </button>
          );
        })}
      </div>

      {/* TOP-RIGHT FLOATING UTILITY BAR */}
      <div className="fixed top-3.5 right-3.5 z-30 flex items-center gap-1 rounded-2xl apple-vibrancy border border-white/14 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.58)]">
        <button
          type="button"
          onClick={() => setLoginTableOpen((v) => !v)}
          aria-pressed={loginTableOpen}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-mono transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer border ${
            loginTableOpen
              ? 'bg-[#d4af37]/20 text-[#e5c158] border-[#d4af37]/55'
              : 'text-neutral-300 hover:text-white border-transparent hover:bg-white/[0.06]'
          }`}
        >
          <Table2 className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Auth Table</span>
        </button>
        <button
          type="button"
          onClick={() => setContextHudOpen((v) => !v)}
          aria-pressed={contextHudOpen}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-mono transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer border ${
            contextHudOpen
              ? 'bg-emerald-400/18 text-emerald-200 border-emerald-400/45'
              : 'text-neutral-300 hover:text-white border-transparent hover:bg-white/[0.06]'
          }`}
        >
          <Compass className="w-3.5 h-3.5 text-emerald-300" />
          <span className="hidden xl:inline">Context</span>
        </button>
        <button
          type="button"
          onClick={() => setShowTouchspotMap((v) => !v)}
          aria-pressed={showTouchspotMap}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-mono transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer border ${
            showTouchspotMap
              ? 'bg-cyan-400/18 text-cyan-200 border-cyan-400/50'
              : 'text-neutral-300 hover:text-white border-transparent hover:bg-white/[0.06]'
          }`}
        >
          <Target className="w-3.5 h-3.5 text-cyan-300" />
          <span className="hidden lg:inline">Hotspots</span>
        </button>
        <button
          type="button"
          onClick={handleToggleFullScreen}
          aria-pressed={isFullScreen}
          aria-label={isFullScreen ? 'Exit full screen' : 'Expand to full screen'}
          className={`inline-flex items-center gap-1.5 px-2 py-1.5 rounded-xl text-[11px] font-mono transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer border ${
            isFullScreen
              ? 'bg-[#d4af37]/20 text-[#e5c158] border-[#d4af37]/55'
              : 'text-neutral-300 hover:text-white border-transparent hover:bg-white/[0.06]'
          }`}
        >
          {isFullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span className="hidden xl:inline">{isFullScreen ? 'Exit' : 'Full'}</span>
        </button>
        <button
          type="button"
          onClick={handleToggleSound}
          aria-label={soundEnabled ? 'Mute gate audio' : 'Enable gate audio'}
          className="p-1.5 rounded-xl text-neutral-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => openVideoOverlay('preview', agentIdentity.trim() || 'Sovereign Gate')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-mono text-neutral-200 hover:text-[#e5c158] hover:bg-white/[0.06] transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Film className="w-3.5 h-3.5 text-[#d4af37]" />
          <span className="hidden sm:inline">Intro</span>
        </button>
      </div>

      {/* LIVE FULL-SCREEN GATE & REALM CONTEXT HUD (Bottom-Left) */}
      {contextHudOpen && !floatingNotice && (
        <section
          aria-label="Active Realm and Authorization Context"
          className="hidden sm:block fixed bottom-4 left-4 z-25 max-w-sm rounded-2xl apple-vibrancy-strong border border-white/14 px-4 py-3.5"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#d4af37]">
              <Compass className="w-3 h-3 text-cyan-300 shrink-0" />
              <span>{activeScene.label} · Context</span>
            </div>
            <button
              type="button"
              onClick={() => setContextHudOpen(false)}
              aria-label="Hide context card"
              className="p-0.5 rounded-md text-neutral-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <div className="pt-2 space-y-1.5">
            <div className="font-display text-sm font-semibold text-white">
              {activeScene.subtitle}
            </div>
            <p className="text-[11px] text-neutral-300 leading-relaxed">
              {activeScene.contextNote}
            </p>
            <div className="pt-1.5 border-t border-white/10 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-neutral-400 tabular-nums">
              <span className="text-cyan-300">01 Gate Auth</span>
              <span aria-hidden="true">→</span>
              <span>02 Transition</span>
              <span aria-hidden="true">→</span>
              <span>03 Bifrost Empire</span>
              <span aria-hidden="true">→</span>
              <span className="text-[#d4af37]">04 Castle</span>
            </div>
          </div>
        </section>
      )}

      {/* FLOATING OBSIDIAN-GLASS USERNAME & PASSWORD AUTH TABLE + OPERATOR DIRECTORY TABLE */}
      {loginTableOpen && (
        <aside
          aria-label="Sword and Stone Username and Password Authentication Table"
          className="fixed z-30 left-3.5 right-3.5 bottom-3.5 sm:left-auto sm:right-6 sm:top-16 sm:bottom-6 sm:w-[440px] flex items-end sm:items-center pointer-events-none"
        >
          <div className="pointer-events-auto w-full max-h-[76dvh] sm:max-h-[calc(100dvh-5.5rem)] overflow-y-auto rounded-2xl apple-vibrancy-strong border border-white/16">
            {/* Table Header Bar */}
            <div className="px-4 py-3.5 border-b border-white/10 bg-white/[0.03] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-300">
                  <Lock className="w-3 h-3 text-[#d4af37] shrink-0" />
                  <span>Camelot-OS · Auth2 Gate</span>
                </div>
                <h1 className="font-display text-base sm:text-lg font-semibold text-white tracking-wide truncate">
                  Sword &amp; Stone Credentials Table
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setLoginTableOpen(false)}
                aria-label="Minimize Credentials Table to view full artwork"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Inline Auth Error */}
            {authError && (
              <div
                role="alert"
                className="mx-4 mt-3 flex items-center justify-between gap-2 px-3 py-2 bg-rose-950/55 border border-rose-500/55 text-rose-200 text-xs"
              >
                <span className="leading-snug">{authError}</span>
                <button
                  type="button"
                  onClick={() => setAuthError(null)}
                  aria-label="Dismiss error"
                  className="text-rose-300 hover:text-white shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* PRIMARY USERNAME & PASSWORD CREDENTIALS TABLE */}
            <form onSubmit={(e) => void handleAccessCamelotSubmit(e)} className="p-4 space-y-3">
              <div className="rounded-xl border border-white/12 bg-[#04070e]/75 overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/[0.04] font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-400">
                      <th className="py-2 px-3 w-[108px]">Field</th>
                      <th className="py-2 px-3">Operator Credential</th>
                      <th className="py-2 px-2.5 text-right w-[68px]">Mode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 text-xs">
                    {/* Username Row */}
                    <tr>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-cyan-200 whitespace-nowrap align-middle">
                        <label htmlFor="gate-table-username">Username</label>
                      </td>
                      <td className="py-2 px-2 align-middle">
                        <input
                          ref={identityInputRef}
                          id="gate-table-username"
                          type="text"
                          autoComplete="username"
                          value={agentIdentity}
                          onFocus={() => spawnBurst(32, 44, 'cyan', 'rune-ring')}
                          onChange={(e) => {
                            setAgentIdentity(e.target.value);
                            if (authError) setAuthError(null);
                          }}
                          placeholder="Agent Identity"
                          className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#070d18] border border-white/15 focus:border-cyan-300 text-xs sm:text-sm text-white placeholder:text-neutral-500 focus:outline-none transition-colors"
                        />
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono text-[10px] text-neutral-400 whitespace-nowrap align-middle">
                        Auth2
                      </td>
                    </tr>

                    {/* Password Row */}
                    <tr>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-cyan-200 whitespace-nowrap align-middle">
                        <label htmlFor="gate-table-password">Password</label>
                      </td>
                      <td className="py-2 px-2 align-middle">
                        <div className="relative flex items-center">
                          <input
                            ref={passInputRef}
                            id="gate-table-password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={accessPass}
                            onFocus={() => spawnBurst(32, 52, 'gold', 'rune-ring')}
                            onChange={(e) => {
                              setAccessPass(e.target.value);
                              if (authError) setAuthError(null);
                            }}
                            placeholder="Access Pass"
                            className="w-full min-h-[36px] pl-2.5 pr-8 rounded-lg bg-[#070d18] border border-white/15 focus:border-cyan-300 text-xs sm:text-sm text-white placeholder:text-neutral-500 focus:outline-none transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2 p-1 text-neutral-400 hover:text-cyan-200 cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono text-[10px] text-emerald-400 whitespace-nowrap align-middle">
                        scrypt
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Primary Submit Trigger */}
              <button
                type="submit"
                disabled={authBusy !== null}
                className="w-full min-h-[42px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-xs font-semibold tracking-[0.16em] uppercase bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] shadow-[0_8px_28px_rgba(212,175,55,0.28)] transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {authBusy === 'auth2' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Verifying Credentials...
                  </>
                ) : (
                  <>
                    Access Camelot
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* Secondary Biometric & Federated Auth Triggers */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={authBusy !== null}
                  onClick={() => void handleGoogleSignIn()}
                  className="min-h-[38px] px-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold bg-white hover:bg-neutral-100 text-[#080b10] transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {authBusy === 'google' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.09A12 12 0 0 0 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.29 14.29A7.18 7.18 0 0 1 4.92 12c0-.8.14-1.57.37-2.29V6.62H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l4-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l4 3.09c.94-2.84 3.59-4.94 6.71-4.94z"
                      />
                    </svg>
                  )}
                  Google
                </button>
                <button
                  type="button"
                  disabled={authBusy !== null}
                  onClick={() => void createQrChallenge()}
                  className="min-h-[38px] px-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 text-[11px] font-medium border border-cyan-400/40 bg-cyan-400/10 hover:bg-cyan-400/18 text-cyan-100 transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {authBusy === 'qr' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <QrCode className="w-3.5 h-3.5 text-cyan-300" />
                  )}
                  QR Face-ID
                </button>
                <button
                  type="button"
                  disabled={authBusy !== null}
                  onClick={() => void handleWebAuthnPasskey()}
                  className="min-h-[38px] px-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 text-[11px] font-medium border border-[#d4af37]/40 bg-[#d4af37]/10 hover:bg-[#d4af37]/18 text-[#e5c158] transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Passkey
                </button>
              </div>
            </form>

            {/* REGISTERED OPERATORS TABLE (Safe Non-Secret Credentials Registry) */}
            <div className="px-4 pb-4 space-y-2.5 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-300">
                  <UserCheck className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Operator Registry</span>
                  <span className="text-neutral-500 tabular-nums">({credentialRows.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRegisterRowOpen((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono border border-cyan-400/45 bg-[#091525] hover:border-cyan-300 text-cyan-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {registerRowOpen ? <X className="w-3 h-3" /> : <UserPlus className="w-3 h-3" />}
                  {registerRowOpen ? 'Close' : 'Add Operator'}
                </button>
              </div>

              {/* Inline Register New Username & Password Form */}
              {registerRowOpen && (
                <form
                  onSubmit={(e) => void handleRegisterOperator(e)}
                  className="p-2.5 border border-cyan-400/35 bg-[#07101d] space-y-2"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="New Username"
                      aria-label="New Operator Username"
                      className="px-2.5 py-1.5 text-xs bg-[#040811] border border-white/15 focus:border-cyan-300 text-white placeholder:text-neutral-500 focus:outline-none"
                    />
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New Password"
                      aria-label="New Operator Password"
                      className="px-2.5 py-1.5 text-xs bg-[#040811] border border-white/15 focus:border-cyan-300 text-white placeholder:text-neutral-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={newMemberGroup}
                      onChange={(e) => setNewMemberGroup(e.target.value)}
                      aria-label="Operator Role"
                      className="flex-1 px-2.5 py-1.5 text-xs bg-[#040811] border border-white/15 text-neutral-200 focus:border-cyan-300 focus:outline-none"
                    >
                      <option value="Super Admin">Super Admin</option>
                      <option value="Empire Architect">Empire Architect</option>
                      <option value="Sentinel Operator">Sentinel Operator</option>
                    </select>
                    <button
                      type="submit"
                      disabled={registerBusy}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-cyan-400 hover:bg-cyan-300 text-[#080b10] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {registerBusy ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </form>
              )}

              {/* Registered Operators Table */}
              <div className="rounded-xl border border-white/10 bg-[#04070e]/75 max-h-36 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/[0.04] font-mono text-[10px] uppercase tracking-[0.14em] text-neutral-400">
                      <th className="py-1.5 px-2.5">Username</th>
                      <th className="py-1.5 px-2">Role</th>
                      <th className="py-1.5 px-2">Status</th>
                      <th className="py-1.5 px-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8 text-[11px]">
                    {credentialsLoading && credentialRows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-3 px-3 text-center text-neutral-500 font-mono">
                          Loading operator registry...
                        </td>
                      </tr>
                    ) : credentialRows.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-3 px-3 text-neutral-400 leading-relaxed">
                          First-run gate ready: sign in above or click <span className="text-cyan-300">Add Operator</span> to claim your first salted Auth2 credential.
                        </td>
                      </tr>
                    ) : (
                      credentialRows.map((row) => (
                        <tr key={row.identity} className="hover:bg-white/[0.03] transition-colors">
                          <td className="py-2 px-2.5 font-mono text-white font-medium truncate max-w-[125px]">
                            {row.identity}
                          </td>
                          <td className="py-2 px-2 text-neutral-400 truncate max-w-[110px]">
                            {row.memberGroup}
                          </td>
                          <td className="py-2 px-2 font-mono text-[10px]">
                            <span
                              className={
                                row.status === 'Active' ? 'text-emerald-400' : 'text-[#d4af37]'
                              }
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setAgentIdentity(row.identity);
                                setAuthError(null);
                                spawnBurst(32, 48, 'cyan', 'rune-ring');
                                focusLoginTable('password');
                              }}
                              className="px-2 py-0.5 rounded-md text-[10px] font-mono border border-[#d4af37]/45 text-[#e5c158] hover:bg-[#d4af37] hover:text-[#080b10] transition-colors cursor-pointer"
                            >
                              Fill
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* Floating Banner / Attestation Toast */}
      {floatingNotice && (
        <div
          role="status"
          className={`fixed bottom-5 left-5 z-30 max-w-sm px-4 py-3.5 rounded-2xl apple-vibrancy-strong border animate-tab-fade-enter ${
            floatingNotice.tone === 'emerald'
              ? 'border-emerald-400/45'
              : floatingNotice.tone === 'cyan'
                ? 'border-cyan-400/45'
                : 'border-[#d4af37]/45'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <div
                className={`font-mono text-[11px] uppercase tracking-[0.16em] ${
                  floatingNotice.tone === 'emerald'
                    ? 'text-emerald-300'
                    : floatingNotice.tone === 'cyan'
                      ? 'text-cyan-300'
                      : 'text-[#d4af37]'
                }`}
              >
                {floatingNotice.title}
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">{floatingNotice.detail}</p>
            </div>
            <button
              type="button"
              onClick={() => setFloatingNotice(null)}
              aria-label="Close notice"
              className="text-neutral-400 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Authorization Approved Portal Rune Surge Flash (420ms bridge into Full-Screen Video) */}
      {portalSurge && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 pointer-events-none flex items-center justify-center bg-[#040812]/40"
        >
          <div className="portal-surge-burst w-[60vmin] h-[60vmin] rounded-full border-2 border-[#d4af37] bg-[radial-gradient(circle,rgba(34,211,238,0.45)_0%,rgba(212,175,55,0.22)_45%,transparent_72%)] shadow-[0_0_90px_rgba(34,211,238,0.65)]" />
        </div>
      )}

      {/* Edge Device QR + Phone Facial Biometric Modal */}
      {qrModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/78 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edge-qr-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQrModalOpen(false);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl apple-vibrancy-strong border border-cyan-400/30 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/10 bg-white/[0.03] flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-cyan-300">
                  Edge Device Pairing · Phone Facial Biometrics
                </div>
                <h2 id="edge-qr-modal-title" className="font-display text-base font-semibold text-white">
                  Scan QR on Phone for Face-ID Unlock
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                aria-label="Close QR Edge Access modal"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white border border-white/10 bg-white/[0.04] hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {qrError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200">
                  {qrError}
                </div>
              )}

              {qrChallenge && (
                <>
                  <div className="flex flex-col sm:flex-row items-center gap-5">
                    <div className="p-2.5 rounded-xl bg-white border border-white/20 shrink-0 shadow-lg">
                      <img
                        src={qrChallenge.qrDataUrl}
                        alt="QR code for mobile edge facial biometric verification"
                        className="w-44 h-44 block"
                      />
                    </div>

                    <div className="space-y-3 text-xs flex-1 min-w-0">
                      <div className="space-y-1">
                        <div className="font-mono text-neutral-400">Live Status</div>
                        <div className="flex items-center gap-2 font-medium text-white">
                          {qrChallenge.status === 'scanned' ? (
                            <>
                              <ScanFace className="w-4 h-4 text-cyan-300 shrink-0" />
                              <span className="text-cyan-200">
                                Phone Connected — Running Face Scan
                              </span>
                            </>
                          ) : qrChallenge.status === 'expired' ? (
                            <>
                              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                              <span className="text-amber-200">Challenge Expired</span>
                            </>
                          ) : (
                            <>
                              <Smartphone className="w-4 h-4 text-[#d4af37] shrink-0" />
                              <span>Waiting for Phone QR Scan...</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-white/10 pt-2.5 font-mono text-neutral-400 tabular-nums">
                        <span>Expires in</span>
                        <span className="text-white">{formatClock(qrSecondsLeft)}</span>
                      </div>

                      <ol className="space-y-1 text-neutral-300 leading-relaxed list-decimal list-inside">
                        <li>Point your phone camera at this QR code.</li>
                        <li>Complete the front-camera facial scan on your phone.</li>
                        <li>Cinematic transition launches automatically once verified.</li>
                      </ol>
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyQrLink()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 bg-[#101826] hover:border-white/30 text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {qrCopied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {qrCopied ? 'Copied Link' : 'Copy Phone Link'}
                      </button>
                      <a
                        href={qrChallenge.verifyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-cyan-400/35 bg-[#0c1a2c] hover:border-cyan-300 text-cyan-100 whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open Face Scanner
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => void createQrChallenge()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 bg-[#101826] hover:border-[#d4af37]/60 text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#d4af37]" />
                      Refresh QR
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STAGE 2: Full-Screen Auto-Playing Cinematic MP4 Transition with Always-Accessible Corner Skip Intro */}
      {videoOverlayOpen && (
        <div
          className="fixed inset-0 z-50 w-screen h-dvh bg-black cinematic-video-enter"
          role="dialog"
          aria-modal="true"
          aria-label="Camelot-OS Cinematic Transition Video"
        >
          <video
            ref={videoRef}
            src={SHOPIFY_INTRO_VIDEO_URL}
            playsInline
            autoPlay
            muted={!soundEnabled}
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur)) setVideoDurationSec(dur);
            }}
            onTimeUpdate={(e) => {
              setVideoCurrentSec(e.currentTarget.currentTime);
            }}
            onPlay={() => setVideoPlaying(true)}
            onPause={() => setVideoPlaying(false)}
            onEnded={handleVideoEnded}
            onError={() =>
              setVideoError(
                'Unable to stream the cinematic transition MP4 right now. Continue directly into the Tenant ID Sigil Carousel.',
              )
            }
            className="w-full h-full object-cover bg-black"
          />

          {/* Subtle Top-Left Sovereign Authorization Caption */}
          <div className="pointer-events-none absolute top-5 left-5 sm:top-6 sm:left-6 z-20 flex items-center gap-2.5 rounded-xl apple-vibrancy border border-white/14 px-3.5 py-2">
            {overlayIntent === 'auth' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <Film className="w-4 h-4 text-[#d4af37] shrink-0" />
            )}
            <div className="font-mono text-[11px] tracking-[0.14em] uppercase text-neutral-200">
              {grantingAccess
                ? 'Opening Tenant ID Sigil Carousel...'
                : overlayIntent === 'auth'
                  ? `Authorized · ${authorizedOperator}`
                  : 'Camelot-OS Citadel Briefing'}
            </div>
          </div>

          {/* Subtle Bottom-Left Minimal Playback Controls */}
          <div className="absolute bottom-6 left-6 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={togglePlayPause}
              aria-label={videoPlaying ? 'Pause transition video' : 'Play transition video'}
              className="p-2.5 rounded-xl apple-vibrancy hover:bg-white/[0.12] border border-white/16 text-neutral-200 hover:text-white transition-all apple-press cursor-pointer"
            >
              {videoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundEnabled ? 'Mute video audio' : 'Unmute video audio'}
              className="p-2.5 rounded-xl apple-vibrancy hover:bg-white/[0.12] border border-white/16 text-neutral-200 hover:text-white transition-all apple-press cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleReplayVideo}
              aria-label="Replay cinematic video"
              className="p-2.5 rounded-xl apple-vibrancy hover:bg-white/[0.12] border border-white/16 text-neutral-200 hover:text-white transition-all apple-press cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            {overlayIntent === 'preview' && (
              <button
                type="button"
                onClick={closeOverlay}
                className="px-3.5 py-2 rounded-xl text-xs font-mono apple-vibrancy hover:bg-white/[0.12] border border-white/16 text-neutral-200 hover:text-white transition-all apple-press cursor-pointer whitespace-nowrap shrink-0"
              >
                Return to Gate
              </button>
            )}
            <span className="hidden sm:inline font-mono text-[11px] text-neutral-300/80 tabular-nums pl-1">
              {formatClock(videoCurrentSec)} / {formatClock(videoDurationSec)}
            </span>
          </div>

          {/* Subtle Always-Accessible Bottom-Right Corner "Skip Intro" Overlay */}
          {!videoError && (
            <button
              type="button"
              onClick={handleSkipIntroNow}
              aria-label="Skip intro video and enter Tenant ID Sigil Carousel"
              className="absolute bottom-6 right-6 z-20 inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium tracking-wide text-neutral-100 hover:text-white apple-vibrancy hover:bg-white/[0.14] border border-white/20 hover:border-[#d4af37]/75 transition-all apple-press cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
            >
              Skip Intro
              <ArrowRight className="w-3.5 h-3.5 text-[#d4af37]" />
            </button>
          )}

          {/* Subtle 2px Bottom Progress Hairline */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-white/12 z-20">
            <div
              style={{ width: `${progressPct}%` }}
              className="h-full bg-gradient-to-r from-cyan-400 via-[#d4af37] to-amber-300 transition-[width] duration-150"
            />
          </div>

          {/* Graceful Playback Fallback */}
          {videoError && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black/90 p-6 text-center">
              <ShieldCheck className="w-9 h-9 text-[#d4af37]" />
              <p className="text-sm text-neutral-200 max-w-md">{videoError}</p>
              <button
                type="button"
                onClick={handleSkipIntroNow}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer"
              >
                Enter Tenant ID Sigil Carousel
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
