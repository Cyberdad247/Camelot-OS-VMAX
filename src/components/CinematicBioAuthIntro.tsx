import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Film,
  KeyRound,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

export const SHOPIFY_INTRO_VIDEO_URL =
  'https://cdn.shopify.com/videos/c/o/v/be7aa2ea96ac4d3d86204a6dd0996846.mp4';

export const SWORD_AND_STONE_GATE_PNG =
  '/assets/aistudio/1788156461914-01a0566d-5413-7844-b215-dd24db02cb2a_5bd08a57.png';

interface CinematicBioAuthIntroProps {
  onUnlocked: (method: 'biometric-scan' | 'webauthn-passkey' | 'skip') => void;
}

type OverlayIntent = 'preview' | 'auth';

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
  const [agentIdentity, setAgentIdentity] = useState('');
  const [accessPass, setAccessPass] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [statusMessage, setStatusMessage] = useState(
    'Click the Excalibur Sword & Stone centerpiece or submit Sword & Stone Login to launch the Sovereign Intro Video.',
  );
  const [notice, setNotice] = useState<string | null>(null);

  const [videoOverlayOpen, setVideoOverlayOpen] = useState(false);
  const [overlayIntent, setOverlayIntent] = useState<OverlayIntent>('preview');
  const [authorizedOperator, setAuthorizedOperator] = useState('Arch-Sovereign');
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoCurrentSec, setVideoCurrentSec] = useState(0);
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [grantingAccess, setGrantingAccess] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const unlockTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (unlockTimerRef.current !== null) {
        window.clearTimeout(unlockTimerRef.current);
      }
    };
  }, []);

  const closeOverlay = useCallback(() => {
    if (videoRef.current) {
      videoRef.current.pause();
    }
    setVideoOverlayOpen(false);
    setVideoPlaying(false);
    setGrantingAccess(false);
  }, []);

  useEffect(() => {
    if (!videoOverlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeOverlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [videoOverlayOpen, closeOverlay]);

  const openVideoOverlay = (intent: OverlayIntent, operatorLabel?: string) => {
    setNotice(null);
    setVideoError(null);
    setGrantingAccess(false);
    setOverlayIntent(intent);
    if (operatorLabel) {
      setAuthorizedOperator(operatorLabel);
    }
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
          // Retry muted if browser blocked unmuted autoplay
          el.muted = true;
          void el
            .play()
            .then(() => setVideoPlaying(true))
            .catch(() => setVideoPlaying(false));
        });
    });
  };

  const handleExcaliburClick = () => {
    setStatusMessage('Excalibur Sword & Stone activated — streaming Sovereign Citadel Intro Video.');
    openVideoOverlay('preview', agentIdentity.trim() || 'Excalibur Beacon');
  };

  const handleAccessCamelotSubmit = (e: FormEvent) => {
    e.preventDefault();
    const operator = agentIdentity.trim() || 'Arch-Sovereign';
    const hasPass = accessPass.trim().length > 0;
    setAuthorizedOperator(operator);
    setStatusMessage(
      hasPass
        ? `Sword & Stone credentials sealed for ${operator} — playing Sovereign Intro Video.`
        : `Authorizing ${operator} via Sovereign Gate — playing Intro Video before Tenant Carousel.`,
    );
    openVideoOverlay('auth', operator);
  };

  const handleWebAuthnPasskey = async () => {
    setNotice(null);
    if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) {
      setNotice('Device passkeys are unavailable in this browser. Launching Sovereign Intro Video.');
      openVideoOverlay('auth', agentIdentity.trim() || 'Device Operator');
      return;
    }

    setStatusMessage('Awaiting device passkey confirmation...');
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
      if (soundEnabled) playSubtleChime(440, 880, 0.3);
      onUnlocked('webauthn-passkey');
    } catch {
      setNotice(
        'Passkey prompt dismissed or restricted by embedded frame. Use the Sword & Stone Gate or Excalibur hotspot.',
      );
      setStatusMessage('Ready at the Sword & Stone Gate.');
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

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (videoRef.current) {
        videoRef.current.muted = !next;
      }
      return next;
    });
  };

  const handleVideoEnded = () => {
    setVideoPlaying(false);
    if (overlayIntent === 'auth') {
      setGrantingAccess(true);
      if (soundEnabled) playSubtleChime(440, 880, 0.34);
      unlockTimerRef.current = window.setTimeout(() => {
        onUnlocked('biometric-scan');
      }, 420);
    }
  };

  const progressPct =
    videoDurationSec > 0 ? Math.min(100, (videoCurrentSec / videoDurationSec) * 100) : 0;

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#04060a] text-white flex flex-col justify-between select-none">
      {/* Top 3-Zone Header */}
      <header className="relative z-20 flex items-center justify-between gap-4 px-5 sm:px-8 py-3.5 border-b border-white/10 bg-[#05080f]/95">
        <span className="font-display text-base sm:text-lg font-semibold tracking-[0.2em] text-white whitespace-nowrap shrink-0">
          Camelot-OS
        </span>

        <div className="hidden lg:flex items-center gap-3 text-xs text-neutral-400">
          <span>01 Kernel</span>
          <span aria-hidden="true">·</span>
          <span>02 Forge</span>
          <span aria-hidden="true">·</span>
          <span>03 Vault</span>
          <span aria-hidden="true">·</span>
          <span>04 Kinetic</span>
          <span aria-hidden="true">·</span>
          <span>05 Infrastructure</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundEnabled ? 'Mute intro audio' : 'Enable intro audio'}
            className="p-2 text-neutral-300 hover:text-white border border-white/12 bg-[#0b1017] transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => openVideoOverlay('preview', agentIdentity.trim() || 'Sovereign Gate')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-100 hover:text-white border border-cyan-400/35 bg-[#0b1017] hover:border-cyan-300/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Film className="w-3.5 h-3.5 text-[#d4af37]" />
            <span className="hidden sm:inline">Watch Intro Video</span>
            <span className="sm:hidden">Intro Video</span>
          </button>
          <button
            type="button"
            onClick={() => void handleWebAuthnPasskey()}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-200 hover:text-white border border-white/15 bg-[#0b1017] hover:border-[#d4af37]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 text-cyan-300" />
            Device Passkey
          </button>
          <button
            type="button"
            onClick={() => onUnlocked('skip')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-300 hover:text-white border border-white/15 bg-[#0b1017] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Skip Intro
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Center Stage: Coordinate-Locked 16:9 Sword & Stone PNG Interactive Gate */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-3 sm:px-6 py-4">
        <div className="w-full max-w-[1440px] mx-auto space-y-3">
          <div className="relative w-full aspect-video bg-[#04060a] border border-white/12 shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
            <img
              src={SWORD_AND_STONE_GATE_PNG}
              alt="Camelot-OS Sword and Stone Login Gate"
              referrerPolicy="no-referrer"
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover select-none"
            />

            {/* Hotspot 1: Excalibur Sword & Stone Centerpiece -> Launches Shopify MP4 Intro Video */}
            <button
              type="button"
              onClick={handleExcaliburClick}
              aria-label="Activate Excalibur Sword and Stone centerpiece to play Camelot Intro Video"
              style={{
                left: '21.5%',
                top: '10%',
                width: '21%',
                height: '63%',
              }}
              className="group absolute z-20 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] transition-all"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[22%] top-[6%] bottom-[16%] rounded-full border border-cyan-400/0 group-hover:border-cyan-300/65 group-hover:shadow-[0_0_32px_rgba(34,211,238,0.45)] transition-all duration-300"
              />
              <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-2 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#060b14]/92 border border-cyan-400/60 text-[11px] font-mono text-cyan-200 whitespace-nowrap shadow-lg">
                <Play className="w-3 h-3 text-[#d4af37] fill-current" />
                Play Intro Video
              </span>
            </button>

            {/* Hotspot 2: Mapped Sword & Stone HUD Login Form (Desktop / Tablet >= 640px) */}
            <form
              onSubmit={handleAccessCamelotSubmit}
              className="hidden sm:block"
              aria-label="Sword and Stone Login"
            >
              {/* Agent Identity Field aligned inside painted HUD box (clears left icon) */}
              <label htmlFor="sword-stone-identity" className="sr-only">
                Agent Identity
              </label>
              <input
                id="sword-stone-identity"
                type="text"
                autoComplete="username"
                value={agentIdentity}
                onChange={(e) => setAgentIdentity(e.target.value)}
                placeholder="Agent Identity"
                style={{
                  left: '64.4%',
                  top: '39.0%',
                  width: '22.8%',
                  height: '5.5%',
                }}
                className="absolute z-20 px-2.5 bg-[#060d18]/92 focus:bg-[#071120] text-xs md:text-sm text-white placeholder:text-neutral-400 border border-transparent focus:border-cyan-300/75 focus:outline-none transition-colors"
              />

              {/* Access Pass Field aligned inside painted HUD box (clears left key icon) */}
              <label htmlFor="sword-stone-pass" className="sr-only">
                Access Pass
              </label>
              <input
                id="sword-stone-pass"
                type="password"
                autoComplete="current-password"
                value={accessPass}
                onChange={(e) => setAccessPass(e.target.value)}
                placeholder="Access Pass"
                style={{
                  left: '64.4%',
                  top: '47.4%',
                  width: '22.8%',
                  height: '5.5%',
                }}
                className="absolute z-20 px-2.5 bg-[#060d18]/92 focus:bg-[#071120] text-xs md:text-sm text-white placeholder:text-neutral-400 border border-transparent focus:border-cyan-300/75 focus:outline-none transition-colors"
              />

              {/* ACCESS CAMELOT Mapped Button */}
              <button
                type="submit"
                aria-label="Access Camelot and trigger sovereign intro video"
                style={{
                  left: '63.8%',
                  top: '55.2%',
                  width: '21.1%',
                  height: '5.8%',
                }}
                className="absolute z-20 cursor-pointer rounded-full bg-transparent hover:bg-cyan-400/12 border border-transparent hover:border-cyan-300/80 hover:shadow-[0_0_24px_rgba(34,211,238,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] transition-all"
              />
            </form>

            {/* Subtle Top-Left Live Indicator Strip */}
            <div className="pointer-events-none hidden md:flex items-center gap-2 absolute top-3 left-3 px-2.5 py-1 bg-[#050912]/80 border border-white/12 text-[11px] font-mono text-neutral-300">
              <Sparkles className="w-3 h-3 text-[#d4af37]" />
              <span>Interactive Gate · Click Excalibur or Access Camelot</span>
            </div>
          </div>

          {/* Mobile (<640px) Ergonomic Touch Fallback Form */}
          <form
            onSubmit={handleAccessCamelotSubmit}
            className="sm:hidden border border-cyan-500/25 bg-[#070d16] p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-xs tracking-[0.2em] uppercase text-cyan-200">
                Sword &amp; Stone Login
              </span>
              <button
                type="button"
                onClick={handleExcaliburClick}
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[#d4af37] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Excalibur Video
              </button>
            </div>
            <input
              type="text"
              value={agentIdentity}
              onChange={(e) => setAgentIdentity(e.target.value)}
              placeholder="Agent Identity"
              aria-label="Agent Identity"
              className="w-full min-h-[44px] px-3 bg-[#040810] border border-cyan-400/30 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-300"
            />
            <input
              type="password"
              value={accessPass}
              onChange={(e) => setAccessPass(e.target.value)}
              placeholder="Access Pass"
              aria-label="Access Pass"
              className="w-full min-h-[44px] px-3 bg-[#040810] border border-cyan-400/30 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-300"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="submit"
                className="min-h-[44px] px-4 text-xs font-semibold tracking-wider uppercase bg-[#d4af37] text-[#080b10] cursor-pointer"
              >
                Access Camelot
              </button>
              <button
                type="button"
                onClick={() => void handleWebAuthnPasskey()}
                className="min-h-[44px] px-3 text-xs font-medium border border-cyan-400/35 bg-[#0b1320] text-cyan-100 cursor-pointer"
              >
                Device Passkey
              </button>
            </div>
          </form>

          {/* Status & Passkey Feedback Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs font-mono text-neutral-400">
            <span className="truncate">{statusMessage}</span>
            {notice && <span className="text-amber-300">{notice}</span>}
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-20 px-5 sm:px-8 py-3 border-t border-white/10 bg-[#05080f]/95 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500">
        <span>Model selects · Camelot resolves · Camelot authorizes · Camelot renders</span>
        <span className="font-mono text-[11px] text-neutral-400">
          Sword &amp; Stone Interactive Gate · Shopify Sovereign Intro Stream
        </span>
      </footer>

      {/* Shopify MP4 Intro Video Overlay Modal */}
      {videoOverlayOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sovereign-intro-video-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeOverlay();
          }}
        >
          <div className="w-full max-w-5xl bg-[#070a10] border border-[#d4af37]/40 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3 border-b border-white/10 bg-[#0a0f18] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#d4af37]">
                  {overlayIntent === 'auth'
                    ? `Sword & Stone Authorization · ${authorizedOperator}`
                    : 'Excalibur Monument · Sovereign Citadel Briefing'}
                </div>
                <h2
                  id="sovereign-intro-video-title"
                  className="font-display text-sm sm:text-base font-semibold text-white truncate"
                >
                  Camelot-OS Intro Video Stream
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {grantingAccess && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono text-emerald-300">
                    <CheckCircle2 className="w-4 h-4" />
                    Entering Carousel...
                  </span>
                )}
                <button
                  type="button"
                  onClick={closeOverlay}
                  aria-label="Return to Sword and Stone Gate"
                  className="p-1.5 text-neutral-400 hover:text-white border border-white/10 bg-[#0d1420] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 16:9 Shopify MP4 Player */}
            <div className="relative w-full aspect-video bg-black">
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
                    'Unable to stream the intro video MP4 right now. You can still enter the Tenant Carousel below.',
                  )
                }
                className="w-full h-full object-contain bg-black"
              />

              {videoError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 p-6 text-center">
                  <ShieldCheck className="w-8 h-8 text-[#d4af37]" />
                  <p className="text-sm text-neutral-200 max-w-md">{videoError}</p>
                  <button
                    type="button"
                    onClick={() => onUnlocked(overlayIntent === 'auth' ? 'biometric-scan' : 'skip')}
                    className="px-4 py-2 text-xs font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
                  >
                    Enter Tenant Carousel
                  </button>
                </div>
              )}
            </div>

            {/* Scrubber & Transport Controls */}
            <div className="px-4 sm:px-5 py-3.5 border-t border-white/10 bg-[#090d15] space-y-3">
              {/* Scrubber Bar */}
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={videoDurationSec || 100}
                  step={0.1}
                  value={videoCurrentSec}
                  aria-label="Seek intro video timeline"
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setVideoCurrentSec(next);
                    if (videoRef.current) {
                      videoRef.current.currentTime = next;
                    }
                  }}
                  style={{
                    background: `linear-gradient(to right, #d4af37 ${progressPct}%, rgba(255,255,255,0.14) ${progressPct}%)`,
                  }}
                  className="flex-1 h-1.5 appearance-none cursor-pointer accent-[#d4af37]"
                />
                <span className="font-mono text-xs text-neutral-300 tabular-nums shrink-0">
                  {formatClock(videoCurrentSec)} / {formatClock(videoDurationSec)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 bg-[#111824] hover:border-[#d4af37]/60 text-white cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {videoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {videoPlaying ? 'Pause' : 'Play'}
                  </button>
                  <button
                    type="button"
                    onClick={handleReplayVideo}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 bg-[#111824] hover:border-white/30 text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Replay
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleSound}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 bg-[#111824] hover:border-white/30 text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    {soundEnabled ? 'Sound On' : 'Muted'}
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={closeOverlay}
                    className="px-3.5 py-2 text-xs font-medium border border-white/15 bg-[#0e141e] hover:text-white text-neutral-300 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Return to Gate
                  </button>
                  <button
                    type="button"
                    onClick={() => onUnlocked(overlayIntent === 'auth' ? 'biometric-scan' : 'skip')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Enter Tenant Carousel
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
