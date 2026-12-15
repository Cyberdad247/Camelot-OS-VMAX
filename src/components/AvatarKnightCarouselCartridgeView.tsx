import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  AudioLines,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Grid,
  Layers,
  Mic,
  Play,
  Plus,
  RotateCw,
  Save,
  Shield,
  Sliders,
  Sparkles,
  Square,
  UserCheck,
  Volume2,
  Wand2,
} from 'lucide-react';
import type {
  ArmorAlloyId,
  CoreColorId,
  EmpireTenantKnightCard,
  EmpireTenantProfile,
  EmpireTenantSession,
  HelmStyleId,
  KnightOmniVoiceConfig,
  KnightOrderName,
  KnightVisualStyle,
  OmniVoiceEngineChoice,
  WorkspaceSectionId,
} from '../shared/types.ts';
import {
  KNIGHT_STYLE_THEMES,
  resolveKnightPortrait,
} from '../assets/camelotMediaAssets.ts';
import { KnightSanctum3DBackground } from './three/KnightSanctum3DBackground.tsx';
import { useGyroscopeTilt } from '../hooks/useGyroscopeTilt.ts';
import { useAssimilationHud } from '../context/AssimilationHudContext.tsx';

interface AvatarKnightCarouselCartridgeViewProps {
  empireSession: EmpireTenantSession;
  onTenantUpdated: (tenant: EmpireTenantProfile) => void;
  onNavigate: (view: WorkspaceSectionId) => void;
}

type SanctumTab = 'roster' | 'voice' | 'forge';

const ROUND_TABLE_ORDERS: Array<'ALL' | KnightOrderName> = [
  'ALL',
  'Order I: Architects',
  'Order II: Compilers',
  'Order III: Builders',
  'Order IV: Foragers',
];

const VOICE_MOODS: Array<{ id: KnightOmniVoiceConfig['mood']; label: string; hint: string }> = [
  { id: 'sovereign', label: 'Sovereign', hint: 'Regal, measured baritone authority' },
  { id: 'tactical', label: 'Tactical', hint: 'Crisp, direct kinetic briefing' },
  { id: 'arcane', label: 'Arcane', hint: 'Deliberate architectural clarity' },
  { id: 'sentinel', label: 'Sentinel', hint: 'Calm, vigilant verification tone' },
  { id: 'warm', label: 'Warm Lead', hint: 'Articulate, human operator cadence' },
];

const OMNI_ENGINES: Array<{
  id: OmniVoiceEngineChoice;
  label: string;
  lane: 1 | 2 | 3;
  costLabel: string;
}> = [
  { id: 'browser_local', label: 'Browser Local TTS', lane: 1, costLabel: 'Free · Instant' },
  { id: 'gemini_tts', label: 'Gemini 3.8 Neural TTS', lane: 2, costLabel: 'Neural WAV · Cached' },
  { id: 'kokoro_onnx', label: 'Kokoro ONNX Local', lane: 1, costLabel: 'Local Edge · Free' },
  { id: 'hitl_premium', label: 'Premium Studio Voice', lane: 3, costLabel: 'HITL Approval Required' },
];

const GEMINI_VOICE_NAMES: KnightOmniVoiceConfig['voiceName'][] = [
  'Charon',
  'Fenrir',
  'Kore',
  'Zephyr',
  'Puck',
];

function getDefaultVoiceConfig(knight: EmpireTenantKnightCard): KnightOmniVoiceConfig {
  return (
    knight.voiceConfig ?? {
      speakerId: `${knight.id}_voice`,
      preferredEngine: 'browser_local',
      voiceName: 'Charon',
      lane: 1,
      mood: 'sovereign',
      pitch: 0.9,
      rate: 0.95,
      hitlRequired: false,
      stylePrompt: `${knight.role} operating inside Camelot-OS with calm, decisive cadence.`,
      signatureQuote: `${knight.name} standing ready at the Round Table.`,
    }
  );
}

export function AvatarKnightCarouselCartridgeView({
  empireSession,
  onTenantUpdated,
  onNavigate,
}: AvatarKnightCarouselCartridgeViewProps) {
  const tenant = empireSession.tenant;
  const activeKnight =
    tenant.knights.find((k) => k.id === tenant.activeKnightId) ?? tenant.knights[0];

  // Sanctum primary controls
  const [activeTab, setActiveTab] = useState<SanctumTab>('roster');
  const [visualStyle, setVisualStyle] = useState<KnightVisualStyle>('hyper-realistic');
  const [viewMode, setViewMode] = useState<'carousel' | 'matrix'>('carousel');
  const [orderFilter, setOrderFilter] = useState<'ALL' | KnightOrderName>('ALL');
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [show3DStage, setShow3DStage] = useState(true);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const waveformRef = useRef<HTMLCanvasElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordTimerRef = useRef<number | null>(null);

  const gyroTilt = useGyroscopeTilt(carouselRef, {
    maxTiltDeg: 14,
    maxParallaxPx: 7,
    damping: 0.14,
  });

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const { dispatchAssimilation } = useAssimilationHud();

  // Voice Configuration state (synced to activeKnight)
  const [voiceDraft, setVoiceDraft] = useState<KnightOmniVoiceConfig>(() =>
    getDefaultVoiceConfig(activeKnight),
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceRouteStatus, setVoiceRouteStatus] = useState<string>(
    'OmniVoice Ready · Lane 1 Local/Free Default',
  );
  const [lastRouteLane, setLastRouteLane] = useState<0 | 1 | 2 | 3>(1);
  const [savingVoice, setSavingVoice] = useState(false);

  // Live microphone sample recorder state (Multivoice VoiceStudio heritage)
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedTakeUrl, setRecordedTakeUrl] = useState<string | null>(null);
  const [recordedTakesCount, setRecordedTakesCount] = useState(0);

  // Live AI Portrait Forge state (for both existing active knight & new forged knight)
  const [forgingPortraitForId, setForgingPortraitForId] = useState<string | null>(null);
  const [forgePreviewUrl, setForgePreviewUrl] = useState<string | null>(null);
  const [knightName, setKnightName] = useState('');
  const [knightCallsign, setKnightCallsign] = useState('');
  const [knightRole, setKnightRole] = useState('');
  const [knightOrder, setKnightOrder] = useState<KnightOrderName>('Order III: Builders');
  const [knightAlloy, setKnightAlloy] = useState<ArmorAlloyId>('obsidian-steel');
  const [knightHelm, setKnightHelm] = useState<HelmStyleId>('sovereign');
  const [knightCore, setKnightCore] = useState<CoreColorId>('luxora-gold');
  const [knightVoiceName, setKnightVoiceName] =
    useState<KnightOmniVoiceConfig['voiceName']>('Charon');
  const [knightDirective, setKnightDirective] = useState('');
  const [knightQuote, setKnightQuote] = useState('');

  useEffect(() => {
    setVoiceDraft(getDefaultVoiceConfig(activeKnight));
  }, [activeKnight]);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${empireSession.sessionToken}`,
    }),
    [empireSession.sessionToken],
  );

  const filteredKnights = useMemo(() => {
    if (orderFilter === 'ALL') return tenant.knights;
    return tenant.knights.filter(
      (k) => (k.order ?? 'Order III: Builders') === orderFilter,
    );
  }, [tenant.knights, orderFilter]);

  const styleMeta = KNIGHT_STYLE_THEMES[visualStyle];

  // Live Voice Waveform Spectrum Canvas
  useEffect(() => {
    const canvas = waveformRef.current;
    if (!canvas || activeTab !== 'voice') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const draw = (t: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bars = 38;
      const barW = Math.max(2, Math.floor(w / bars) - 3);
      const active = isSpeaking || isRecording;

      for (let i = 0; i < bars; i++) {
        const norm = i / bars;
        const env = Math.sin(norm * Math.PI);
        const wave = active
          ? Math.abs(Math.sin(t * 0.009 + i * 0.52) * Math.cos(t * 0.004 + i * 0.27))
          : 0.14 + Math.abs(Math.sin(t * 0.002 + i * 0.35)) * 0.12;
        const barH = Math.max(4, wave * env * (h - 10));
        const x = i * (barW + 3) + 2;
        const y = (h - barH) / 2;

        ctx.fillStyle = isRecording
          ? '#f43f5e'
          : isSpeaking
            ? i % 2 === 0
              ? '#22d3ee'
              : '#d4af37'
            : 'rgba(212, 175, 55, 0.32)';
        ctx.fillRect(x, y, barW, barH);
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeTab, isSpeaking, isRecording]);

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
      audioElRef.current?.pause();
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    };
  }, []);

  const handleSelectKnight = async (knightId: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/empire/tenants/knights', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ selectKnightId: knightId }),
      });
      const data = await res.json();
      if (res.ok && data.tenant) {
        onTenantUpdated(data.tenant as EmpireTenantProfile);
        const chosen = (data.tenant as EmpireTenantProfile).knights.find((k) => k.id === knightId);
        dispatchAssimilation({
          kind: 'sanctum',
          label: `Armed ${chosen?.name ?? 'Knight'}`,
          xpBase: 20,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const stopSpeech = () => {
    window.speechSynthesis?.cancel();
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    setIsSpeaking(false);
  };

  const speakWithBrowserLocal = (text: string, pitch: number, rate: number) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceRouteStatus('Transcript fallback: Browser SpeechSynthesis unavailable.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.pitch = pitch;
    utter.rate = rate;
    utter.onstart = () => setIsSpeaking(true);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setLastRouteLane(1);
    setVoiceRouteStatus('Lane 1 · Browser Local SpeechSynthesis (Zero Cost)');
    window.speechSynthesis.speak(utter);
  };

  const handleSpeakPreview = async (
    targetKnight: EmpireTenantKnightCard = activeKnight,
    configOverride?: KnightOmniVoiceConfig,
  ) => {
    const cfg = configOverride ?? (targetKnight.id === activeKnight.id ? voiceDraft : getDefaultVoiceConfig(targetKnight));
    const text = cfg.signatureQuote.trim() || `${targetKnight.name} standing ready.`;
    dispatchAssimilation({
      kind: 'sanctum',
      label: `OmniVoice · ${targetKnight.name}`,
      xpBase: 30,
    });
    stopSpeech();

    if (cfg.preferredEngine === 'hitl_premium') {
      setLastRouteLane(3);
      setVoiceRouteStatus('Lane 3 · Premium voice gated by HITL policy — playing Lane 1 local preview.');
      speakWithBrowserLocal(text, cfg.pitch, cfg.rate);
      return;
    }

    if (cfg.preferredEngine === 'gemini_tts') {
      setIsSpeaking(true);
      setVoiceRouteStatus('Routing via OmniVoice Lane 2 (Gemini 3.8 Flash Lite TTS)...');
      try {
        const res = await fetch('/api/empire/tenants/knights/omni-speak', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            text,
            voiceName: cfg.voiceName,
            style: `${cfg.mood} mood: ${cfg.stylePrompt}`,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.audioBase64) {
          setVoiceRouteStatus(
            `${data.error || 'Neural TTS unavailable'} — using Lane 1 local browser fallback.`,
          );
          speakWithBrowserLocal(text, cfg.pitch, cfg.rate);
          return;
        }
        const lane: 0 | 2 = data.cacheHit ? 0 : 2;
        setLastRouteLane(lane);
        setVoiceRouteStatus(
          data.cacheHit
            ? `Lane 0 · Cache Hit (${cfg.voiceName} · 0ms synthesis cost)`
            : `Lane 2 · Gemini 3.8 Neural WAV (${cfg.voiceName})`,
        );
        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        audioElRef.current = audio;
        audio.onended = () => setIsSpeaking(false);
        audio.onerror = () => setIsSpeaking(false);
        await audio.play();
      } catch {
        speakWithBrowserLocal(text, cfg.pitch, cfg.rate);
      }
      return;
    }

    speakWithBrowserLocal(text, cfg.pitch, cfg.rate);
  };

  const handleSaveVoiceProfile = async () => {
    setSavingVoice(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/empire/tenants/knights/${activeKnight.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ voiceConfig: voiceDraft }),
      });
      const data = await res.json();
      if (!res.ok || !data.tenant) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      onTenantUpdated(data.tenant as EmpireTenantProfile);
      setNotice({
        tone: 'ok',
        text: `Saved OmniVoice profile for ${activeKnight.name} (${voiceDraft.preferredEngine} · ${voiceDraft.voiceName}).`,
      });
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Unable to save Knight voice profile.',
      });
    } finally {
      setSavingVoice(false);
    }
  };

  const handleToggleRecording = async () => {
    if (isRecording) {
      recorderRef.current?.stop();
      setIsRecording(false);
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice({ tone: 'warn', text: 'Microphone capture is unavailable in this browser.' });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedTakeUrl(url);
        setRecordedTakesCount((c) => c + 1);
      };
      setRecordSeconds(0);
      recorder.start();
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setNotice({
        tone: 'warn',
        text: 'Microphone permission denied. Allow microphone access to record a voice calibration take.',
      });
    }
  };

  const handleForgeAiPortrait = async (
    target: { id?: string; name: string; role: string; alloy: string },
    styleToForge: KnightVisualStyle,
  ) => {
    const busyKey = target.id ?? 'new-forge';
    setForgingPortraitForId(busyKey);
    setNotice(null);
    try {
      const res = await fetch('/api/empire/tenants/knights/forge-portrait', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: target.name,
          role: target.role,
          alloy: target.alloy,
          style: styleToForge,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.imageDataUrl) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      if (target.id) {
        const patchRes = await fetch(`/api/empire/tenants/knights/${target.id}`, {
          method: 'PATCH',
          headers: authHeaders,
          body: JSON.stringify({
            portraitStyle: styleToForge,
            portraitDataUrl: data.imageDataUrl,
          }),
        });
        const patchData = await patchRes.json();
        if (patchRes.ok && patchData.tenant) {
          onTenantUpdated(patchData.tenant as EmpireTenantProfile);
          setNotice({
            tone: 'ok',
            text: `Forged live ${KNIGHT_STYLE_THEMES[styleToForge].label} portrait for ${target.name}.`,
          });
        }
      } else {
        setForgePreviewUrl(data.imageDataUrl as string);
        setNotice({
          tone: 'ok',
          text: `Generated ${KNIGHT_STYLE_THEMES[styleToForge].label} portrait preview. Click Forge Knight to seal it into ${tenant.name}.`,
        });
      }
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Unable to forge AI portrait.',
      });
    } finally {
      setForgingPortraitForId(null);
    }
  };

  const handleCreateKnight = async () => {
    if (knightName.trim().length < 2) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/empire/tenants/knights', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: knightName.trim(),
          callsign: knightCallsign.trim() || undefined,
          role: knightRole.trim() || undefined,
          order: knightOrder,
          alloy: knightAlloy,
          helm: knightHelm,
          coreColor: knightCore,
          voiceName: knightVoiceName,
          primeDirective: knightDirective.trim() || undefined,
          signatureQuote: knightQuote.trim() || undefined,
          portraitStyle: visualStyle,
          portraitDataUrl: forgePreviewUrl || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.tenant) {
        onTenantUpdated(data.tenant as EmpireTenantProfile);
        setKnightName('');
        setKnightCallsign('');
        setKnightRole('');
        setKnightDirective('');
        setKnightQuote('');
        setForgePreviewUrl(null);
        setActiveTab('roster');
        setNotice({
          tone: 'ok',
          text: `Forged ${data.knight.name} (${data.knight.callsign}) into ${tenant.name}.`,
        });
        dispatchAssimilation({
          kind: 'sanctum',
          label: `Forged ${data.knight.name}`,
          xpBase: 60,
          shieldDelta: 5,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCardPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    // Allow hardware gyroscope to drive touch devices without fighting touch scrolls
    if (e.pointerType === 'touch' && gyroTilt.sensorState === 'hardware') return;
    if (!gyroTilt.enabled) return;

    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const normX = px * 2 - 1;
    const normY = py * 2 - 1;
    const mag = Math.min(1, Math.hypot(normX, normY));

    el.dataset.hoverTilt = 'true';
    el.style.setProperty('--card-rx', `${(-normY * 12).toFixed(2)}deg`);
    el.style.setProperty('--card-ry', `${(normX * 13).toFixed(2)}deg`);
    el.style.setProperty('--card-tz', '14px');
    el.style.setProperty('--card-sc', '1.018');
    el.style.setProperty('--card-gx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--card-gy', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--card-go', `${(0.22 + mag * 0.42).toFixed(3)}`);
    el.style.setProperty('--card-px', `${(-normX * 7).toFixed(2)}px`);
    el.style.setProperty('--card-py', `${(-normY * 7).toFixed(2)}px`);
  };

  const handleCardPointerLeave = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    delete el.dataset.hoverTilt;
    el.style.removeProperty('--card-rx');
    el.style.removeProperty('--card-ry');
    el.style.removeProperty('--card-tz');
    el.style.removeProperty('--card-sc');
    el.style.removeProperty('--card-gx');
    el.style.removeProperty('--card-gy');
    el.style.removeProperty('--card-go');
    el.style.removeProperty('--card-px');
    el.style.removeProperty('--card-py');
  };

  const scrollCarousel = (dir: -1 | 1) => {
    carouselRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  const cloningReadiness = Math.min(100, 35 + recordedTakesCount * 22 + Math.min(30, recordSeconds * 2));

  return (
    <div className="relative overflow-hidden border border-white/12 bg-[#06080d] min-h-[760px]">
      {/* Live 3D Arthurian Citadel & Holographic Round Table Background */}
      {show3DStage && (
        <div className="absolute inset-0 z-0 opacity-85">
          <KnightSanctum3DBackground
            visualStyle={visualStyle}
            isSpeaking={isSpeaking}
            accentHex={styleMeta.accentHex}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#06080d]/72 via-[#06080d]/42 to-[#06080d]/92 pointer-events-none" />
        </div>
      )}

      {/* Semantic 2D Foreground Layer (zero backdrop-blur over WebGL) */}
      <div className="relative z-10 p-5 sm:p-7 space-y-6">
        {/* Top Sanctum Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/12 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[#d4af37]">
              <span>02 Forge · 04 Kinetic</span>
              <span aria-hidden="true">/</span>
              <span className="text-cyan-300">{tenant.name}</span>
              <span aria-hidden="true">/</span>
              <span className="text-neutral-400">Multivoice Router Sanctum</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-wide">
              Avatar Knight Sanctum &amp; Voice Router
            </h1>
            <p className="text-xs text-neutral-300">
              2D interactive Round Table profile cards over a live 3D Citadel stage, scaling across Realistic, Hyper-Realistic, and Anime themes with integrated OmniVoice routing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('empire')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0b1017]/90 hover:bg-[#131b26] text-neutral-200 border border-white/15 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#d4af37]" />
              Empire Hub
            </button>
            <button
              type="button"
              onClick={() => setShow3DStage((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0b1017]/90 hover:bg-[#131b26] text-neutral-200 border border-white/15 whitespace-nowrap cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-cyan-300" />
              {show3DStage ? '3D Stage On' : '3D Stage Off'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('forge')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              3D Armor Forge
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Primary Mode Bar: Sanctum Tabs + 3-Style Portrait Theme Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Sanctum Tabs */}
          <div
            role="tablist"
            aria-label="Avatar Knight Sanctum Sections"
            className="inline-flex items-center gap-1 p-1 bg-[#0a0f17]/92 border border-white/12"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'roster'}
              onClick={() => setActiveTab('roster')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'roster'
                  ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Knight Roster ({tenant.knights.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'voice'}
              onClick={() => setActiveTab('voice')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'voice'
                  ? 'bg-cyan-400 text-[#06080d] font-semibold'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              <AudioLines className="w-3.5 h-3.5" />
              Voice Configuration
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'forge'}
              onClick={() => setActiveTab('forge')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'forge'
                  ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Forge Knight
            </button>
          </div>

          {/* 3 Customized Visual Style Themes (Realistic · Hyper-Realistic · Anime) */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-400">
              Profile Theme
            </span>
            <div
              role="group"
              aria-label="Knight Portrait Visual Theme"
              className="inline-flex items-center gap-1 p-1 bg-[#0a0f17]/92 border border-white/12"
            >
              {(['realistic', 'hyper-realistic', 'anime'] as KnightVisualStyle[]).map((styleId) => {
                const item = KNIGHT_STYLE_THEMES[styleId];
                const selected = visualStyle === styleId;
                return (
                  <button
                    key={styleId}
                    type="button"
                    onClick={() => setVisualStyle(styleId)}
                    className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      selected
                        ? 'bg-[#172130] text-white border border-[#d4af37]/60'
                        : 'text-neutral-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {notice && (
          <div
            className={`px-4 py-2.5 text-xs border ${
              notice.tone === 'ok'
                ? 'bg-emerald-950/55 border-emerald-500/40 text-emerald-200'
                : 'bg-amber-950/55 border-amber-500/40 text-amber-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* TAB 1: 2D KNIGHT ROSTER (CAROUSEL & MATRIX + FLIP CONTRACT) */}
        {activeTab === 'roster' && (
          <div className="space-y-5 animate-tab-fade-enter">
            {/* Order Filter + Carousel/Matrix Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a0f17]/88 border border-white/10 px-4 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {ROUND_TABLE_ORDERS.map((order) => {
                  const selected = orderFilter === order;
                  return (
                    <button
                      key={order}
                      type="button"
                      onClick={() => setOrderFilter(order)}
                      className={`px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        selected
                          ? 'bg-[#162030] text-[#d4af37] border border-[#d4af37]/45'
                          : 'text-neutral-400 hover:text-white border border-transparent'
                      }`}
                    >
                      {order === 'ALL' ? 'All Orders' : order}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden xl:inline font-mono text-[10px] text-neutral-400">
                  {styleMeta.subtitle}
                </span>

                {/* Dynamic Gyroscope 3D Tilt Controls */}
                <div className="inline-flex items-center border border-white/12 bg-[#06080d]">
                  <button
                    type="button"
                    onClick={() => void gyroTilt.toggleGyro()}
                    title={
                      gyroTilt.sensorState === 'permission-required'
                        ? 'Grant motion sensor permission for live gyroscope 3D card tilt'
                        : gyroTilt.sensorState === 'hardware'
                          ? 'Hardware gyroscope 3D tilt active (click to toggle)'
                          : 'Dynamic 3D gyroscope / pointer tilt (click to toggle)'
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      gyroTilt.enabled && gyroTilt.sensorState !== 'permission-required'
                        ? 'bg-[#162030] text-cyan-300'
                        : gyroTilt.sensorState === 'permission-required'
                          ? 'bg-[#1b1609] text-[#d4af37]'
                          : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5 shrink-0" />
                    {gyroTilt.sensorState === 'permission-required'
                      ? 'Enable Gyro'
                      : gyroTilt.sensorState === 'hardware'
                        ? 'Gyro Live'
                        : gyroTilt.enabled
                          ? 'Gyro 3D'
                          : 'Gyro Off'}
                  </button>
                  {gyroTilt.enabled && gyroTilt.sensorState === 'hardware' && (
                    <button
                      type="button"
                      onClick={gyroTilt.recalibrate}
                      title="Recenter neutral gyroscope angle"
                      aria-label="Recenter gyroscope tilt"
                      className="px-2 py-1.5 text-neutral-300 hover:text-[#d4af37] border-l border-white/12 cursor-pointer"
                    >
                      <Crosshair className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="inline-flex border border-white/12 bg-[#06080d]">
                  <button
                    type="button"
                    onClick={() => setViewMode('carousel')}
                    className={`px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
                      viewMode === 'carousel' ? 'bg-[#162030] text-white' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Carousel
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('matrix')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
                      viewMode === 'matrix' ? 'bg-[#162030] text-white' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <Grid className="w-3 h-3" />
                    Matrix
                  </button>
                </div>
                {viewMode === 'carousel' && (
                  <div className="inline-flex gap-1">
                    <button
                      type="button"
                      onClick={() => scrollCarousel(-1)}
                      aria-label="Scroll knights left"
                      className="p-1.5 bg-[#06080d] border border-white/15 text-neutral-300 hover:text-white cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollCarousel(1)}
                      aria-label="Scroll knights right"
                      className="p-1.5 bg-[#06080d] border border-white/15 text-neutral-300 hover:text-white cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 2D Knight Profile Cards Deck */}
            <div
              ref={carouselRef}
              className={
                viewMode === 'carousel'
                  ? 'flex gap-5 overflow-x-auto pb-4 snap-x snap-mandatory'
                  : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5'
              }
            >
              {filteredKnights.map((knight, idx) => {
                const isSelected = knight.id === activeKnight?.id;
                const isFlipped = Boolean(flippedIds[knight.id]);
                const portraitSrc = resolveKnightPortrait(
                  knight.id,
                  knight.archetype,
                  visualStyle,
                  knight.portraits,
                );
                const kVoice = getDefaultVoiceConfig(knight);
                const roman = knight.romanRank ?? ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][idx % 8];
                const isForgingThis = forgingPortraitForId === knight.id;

                return (
                  <div
                    key={knight.id}
                    className={`knight-flip-scene ${
                      viewMode === 'carousel' ? 'w-[300px] sm:w-[320px] shrink-0 snap-start' : 'w-full'
                    } h-[475px]`}
                  >
                    <div
                      className="knight-gyro-tilt"
                      onPointerMove={handleCardPointerMove}
                      onPointerLeave={handleCardPointerLeave}
                    >
                      <div
                        className="knight-flip-inner"
                        data-flipped={isFlipped ? 'true' : 'false'}
                      >
                        {/* FRONT FACE */}
                        <div
                          onClick={() => void handleSelectKnight(knight.id)}
                          data-selected={isSelected ? 'true' : 'false'}
                          className={`knight-flip-face absolute inset-0 border flex flex-col justify-between overflow-hidden cursor-pointer ${
                            styleMeta.frameClass
                          } ${isSelected ? 'ring-1 ring-[#d4af37]/75' : ''}`}
                        >
                          {/* Dynamic Gyroscope Specular Foil Glare */}
                          <div aria-hidden="true" className="knight-gyro-glare absolute inset-0 z-20" />

                          {/* Top Accent Hairline */}
                          <div
                            className="h-[2px] w-full shrink-0"
                            style={{
                              backgroundColor: isSelected ? styleMeta.accentHex : knight.accentHex,
                            }}
                          />

                          {/* 3:4 Knight Portrait Canvas with Gyro Parallax */}
                          <div className="relative h-[285px] w-full overflow-hidden bg-[#06080d] border-b border-white/10">
                            <img
                              src={portraitSrc}
                              alt={`${knight.name} (${styleMeta.label} style)`}
                              referrerPolicy="no-referrer"
                              style={{ filter: styleMeta.imageFilter }}
                              className="knight-portrait-parallax w-full h-full object-cover object-top"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#080b10] via-[#080b10]/20 to-transparent" />

                            {/* Top-Left Roman Numeral & Flip Contract Action */}
                            <div className="knight-depth-float absolute top-3 left-3.5 right-3.5 z-10 flex items-center justify-between text-[11px] font-mono">
                              <span className="px-2 py-0.5 bg-[#06080d]/85 border border-white/15 text-[#d4af37] font-semibold">
                                {roman} · {knight.callsign}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  dispatchAssimilation({
                                    kind: 'sanctum',
                                    label: `Inspected ${knight.name}`,
                                    xpBase: 15,
                                  });
                                  setFlippedIds((prev) => ({
                                    ...prev,
                                    [knight.id]: !prev[knight.id],
                                  }));
                                }}
                                title="Flip to Knight Contract"
                                className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#06080d]/85 hover:bg-[#131b26] border border-white/15 text-neutral-200 cursor-pointer"
                              >
                                <RotateCw className="w-3 h-3 text-cyan-300" />
                                Contract
                              </button>
                            </div>

                            {/* Bottom Title Overlay */}
                            <div className="knight-depth-float absolute bottom-3 left-3.5 right-3.5 z-10">
                              <div className="text-[11px] font-mono text-cyan-300 truncate">
                                {knight.order ?? 'Order III: Builders'} · {knight.layer ?? 'L2 Kinetic'}
                              </div>
                              <h2 className="font-display text-xl font-semibold text-white tracking-wide truncate mt-0.5">
                                {knight.name}
                              </h2>
                            </div>
                          </div>

                        {/* Card Details & Actions */}
                        <div className="p-4 flex-1 flex flex-col justify-between bg-[#090d14]/95">
                          <div className="space-y-1.5">
                            <div className="text-xs text-neutral-200 font-medium truncate">
                              {knight.role}
                            </div>
                            <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-neutral-400">
                              <span className="truncate">
                                Voice: {kVoice.voiceName} · {kVoice.mood}
                              </span>
                              <span className="shrink-0 text-[#d4af37]">
                                {styleMeta.label}
                              </span>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleSpeakPreview(knight, kVoice);
                                }}
                                title="Preview Knight Voice"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-[#101824] hover:bg-[#182334] text-cyan-200 border border-cyan-400/30 cursor-pointer"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                                Speak
                              </button>
                              <button
                                type="button"
                                disabled={isForgingThis}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleForgeAiPortrait(
                                    {
                                      id: knight.id,
                                      name: knight.name,
                                      role: knight.role,
                                      alloy: knight.alloy,
                                    },
                                    visualStyle,
                                  );
                                }}
                                title={`Generate custom AI ${styleMeta.label} portrait`}
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium bg-[#101824] hover:bg-[#182334] text-[#d4af37] border border-[#d4af37]/30 cursor-pointer disabled:opacity-50"
                              >
                                <Wand2 className="w-3.5 h-3.5" />
                                {isForgingThis ? '...' : 'AI Art'}
                              </button>
                            </div>

                            <button
                              type="button"
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleSelectKnight(knight.id);
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/45'
                                  : 'bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10]'
                              }`}
                            >
                              {isSelected ? (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  Active
                                </>
                              ) : (
                                'Select'
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* BACK FACE: CANONICAL KNIGHT CONTRACT */}
                      <div
                        className={`knight-flip-face knight-flip-back absolute inset-0 border p-5 flex flex-col justify-between overflow-hidden bg-[#0a0f17] ${styleMeta.frameClass}`}
                      >
                        <div aria-hidden="true" className="knight-gyro-glare absolute inset-0 z-20" />
                        <div className="relative z-10 space-y-3.5">
                          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                            <div>
                              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#d4af37]">
                                Standard Knight Contract
                              </div>
                              <div className="font-display text-lg font-semibold text-white mt-0.5">
                                {knight.name}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setFlippedIds((prev) => ({ ...prev, [knight.id]: false }))
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono bg-[#121a26] border border-white/15 text-neutral-200 hover:text-white cursor-pointer"
                            >
                              <RotateCw className="w-3 h-3 text-cyan-300" />
                              Portrait
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
                            <div className="p-2.5 bg-[#06080d] border border-white/10">
                              <div className="text-[9px] uppercase text-neutral-500">Order</div>
                              <div className="text-neutral-200 mt-0.5 truncate">
                                {knight.order ?? 'Order III: Builders'}
                              </div>
                            </div>
                            <div className="p-2.5 bg-[#06080d] border border-white/10">
                              <div className="text-[9px] uppercase text-neutral-500">Engine</div>
                              <div className="text-cyan-300 mt-0.5 truncate">
                                {knight.engineBinding ?? 'EXCALIBUR / OMNIVOICE'}
                              </div>
                            </div>
                            <div className="p-2.5 bg-[#06080d] border border-white/10">
                              <div className="text-[9px] uppercase text-neutral-500">Boundary</div>
                              <div className="text-neutral-200 mt-0.5 truncate">
                                {knight.toolBoundary ?? 'guarded_write'}
                              </div>
                            </div>
                            <div className="p-2.5 bg-[#06080d] border border-white/10">
                              <div className="text-[9px] uppercase text-neutral-500">Memory</div>
                              <div className="text-emerald-300 mt-0.5 truncate">
                                {knight.memoryPolicy ?? 'read_write'}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-400">
                              Prime Directive
                            </div>
                            <p className="text-xs text-neutral-300 leading-relaxed">
                              {knight.primeDirective ??
                                `Execute sovereign ${knight.role.toLowerCase()} workflows within ${tenant.tailnetDomain}.`}
                            </p>
                          </div>

                          <div className="p-3 bg-[#06080d] border border-[#d4af37]/25 text-xs italic text-neutral-200">
                            &ldquo;{kVoice.signatureQuote}&rdquo;
                          </div>
                        </div>

                        <div className="relative z-10 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              void handleSelectKnight(knight.id);
                              setActiveTab('voice');
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-cyan-400 hover:bg-cyan-300 text-[#06080d] cursor-pointer"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                            Configure Voice
                          </button>
                        </div>
                      </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: VOICE CONFIGURATION (MULTIVOICE-ROUTER OMNIVOICE STUDIO) */}
        {activeTab === 'voice' && activeKnight && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-tab-fade-enter">
            {/* Left Column: Active Knight Card Preview & Speaker Selector */}
            <div className="lg:col-span-4 space-y-4">
              <div className={`border p-4 bg-[#0a0f17]/94 space-y-4 ${styleMeta.frameClass}`}>
                <div className="flex items-center gap-3.5">
                  <div className="w-16 h-20 shrink-0 overflow-hidden border border-white/15 bg-[#06080d]">
                    <img
                      src={resolveKnightPortrait(
                        activeKnight.id,
                        activeKnight.archetype,
                        visualStyle,
                        activeKnight.portraits,
                      )}
                      alt={activeKnight.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#d4af37]">
                      Active Speaker · {activeKnight.callsign}
                    </div>
                    <h2 className="font-display text-xl font-semibold text-white truncate">
                      {activeKnight.name}
                    </h2>
                    <div className="text-xs text-neutral-400 truncate">{activeKnight.role}</div>
                  </div>
                </div>

                {/* Switch Speaker Quick List */}
                <div className="space-y-1.5 pt-3 border-t border-white/10">
                  <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-400">
                    Switch Knight Speaker
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto">
                    {tenant.knights.map((k) => {
                      const active = k.id === activeKnight.id;
                      const kv = getDefaultVoiceConfig(k);
                      return (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => void handleSelectKnight(k.id)}
                          className={`px-3 py-2 text-left border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#152030] border-[#d4af37]/60 text-white'
                              : 'bg-[#06080d] border-white/10 text-neutral-400 hover:text-white'
                          }`}
                        >
                          <span className="text-xs font-medium truncate">{k.name}</span>
                          <span className="font-mono text-[10px] text-cyan-300 shrink-0">
                            {kv.voiceName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* OmniVoice Prime Law Cost Ladder */}
                <div className="pt-3 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between font-mono text-[10px] uppercase">
                    <span className="text-[#d4af37]">OmniVoice Cost Policy</span>
                    <span className="text-emerald-400">Zero Surprise Bills</span>
                  </div>
                  <div className="space-y-1 font-mono text-[11px] tabular-nums">
                    {[
                      { lane: 0, label: 'Lane 0 · Audio Cache Hit', cost: '$0.00' },
                      { lane: 1, label: 'Lane 1 · Local / Browser TTS', cost: '$0.00' },
                      { lane: 2, label: 'Lane 2 · Gemini 3.8 Neural', cost: 'Free Quota' },
                      { lane: 3, label: 'Lane 3 · Premium Studio', cost: 'HITL Gate' },
                    ].map((row) => (
                      <div
                        key={row.lane}
                        className={`flex items-center justify-between px-2.5 py-1.5 border ${
                          lastRouteLane === row.lane
                            ? 'bg-cyan-950/40 border-cyan-400/50 text-white'
                            : 'bg-[#06080d] border-white/8 text-neutral-400'
                        }`}
                      >
                        <span>{row.label}</span>
                        <span className="text-[10px] text-neutral-300">{row.cost}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Multivoice Router Controls, Live Waveform, & Sample Studio */}
            <div className="lg:col-span-8 space-y-4">
              <div className="border border-white/12 bg-[#0a0f17]/94 p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-300">
                      OmniVoice Router · Knight Voice Configuration
                    </div>
                    <div className="text-xs text-neutral-300 mt-0.5">{voiceRouteStatus}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isSpeaking ? (
                      <button
                        type="button"
                        onClick={stopSpeech}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5" />
                        Stop Audio
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleSpeakPreview(activeKnight, voiceDraft)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-cyan-400 hover:bg-cyan-300 text-[#06080d] cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Speak Preview
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={savingVoice}
                      onClick={() => void handleSaveVoiceProfile()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingVoice ? 'Saving...' : 'Save Profile'}
                    </button>
                  </div>
                </div>

                {/* Live Audio Waveform Bar */}
                <div className="border border-white/10 bg-[#06080d] px-3 py-2 flex items-center justify-between gap-3">
                  <canvas
                    ref={waveformRef}
                    width={460}
                    height={46}
                    className="w-full max-w-[460px] h-[46px]"
                  />
                  <div className="font-mono text-[10px] text-right shrink-0 tabular-nums">
                    <div className={isSpeaking ? 'text-cyan-300' : 'text-neutral-400'}>
                      {isRecording ? `REC ${recordSeconds}s` : isSpeaking ? 'ACTIVE AUDIO' : 'STANDBY'}
                    </div>
                    <div className="text-neutral-500">24 kHz Mono</div>
                  </div>
                </div>

                {/* Engine & Neural Voice Persona */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-400">
                      Voice Synthesis Engine
                    </label>
                    <div className="grid grid-cols-1 gap-1.5">
                      {OMNI_ENGINES.map((eng) => {
                        const selected = voiceDraft.preferredEngine === eng.id;
                        return (
                          <button
                            key={eng.id}
                            type="button"
                            onClick={() =>
                              setVoiceDraft((prev) => ({
                                ...prev,
                                preferredEngine: eng.id,
                                lane: eng.lane,
                                hitlRequired: eng.lane === 3 ? true : prev.hitlRequired,
                              }))
                            }
                            className={`px-3 py-2 text-left border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#142030] border-cyan-400/60 text-white'
                                : 'bg-[#06080d] border-white/10 text-neutral-400 hover:text-white'
                            }`}
                          >
                            <span className="text-xs font-medium">{eng.label}</span>
                            <span className="font-mono text-[10px] text-neutral-400">
                              {eng.costLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-400">
                        Neural Voice Timbre
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {GEMINI_VOICE_NAMES.map((vn) => {
                          const selected = voiceDraft.voiceName === vn;
                          return (
                            <button
                              key={vn}
                              type="button"
                              onClick={() => setVoiceDraft((prev) => ({ ...prev, voiceName: vn }))}
                              className={`px-3 py-1.5 text-xs font-mono border cursor-pointer ${
                                selected
                                  ? 'bg-[#d4af37] text-[#080b10] border-[#d4af37] font-semibold'
                                  : 'bg-[#06080d] text-neutral-300 border-white/12 hover:border-white/30'
                              }`}
                            >
                              {vn}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-400">
                        Cadence Mood
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {VOICE_MOODS.map((m) => {
                          const selected = voiceDraft.mood === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              title={m.hint}
                              onClick={() => setVoiceDraft((prev) => ({ ...prev, mood: m.id }))}
                              className={`px-2.5 py-1 text-xs border cursor-pointer ${
                                selected
                                  ? 'bg-[#162030] text-[#d4af37] border-[#d4af37]/55'
                                  : 'bg-[#06080d] text-neutral-400 border-white/10 hover:text-white'
                              }`}
                            >
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Pitch & Rate Sliders */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <label className="space-y-1 text-xs">
                        <div className="flex justify-between font-mono text-[10px] text-neutral-400 tabular-nums">
                          <span>Pitch</span>
                          <span className="text-white">{voiceDraft.pitch.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min="0.5"
                          max="1.5"
                          step="0.02"
                          value={voiceDraft.pitch}
                          onChange={(e) =>
                            setVoiceDraft((prev) => ({
                              ...prev,
                              pitch: parseFloat(e.target.value),
                            }))
                          }
                          className="w-full accent-[#d4af37]"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <div className="flex justify-between font-mono text-[10px] text-neutral-400 tabular-nums">
                          <span>Rate</span>
                          <span className="text-white">{voiceDraft.rate.toFixed(2)}x</span>
                        </div>
                        <input
                          type="range"
                          min="0.6"
                          max="1.5"
                          step="0.02"
                          value={voiceDraft.rate}
                          onChange={(e) =>
                            setVoiceDraft((prev) => ({
                              ...prev,
                              rate: parseFloat(e.target.value),
                            }))
                          }
                          className="w-full accent-cyan-400"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Editable Signature Speech Prompt */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-400">
                      Test Speech Line / Signature Quote
                    </label>
                    <textarea
                      rows={2}
                      value={voiceDraft.signatureQuote}
                      onChange={(e) =>
                        setVoiceDraft((prev) => ({ ...prev, signatureQuote: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-400">
                      Voice Style Directive
                    </label>
                    <textarea
                      rows={2}
                      value={voiceDraft.stylePrompt}
                      onChange={(e) =>
                        setVoiceDraft((prev) => ({ ...prev, stylePrompt: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Voice Calibration Sample Recorder + HITL Cost Guard */}
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleToggleRecording()}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border cursor-pointer ${
                        isRecording
                          ? 'bg-rose-600 border-rose-400 text-white'
                          : 'bg-[#101824] hover:bg-[#182436] border-white/15 text-neutral-200'
                      }`}
                    >
                      {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-rose-400" />}
                      {isRecording ? `Stop Take (${recordSeconds}s)` : 'Record Voice Take'}
                    </button>
                    {recordedTakeUrl && (
                      <audio controls src={recordedTakeUrl} className="h-8 max-w-[220px]" />
                    )}
                    <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
                      Clone Readiness: <strong className="text-emerald-400">{cloningReadiness}%</strong>
                    </span>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={voiceDraft.hitlRequired}
                      onChange={(e) =>
                        setVoiceDraft((prev) => ({ ...prev, hitlRequired: e.target.checked }))
                      }
                      className="accent-[#d4af37]"
                    />
                    Require Excalibur HITL before paid audio
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: FORGE NEW KNIGHT + LIVE AI PORTRAIT GENERATOR */}
        {activeTab === 'forge' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-tab-fade-enter">
            {/* Left Preview Card */}
            <div className="lg:col-span-4">
              <div className={`border overflow-hidden bg-[#0a0f17]/95 ${styleMeta.frameClass}`}>
                <div className="relative h-72 w-full bg-[#06080d] border-b border-white/10">
                  <img
                    src={
                      forgePreviewUrl ||
                      resolveKnightPortrait(knightName || 'arthur', knightAlloy, visualStyle)
                    }
                    alt="Forged Knight Preview"
                    referrerPolicy="no-referrer"
                    style={{ filter: styleMeta.imageFilter }}
                    className="w-full h-full object-cover object-top"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#080b10] via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4">
                    <div className="font-mono text-[10px] text-cyan-300">
                      {knightOrder} · {styleMeta.label}
                    </div>
                    <div className="font-display text-xl font-semibold text-white truncate">
                      {knightName.trim() || 'Unnamed Knight'}
                    </div>
                  </div>
                </div>
                <div className="p-4 space-y-3">
                  <div className="text-xs text-neutral-400">
                    {knightRole.trim() || 'Round Table Vanguard'} · {knightAlloy} · Voice {knightVoiceName}
                  </div>
                  <button
                    type="button"
                    disabled={forgingPortraitForId === 'new-forge'}
                    onClick={() =>
                      void handleForgeAiPortrait(
                        {
                          name: knightName.trim() || 'Sir Lancelot',
                          role: knightRole.trim() || 'Round Table Commander',
                          alloy: knightAlloy,
                        },
                        visualStyle,
                      )
                    }
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-[#131d2c] hover:bg-[#1c2b40] text-[#d4af37] border border-[#d4af37]/45 cursor-pointer disabled:opacity-50"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    {forgingPortraitForId === 'new-forge'
                      ? `Forging ${styleMeta.label} Portrait...`
                      : `Generate AI ${styleMeta.label} Portrait`}
                  </button>
                </div>
              </div>
            </div>

            {/* Right Forge Form */}
            <div className="lg:col-span-8 border border-white/12 bg-[#0a0f17]/95 p-5 space-y-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#d4af37]">
                  02 Forge · Sovereign Knight Contract Creator
                </div>
                <h2 className="font-display text-xl font-semibold text-white mt-0.5">
                  Forge Custom Round Table Knight
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase text-neutral-400">
                    Knight Name
                  </label>
                  <input
                    type="text"
                    value={knightName}
                    onChange={(e) => setKnightName(e.target.value)}
                    placeholder="e.g. Sir Lancelot"
                    maxLength={42}
                    className="w-full px-3 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase text-neutral-400">
                    Callsign
                  </label>
                  <input
                    type="text"
                    value={knightCallsign}
                    onChange={(e) => setKnightCallsign(e.target.value)}
                    placeholder="LANCE-07"
                    maxLength={24}
                    className="w-full px-3 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase text-neutral-400">
                    Role / Specialty
                  </label>
                  <input
                    type="text"
                    value={knightRole}
                    onChange={(e) => setKnightRole(e.target.value)}
                    placeholder="Edge Security Sentinel"
                    maxLength={48}
                    className="w-full px-3 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase text-neutral-400">
                    Order of the Round Table
                  </label>
                  <select
                    value={knightOrder}
                    onChange={(e) => setKnightOrder(e.target.value as KnightOrderName)}
                    className="w-full px-3 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  >
                    <option value="Order I: Architects">Order I: Architects</option>
                    <option value="Order II: Compilers">Order II: Compilers</option>
                    <option value="Order III: Builders">Order III: Builders</option>
                    <option value="Order IV: Foragers">Order IV: Foragers</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase text-neutral-400">
                    Alloy
                  </label>
                  <select
                    value={knightAlloy}
                    onChange={(e) => setKnightAlloy(e.target.value as ArmorAlloyId)}
                    className="w-full px-2.5 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  >
                    <option value="obsidian-steel">Obsidian Steel</option>
                    <option value="burnished-gold">Burnished Gold</option>
                    <option value="titanium-slate">Titanium Slate</option>
                    <option value="emerald-plate">Emerald Plate</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase text-neutral-400">
                    Helm
                  </label>
                  <select
                    value={knightHelm}
                    onChange={(e) => setKnightHelm(e.target.value as HelmStyleId)}
                    className="w-full px-2.5 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  >
                    <option value="sovereign">Sovereign</option>
                    <option value="sentinel">Sentinel</option>
                    <option value="archsage">Archsage</option>
                    <option value="valkyrie">Valkyrie</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase text-neutral-400">
                    Core Accent
                  </label>
                  <select
                    value={knightCore}
                    onChange={(e) => setKnightCore(e.target.value as CoreColorId)}
                    className="w-full px-2.5 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  >
                    <option value="luxora-gold">Sovereign Gold</option>
                    <option value="frost-silver">Aether Cyan</option>
                    <option value="emerald-pulse">Emerald Pulse</option>
                    <option value="crimson-guard">Crimson Guard</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase text-neutral-400">
                    Voice Timbre
                  </label>
                  <select
                    value={knightVoiceName}
                    onChange={(e) =>
                      setKnightVoiceName(e.target.value as KnightOmniVoiceConfig['voiceName'])
                    }
                    className="w-full px-2.5 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  >
                    {GEMINI_VOICE_NAMES.map((vn) => (
                      <option key={vn} value={vn}>
                        {vn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase text-neutral-400">
                    Prime Directive
                  </label>
                  <input
                    type="text"
                    value={knightDirective}
                    onChange={(e) => setKnightDirective(e.target.value)}
                    placeholder="Protect local node telemetry and validate release manifests."
                    maxLength={180}
                    className="w-full px-3 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[10px] uppercase text-neutral-400">
                    Signature Spoken Quote
                  </label>
                  <input
                    type="text"
                    value={knightQuote}
                    onChange={(e) => setKnightQuote(e.target.value)}
                    placeholder="Standing watch over Cybertronia. Ready for dispatch."
                    maxLength={180}
                    className="w-full px-3 py-2 text-xs bg-[#06080d] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('roster')}
                  className="px-4 py-2 text-xs font-medium text-neutral-300 hover:text-white border border-white/15 bg-[#06080d] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || knightName.trim().length < 2}
                  onClick={() => void handleCreateKnight()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-40"
                >
                  <Check className="w-3.5 h-3.5" />
                  {busy ? 'Forging Knight...' : `Seal Knight into ${tenant.name}`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
