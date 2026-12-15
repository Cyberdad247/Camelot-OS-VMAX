import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Film,
  Fingerprint,
  KeyRound,
  ShieldCheck,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CAMELOT_CITADEL_INTRO_IMG,
  loadCustomVideoSlots,
  saveCustomVideoSlots,
} from '../assets/camelotMediaAssets.ts';

interface CinematicBioAuthIntroProps {
  onUnlocked: (method: 'biometric-scan' | 'webauthn-passkey' | 'skip') => void;
}

type ScanPhase = 'idle' | 'scanning' | 'verifying' | 'granted';

function playSubtleChime(freqStart: number, freqEnd: number, durationSec: number) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqStart, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, ctx.currentTime + durationSec);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec + 0.02);
    window.setTimeout(() => void ctx.close().catch(() => {}), (durationSec + 0.1) * 1000);
  } catch {
    // Ignore autoplay restrictions
  }
}

export function CinematicBioAuthIntro({ onUnlocked }: CinematicBioAuthIntroProps) {
  const [phase, setPhase] = useState<ScanPhase>('idle');
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('Place seal or select passkey to enter Camelot-OS');
  const [passkeyNotice, setPasskeyNotice] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [videoConfigOpen, setVideoConfigOpen] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [introVideoUrl, setIntroVideoUrl] = useState<string | undefined>(
    () => loadCustomVideoSlots().introUrl,
  );
  const [videoLoadFailed, setVideoLoadFailed] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const slots = loadCustomVideoSlots();
    if (slots.introUrl) {
      setVideoUrlInput(slots.introUrl);
    }
  }, []);

  // Subtle gilded-obsidian & cyan cyber-ember shader canvas overlay
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const embers = Array.from({ length: 42 }, (_, idx) => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 0.9 + Math.random() * 1.8,
      vy: 0.18 + Math.random() * 0.42,
      vx: (Math.random() - 0.5) * 0.25,
      color: idx % 3 === 0 ? '#22d3ee' : '#d4af37',
      alpha: 0.18 + Math.random() * 0.42,
    }));

    const draw = (time: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Subtle Bifrost horizon arc
      ctx.save();
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(w / 2, h * 1.08, Math.min(w, h) * 0.78, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.09)';
      ctx.beginPath();
      ctx.arc(w / 2, h * 1.08, Math.min(w, h) * 0.72, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
      ctx.restore();

      for (const e of embers) {
        if (!prefersReduced) {
          e.y -= e.vy;
          e.x += e.vx + Math.sin(time * 0.0008 + e.y * 0.01) * 0.14;
          if (e.y < -10) {
            e.y = h + 10;
            e.x = Math.random() * w;
          }
        }
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fillStyle = e.color;
        ctx.globalAlpha = e.alpha;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
    };
  }, []);

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };

  const runBiometricScan = (method: 'biometric-scan' | 'webauthn-passkey' = 'biometric-scan') => {
    if (phase !== 'idle') return;
    clearTimers();
    setPasskeyNotice(null);
    setPhase('scanning');
    setProgress(24);
    setStatusMessage('Reading sovereign biometric seal...');
    if (soundEnabled) playSubtleChime(220, 440, 0.28);

    timersRef.current.push(
      window.setTimeout(() => {
        setProgress(68);
        setPhase('verifying');
        setStatusMessage('Verifying Five-Pillar authority epoch...');
        if (soundEnabled) playSubtleChime(330, 587, 0.24);
      }, 650),
    );

    timersRef.current.push(
      window.setTimeout(() => {
        setProgress(100);
        setPhase('granted');
        setStatusMessage('Authority seal verified. Opening Tenant Carousel.');
        if (soundEnabled) playSubtleChime(440, 880, 0.34);
      }, 1350),
    );

    timersRef.current.push(
      window.setTimeout(() => {
        onUnlocked(method);
      }, 1900),
    );
  };

  const handleWebAuthnPasskey = async () => {
    if (phase !== 'idle') return;
    setPasskeyNotice(null);

    if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) {
      setPasskeyNotice('Device passkeys are unavailable in this browser. Running biometric scan.');
      runBiometricScan('biometric-scan');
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
            displayName: 'Arch-Sovereign Operator',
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
      runBiometricScan('webauthn-passkey');
    } catch {
      setPasskeyNotice(
        'Passkey prompt dismissed or restricted by embedded frame. Click the Biometric Seal to continue.',
      );
      setStatusMessage('Ready for biometric seal verification');
    }
  };

  const handleSaveVideoUrl = () => {
    const trimmed = videoUrlInput.trim();
    const slots = loadCustomVideoSlots();
    if (!trimmed) {
      delete slots.introUrl;
      saveCustomVideoSlots(slots);
      setIntroVideoUrl(undefined);
      setVideoLoadFailed(false);
      setVideoConfigOpen(false);
      return;
    }
    if (!/^https?:\/\/|^blob:/i.test(trimmed)) return;
    slots.introUrl = trimmed;
    saveCustomVideoSlots(slots);
    setIntroVideoUrl(trimmed);
    setVideoLoadFailed(false);
    setVideoConfigOpen(false);
  };

  const handleLocalVideoFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setIntroVideoUrl(objectUrl);
    setVideoLoadFailed(false);
    setVideoConfigOpen(false);
  };

  const ringCircumference = 2 * Math.PI * 58;
  const ringOffset = ringCircumference - (progress / 100) * ringCircumference;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#06080d] text-white flex flex-col justify-between select-none">
      {/* Background Media Layer: Custom Video Slot OR Animated Arthurian Citadel Artwork */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        {introVideoUrl && !videoLoadFailed ? (
          <video
            key={introVideoUrl}
            src={introVideoUrl}
            autoPlay
            loop
            muted
            playsInline
            onError={() => setVideoLoadFailed(true)}
            className="w-full h-full object-cover opacity-55"
          />
        ) : (
          <img
            src={CAMELOT_CITADEL_INTRO_IMG}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-48 citadel-ken-burns"
          />
        )}
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        <div className="absolute inset-0 camelot-scanlines opacity-55" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#06080d]/85 via-[#06080d]/55 to-[#06080d]/95" />
      </div>

      {/* Top Bar (Clean 3-Zone Contract) */}
      <header className="relative z-20 flex items-center justify-between gap-6 px-6 sm:px-10 py-5 border-b border-white/10">
        <span className="font-display text-lg font-semibold tracking-[0.2em] text-white whitespace-nowrap shrink-0">
          Camelot-OS
        </span>

        <div className="hidden md:flex items-center gap-4 text-xs text-neutral-400">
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

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-label={soundEnabled ? 'Mute intro audio' : 'Enable intro audio'}
            className="p-2 text-neutral-300 hover:text-white border border-white/12 bg-[#0b1017]/85 transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setVideoConfigOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-200 hover:text-white border border-white/12 bg-[#0b1017]/85 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Film className="w-3.5 h-3.5 text-[#d4af37]" />
            Intro Video
          </button>
          <button
            type="button"
            onClick={() => onUnlocked('skip')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-300 hover:text-white border border-white/15 bg-[#0b1017]/85 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Skip Intro
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Custom Intro Video Slot Drawer */}
      {videoConfigOpen && (
        <div className="relative z-30 mx-auto mt-3 w-full max-w-xl px-4">
          <div className="border border-[#d4af37]/40 bg-[#0a0f17]/95 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-white">Custom Title Intro Video Slot</div>
              <button
                type="button"
                onClick={() => setVideoConfigOpen(false)}
                aria-label="Close video slot settings"
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-neutral-400">
              Attach an MP4 or WebM video URL or pick a local clip to play behind the biometric gate. Leave empty to use the animated citadel shader.
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                type="url"
                value={videoUrlInput}
                onChange={(e) => setVideoUrlInput(e.target.value)}
                placeholder="https://example.com/camelot-intro.mp4"
                className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveVideoUrl}
                className="px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] whitespace-nowrap cursor-pointer"
              >
                Apply URL
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#121924] hover:bg-[#1a2434] text-neutral-200 border border-white/15 whitespace-nowrap cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                Local Clip
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleLocalVideoFile}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Center Stage: Title Reveal & Biometric Gate */}
      <main className="relative z-20 flex-1 flex flex-col items-center justify-center px-6 py-10 text-center">
        <div className="max-w-3xl mx-auto space-y-6 animate-page-fade-enter">
          <div className="text-xs font-mono tracking-[0.26em] uppercase text-[#d4af37]">
            Camelot-OS PWA Shell · Excalibur Bio-Auth
          </div>

          <h1 className="font-display text-4xl sm:text-6xl font-semibold tracking-[0.12em] text-white leading-tight">
            Camelot Sovereign Citadel
          </h1>

          <p className="text-sm sm:text-base text-neutral-300 max-w-xl mx-auto leading-relaxed">
            Authorize the PWA Shell via biometric seal or passkey to connect your Hardware Empires (Cybertronia · Excalibur · S26 · Camelot-VPS Hub) and access entitled Cartridges.
          </p>

          {/* Interactive Biometric Seal */}
          <div className="pt-4 flex flex-col items-center gap-5">
            <button
              type="button"
              onClick={() => runBiometricScan('biometric-scan')}
              disabled={phase !== 'idle'}
              aria-label="Verify biometric seal"
              className="group relative w-36 h-36 flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] disabled:cursor-default"
            >
              {/* Outer Engraved Gold Ring */}
              <svg
                className="absolute inset-0 w-full h-full bio-ring-cw"
                viewBox="0 0 140 140"
                aria-hidden="true"
              >
                <circle
                  cx="70"
                  cy="70"
                  r="66"
                  fill="none"
                  stroke="rgba(212, 175, 55, 0.34)"
                  strokeWidth="1"
                  strokeDasharray="10 6 2 6"
                />
              </svg>

              {/* Inner Cybernetic Cyan Progress Ring */}
              <svg
                className="absolute inset-0 w-full h-full -rotate-90"
                viewBox="0 0 140 140"
                aria-hidden="true"
              >
                <circle
                  cx="70"
                  cy="70"
                  r="58"
                  fill="rgba(8, 11, 16, 0.78)"
                  stroke="rgba(255, 255, 255, 0.1)"
                  strokeWidth="2"
                />
                <circle
                  cx="70"
                  cy="70"
                  r="58"
                  fill="none"
                  stroke={phase === 'granted' ? '#10b981' : '#22d3ee'}
                  strokeWidth="2.5"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                />
              </svg>

              {/* Scan Beam during active scan */}
              {(phase === 'scanning' || phase === 'verifying') && (
                <div
                  className="bio-scan-line absolute w-20 h-[2px] bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.9)]"
                  aria-hidden="true"
                />
              )}

              {/* Center Icon */}
              <div className="relative z-10 flex flex-col items-center gap-1">
                {phase === 'granted' ? (
                  <CheckCircle2 className="w-11 h-11 text-emerald-400" />
                ) : phase === 'verifying' ? (
                  <ShieldCheck className="w-11 h-11 text-cyan-300" />
                ) : (
                  <Fingerprint className="w-11 h-11 text-[#d4af37] group-hover:text-cyan-300 transition-colors" />
                )}
                <span className="font-mono text-[10px] tracking-[0.2em] uppercase text-neutral-300 tabular-nums">
                  {phase === 'idle'
                    ? 'Scan'
                    : phase === 'granted'
                      ? 'Verified'
                      : `${progress}%`}
                </span>
              </div>
            </button>

            <div className="text-xs font-mono text-neutral-300 min-h-[18px]">
              {statusMessage}
            </div>

            {passkeyNotice && (
              <div className="max-w-md px-3.5 py-2 text-xs text-amber-200 border border-amber-500/35 bg-amber-950/35">
                {passkeyNotice}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => runBiometricScan('biometric-scan')}
                disabled={phase !== 'idle'}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e2c04f] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Fingerprint className="w-4 h-4" />
                Verify Biometrics
              </button>
              <button
                type="button"
                onClick={() => void handleWebAuthnPasskey()}
                disabled={phase !== 'idle'}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#0e1520] hover:bg-[#162030] text-white border border-cyan-400/35 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4 text-cyan-300" />
                Use Device Passkey
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-20 px-6 sm:px-10 py-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500">
        <span>Model selects · Camelot resolves · Camelot authorizes · Camelot renders</span>
        <span className="font-mono text-[11px] text-neutral-400">
          Bifrost Zero-Trust Gate
        </span>
      </footer>
    </div>
  );
}
