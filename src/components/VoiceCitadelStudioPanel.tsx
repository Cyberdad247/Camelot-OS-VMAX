import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  Mic,
  MicOff,
  Play,
  Plus,
  Radio,
  Save,
  Shield,
  Square,
  Trash2,
  Upload,
  Workflow,
  Zap,
} from 'lucide-react';
import type {
  JarvisAutomationRule,
  JarvisDispatchConfig,
  KnightVoiceProfile,
  OutspeedTransportProfileId,
  PipecatPipelineConfig,
  RiskTier,
} from '../shared/types.ts';

export interface LocalVoiceClip {
  id: string;
  knightId: string;
  name: string;
  url: string;
  durationSec: number;
  mimeType: string;
  transcript: string;
  source: 'recorded' | 'uploaded';
  createdAt: string;
}

interface VoiceCitadelStudioPanelProps {
  section: 'pipeline' | 'studio_jarvis';
  activeKnight: KnightVoiceProfile;
  knights: KnightVoiceProfile[];
  pipeline: PipecatPipelineConfig;
  jarvis: JarvisDispatchConfig;
  clips: LocalVoiceClip[];
  onAddClip: (clip: LocalVoiceClip) => void;
  onRemoveClip: (id: string) => void;
  onPinClipToKnight: (clipName: string) => Promise<void>;
  onSavePipeline: (next: PipecatPipelineConfig) => Promise<void>;
  onSaveJarvis: (next: JarvisDispatchConfig) => Promise<void>;
  onTriggerJarvisRoute: (prompt: string, targetKnightId?: string) => Promise<void>;
  onDownloadWorkerBundle: (knightId: string) => void;
}

const TRANSPORT_PROFILES: Array<{
  id: OutspeedTransportProfileId;
  label: string;
  engine: string;
  latency: string;
  summary: string;
}> = [
  {
    id: 'gemini_ws',
    label: 'Gemini Live WebSocket',
    engine: '16kHz → 24kHz PCM Bridge',
    latency: '~190 ms',
    summary: 'Server-proxied bidirectional Gemini Live audio with instant barge-in cancellation.',
  },
  {
    id: 'outspeed_webrtc',
    label: 'Outspeed WebRTC Edge',
    engine: 'Outspeed Real-Time SDK',
    latency: '~115 ms',
    summary: 'Sub-second WebRTC voice/video media transport tuned for edge GPU workers.',
  },
  {
    id: 'local_lan_relay',
    label: 'Local LAN Node Relay',
    engine: '127.0.0.1 / Tailscale Mesh',
    latency: '~68 ms',
    summary: 'Zero-egress LAN stream directly into local Zonos 3-Mini and Kokoro workers.',
  },
  {
    id: 'browser_offline',
    label: 'Browser Offline Speech',
    engine: 'Web Speech / WebGPU',
    latency: '~45 ms',
    summary: 'Air-gapped fallback keeping voice routing operational without network uplink.',
  },
];

function computeClipReadiness(durationSec: number): {
  label: string;
  detail: string;
  tone: 'emerald' | 'amber' | 'rose';
} {
  if (durationSec >= 10 && durationSec <= 35) {
    return {
      label: 'Optimal for Zonos 3-Mini',
      detail: 'Ideal 10–35s zero-shot timbre window (80ms TTFA conditioning).',
      tone: 'emerald',
    };
  }
  if (durationSec >= 4) {
    return {
      label: 'Usable Sample',
      detail: durationSec < 10 ? 'Record 10–25s for richer emotional prosody.' : 'Long clip; worker will slice best 20s segment.',
      tone: 'amber',
    };
  }
  return {
    label: 'Too Short',
    detail: 'Capture at least 6–10 seconds of clear speech for clean speaker timbre.',
    tone: 'rose',
  };
}

export const VoiceCitadelStudioPanel: React.FC<VoiceCitadelStudioPanelProps> = ({
  section,
  activeKnight,
  knights,
  pipeline,
  jarvis,
  clips,
  onAddClip,
  onRemoveClip,
  onPinClipToKnight,
  onSavePipeline,
  onSaveJarvis,
  onTriggerJarvisRoute,
  onDownloadWorkerBundle,
}) => {
  // Pipeline draft state
  const [draftPipeline, setDraftPipeline] = useState<PipecatPipelineConfig>(pipeline);
  const [savingPipeline, setSavingPipeline] = useState(false);

  // Jarvis draft state
  const [draftJarvis, setDraftJarvis] = useState<JarvisDispatchConfig>(jarvis);
  const [savingJarvis, setSavingJarvis] = useState(false);
  const [newRulePhrase, setNewRulePhrase] = useState('');
  const [newRuleKnight, setNewRuleKnight] = useState(activeKnight.id);
  const [newRuleAction, setNewRuleAction] = useState('');
  const [newRuleRisk, setNewRuleRisk] = useState<RiskTier>('L2');
  const [jarvisListening, setJarvisListening] = useState(false);
  const [jarvisHeardText, setJarvisHeardText] = useState('');
  const [jarvisError, setJarvisError] = useState<string | null>(null);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);

  // Voice Cloning Recorder state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [clipName, setClipName] = useState('');
  const [clipTranscript, setClipTranscript] = useState(activeKnight.signatureQuote);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);

  useEffect(() => {
    setDraftPipeline(pipeline);
  }, [pipeline]);

  useEffect(() => {
    setDraftJarvis(jarvis);
  }, [jarvis]);

  useEffect(() => {
    setClipTranscript(activeKnight.signatureQuote);
    setNewRuleKnight(activeKnight.id);
  }, [activeKnight.id, activeKnight.signatureQuote]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      speechRecRef.current?.stop();
    };
  }, []);

  const totalPipelineLatencyMs = useMemo(() => {
    const base = draftPipeline.stages
      .filter((s) => s.enabled)
      .reduce((acc, s) => acc + s.estimatedLatencyMs, 0);
    const transportDelta =
      draftPipeline.transportProfile === 'outspeed_webrtc'
        ? -25
        : draftPipeline.transportProfile === 'local_lan_relay'
          ? -55
          : draftPipeline.transportProfile === 'browser_offline'
            ? -80
            : 0;
    return Math.max(85, base + transportDelta);
  }, [draftPipeline]);

  const knightClips = useMemo(
    () => clips.filter((c) => c.knightId === activeKnight.id),
    [clips, activeKnight.id],
  );

  const handleStartRecording = async () => {
    setRecordError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recordStartRef.current = Date.now();
      setRecordSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const durationSec = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const safeLabel =
          clipName.trim() ||
          `${activeKnight.callsign.toLowerCase()}_ref_${durationSec}s.webm`;
        onAddClip({
          id: `clip_${Date.now()}`,
          knightId: activeKnight.id,
          name: safeLabel,
          url,
          durationSec,
          mimeType,
          transcript: clipTranscript.trim() || activeKnight.signatureQuote,
          source: 'recorded',
          createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        });
        setClipName('');
        setRecording(false);
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setRecordError(
        err instanceof Error ? err.message : 'Microphone permission denied or unavailable.',
      );
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleUploadClip = (file: File) => {
    const url = URL.createObjectURL(file);
    const probe = new Audio(url);
    probe.onloadedmetadata = () => {
      const dur = Number.isFinite(probe.duration) ? Math.max(1, Math.round(probe.duration)) : 12;
      onAddClip({
        id: `clip_${Date.now()}`,
        knightId: activeKnight.id,
        name: file.name,
        url,
        durationSec: dur,
        mimeType: file.type || 'audio/wav',
        transcript: clipTranscript.trim() || activeKnight.signatureQuote,
        source: 'uploaded',
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    };
    probe.onerror = () => {
      onAddClip({
        id: `clip_${Date.now()}`,
        knightId: activeKnight.id,
        name: file.name,
        url,
        durationSec: 12,
        mimeType: file.type || 'audio/wav',
        transcript: clipTranscript.trim() || activeKnight.signatureQuote,
        source: 'uploaded',
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
    };
  };

  const handleToggleJarvisMic = () => {
    setJarvisError(null);
    if (jarvisListening) {
      speechRecRef.current?.stop();
      speechRecRef.current = null;
      setJarvisListening(false);
      return;
    }

    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setJarvisError(
        'Browser Web Speech Recognition is unavailable here. Use the Test Trigger buttons below or Live Comms tab.',
      );
      return;
    }

    const recognition = new SpeechRecognitionCtor() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      start: () => void;
      stop: () => void;
      onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
      onerror: ((ev: { error: string }) => void) | null;
      onend: (() => void) | null;
    };

    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = activeKnight.zonos.language || 'en-US';

    recognition.onresult = (event) => {
      const latest = event.results[event.results.length - 1];
      if (!latest) return;
      const text = latest[0]?.transcript?.trim() || '';
      setJarvisHeardText(text);
      if (latest.isFinal && text) {
        const lower = text.toLowerCase();
        const wakeLower = draftJarvis.wakePhrase.toLowerCase();
        const matchedRule = draftJarvis.rules.find(
          (r) => r.enabled && lower.includes(r.phrase.toLowerCase()),
        );
        if (lower.includes(wakeLower) || matchedRule) {
          void onTriggerJarvisRoute(text, matchedRule?.targetKnightId);
        }
      }
    };

    recognition.onerror = (ev) => {
      setJarvisError(`Jarvis speech listener error: ${ev.error}`);
      setJarvisListening(false);
    };

    recognition.onend = () => {
      setJarvisListening(false);
    };

    speechRecRef.current = recognition;
    recognition.start();
    setJarvisListening(true);
  };

  const handleAddJarvisRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRulePhrase.trim() || !newRuleAction.trim()) return;
    const rule: JarvisAutomationRule = {
      id: `jarvis-rule-${Date.now()}`,
      phrase: newRulePhrase.trim(),
      targetKnightId: newRuleKnight,
      actionSummary: newRuleAction.trim(),
      riskTier: newRuleRisk,
      requiresBioAuth: newRuleRisk === 'L4' || newRuleRisk === 'L5',
      enabled: true,
    };
    setDraftJarvis((prev) => ({ ...prev, rules: [...prev.rules, rule] }));
    setNewRulePhrase('');
    setNewRuleAction('');
  };

  if (section === 'pipeline') {
    return (
      <div className="space-y-6">
        {/* Outspeed & Transport Profile Selector */}
        <section className="border border-white/10 bg-[#0d1219] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                Outspeed &amp; Real-Time Transport Layer
              </h3>
              <p className="text-xs text-neutral-400">
                Select how live PCM frames bridge between browser, edge nodes, and TTS workers.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
              <span className="text-neutral-400">
                Pipeline Budget: <strong className="text-[#dfc486]">{totalPipelineLatencyMs} ms</strong>
              </span>
              <button
                type="button"
                disabled={savingPipeline}
                onClick={async () => {
                  setSavingPipeline(true);
                  try {
                    await onSavePipeline(draftPipeline);
                  } finally {
                    setSavingPipeline(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                {savingPipeline ? 'Saving…' : 'Save Pipeline'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {TRANSPORT_PROFILES.map((tp) => {
              const active = draftPipeline.transportProfile === tp.id;
              return (
                <button
                  key={tp.id}
                  type="button"
                  onClick={() =>
                    setDraftPipeline((prev) => ({ ...prev, transportProfile: tp.id }))
                  }
                  className={`p-4 text-left border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#121924] border-[#d4af37] text-white'
                      : 'bg-[#080b10] border-white/10 text-neutral-400 hover:border-white/25 hover:text-neutral-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{tp.label}</span>
                    <span className="font-mono text-[11px] tabular-nums text-[#dfc486]">
                      {tp.latency}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-neutral-400">{tp.engine}</div>
                  <p className="mt-2 text-xs leading-relaxed text-neutral-400">{tp.summary}</p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Pipecat 6-Stage Asynchronous Frame Pipeline */}
        <section className="border border-white/10 bg-[#0d1219] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Workflow className="w-4 h-4 text-[#dfc486]" />
              <div>
                <h3 className="font-display text-base font-semibold text-white">
                  Pipecat Asynchronous Frame Pipeline
                </h3>
                <p className="text-xs text-neutral-400">
                  Toggle frame stages, tune Silero VAD silence windows, and control barge-in buffer flushing.
                </p>
              </div>
            </div>
            <span className="text-xs font-mono text-neutral-400 tabular-nums">
              {draftPipeline.stages.filter((s) => s.enabled).length} / {draftPipeline.stages.length} Stages Active
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {draftPipeline.stages.map((stage, idx) => (
              <div
                key={stage.id}
                className={`p-4 border transition-colors ${
                  stage.enabled
                    ? 'bg-[#080b10] border-white/15'
                    : 'bg-[#080b10]/50 border-white/5 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono text-neutral-400 tabular-nums">
                    0{idx + 1}. {stage.label}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftPipeline((prev) => ({
                        ...prev,
                        stages: prev.stages.map((s) =>
                          s.id === stage.id ? { ...s, enabled: !s.enabled } : s,
                        ),
                      }))
                    }
                    className={`px-2 py-0.5 text-[11px] font-mono border cursor-pointer ${
                      stage.enabled
                        ? 'border-emerald-500/40 text-emerald-300 bg-emerald-950/30'
                        : 'border-white/15 text-neutral-500 bg-[#0d1219]'
                    }`}
                  >
                    {stage.enabled ? 'Enabled' : 'Bypassed'}
                  </button>
                </div>
                <div className="mt-2 text-xs text-white font-medium">{stage.engine}</div>
                <div className="mt-1.5 text-[11px] font-mono text-neutral-400 tabular-nums">
                  Budget: {stage.estimatedLatencyMs} ms
                </div>
              </div>
            ))}
          </div>

          {/* Pipeline Tuning Controls */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 border-t border-white/10 pt-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-neutral-300">
                <span>VAD Silence Timeout</span>
                <span className="font-mono tabular-nums text-[#dfc486]">
                  {draftPipeline.vadSilenceMs} ms
                </span>
              </div>
              <input
                type="range"
                min={150}
                max={1200}
                step={25}
                value={draftPipeline.vadSilenceMs}
                onChange={(e) =>
                  setDraftPipeline((prev) => ({
                    ...prev,
                    vadSilenceMs: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#d4af37] cursor-pointer"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-neutral-300">
                <span>Barge-In Sensitivity</span>
                <span className="font-mono tabular-nums text-[#dfc486]">
                  {Math.round(draftPipeline.bargeInSensitivity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={draftPipeline.bargeInSensitivity}
                onChange={(e) =>
                  setDraftPipeline((prev) => ({
                    ...prev,
                    bargeInSensitivity: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#d4af37] cursor-pointer"
              />
            </div>

            <label className="space-y-1.5 text-xs text-neutral-300">
              <span>Sentence Aggregation</span>
              <select
                value={draftPipeline.sentenceAggregation}
                onChange={(e) =>
                  setDraftPipeline((prev) => ({
                    ...prev,
                    sentenceAggregation: e.target.value as PipecatPipelineConfig['sentenceAggregation'],
                  }))
                }
                className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
              >
                <option value="punctuation">Punctuation Boundary (Best Zonos Prosody)</option>
                <option value="clause">Clause Chunker (Balanced Latency)</option>
                <option value="streaming">Token Stream (Lowest TTFA)</option>
              </select>
            </label>

            <div className="flex flex-col justify-between space-y-1.5">
              <span className="text-xs text-neutral-300">Interruption Flush</span>
              <button
                type="button"
                onClick={() =>
                  setDraftPipeline((prev) => ({
                    ...prev,
                    bargeInEnabled: !prev.bargeInEnabled,
                  }))
                }
                className={`px-3 py-2 text-xs font-medium border text-left cursor-pointer ${
                  draftPipeline.bargeInEnabled
                    ? 'bg-[#121924] border-[#d4af37]/60 text-white'
                    : 'bg-[#080b10] border-white/15 text-neutral-400'
                }`}
              >
                Barge-In Clear Frame: {draftPipeline.bargeInEnabled ? 'Active' : 'Disabled'}
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // STUDIO & JARVIS VIEW
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left: Zonos 3-Mini Zero-Shot Voice Cloning Vault */}
      <section className="xl:col-span-6 border border-white/10 bg-[#0d1219] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Zonos 3-Mini Voice Cloning Vault · {activeKnight.name}
            </h3>
            <p className="text-xs text-neutral-400">
              Record 10–30s or upload a clean clip to pin as {activeKnight.name}&apos;s zero-shot timbre reference.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDownloadWorkerBundle(activeKnight.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-white/15 bg-[#080b10] hover:border-[#d4af37] text-neutral-200 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#dfc486]" />
            Export Worker JSON
          </button>
        </div>

        {recordError && (
          <div className="border border-rose-500/40 bg-rose-950/25 px-3 py-2 text-xs text-rose-200">
            {recordError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs text-neutral-400">
            <span>Reference Clip Label</span>
            <input
              type="text"
              value={clipName}
              onChange={(e) => setClipName(e.target.value)}
              placeholder={`${activeKnight.callsign.toLowerCase()}_studio_ref.wav`}
              className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
            />
          </label>
          <div className="flex flex-col justify-end">
            <div className="flex items-center gap-2">
              {recording ? (
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop ({recordSeconds}s)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStartRecording()}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5" />
                  Record Sample
                </button>
              )}

              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-white/15 bg-[#080b10] hover:border-[#d4af37] text-neutral-200 cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5 text-[#dfc486]" />
                Upload Audio
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleUploadClip(file);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        <label className="block space-y-1 text-xs text-neutral-400">
          <span>Reference Transcript (Paired with Clip)</span>
          <textarea
            rows={2}
            value={clipTranscript}
            onChange={(e) => setClipTranscript(e.target.value)}
            className="w-full bg-[#080b10] border border-white/15 p-2.5 text-xs text-white focus:border-[#d4af37] focus:outline-none"
          />
        </label>

        {/* Pinned Clip Status + Vault List */}
        <div className="space-y-2 border-t border-white/10 pt-3">
          <div className="flex items-center justify-between text-xs text-neutral-400">
            <span>
              Pinned Zonos Base Reference:{' '}
              <strong className="font-mono text-[#dfc486]">
                {activeKnight.zonos.pinnedClipName || 'None pinned'}
              </strong>
            </span>
            <span className="font-mono tabular-nums">{knightClips.length} local clip(s)</span>
          </div>

          {knightClips.length === 0 ? (
            <div className="border border-white/10 bg-[#080b10] p-4 text-xs text-neutral-400">
              No browser reference clips recorded for {activeKnight.name} in this session yet. Record a 10–30 second microphone sample or upload a WAV/MP3 clip above.
            </div>
          ) : (
            <div className="divide-y divide-white/10 border border-white/10 bg-[#080b10]">
              {knightClips.map((clip) => {
                const readiness = computeClipReadiness(clip.durationSec);
                const pinned = activeKnight.zonos.pinnedClipName === clip.name;
                return (
                  <div key={clip.id} className="p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{clip.name}</div>
                        <div className="text-[11px] font-mono text-neutral-400 tabular-nums">
                          {clip.durationSec}s · {clip.source} · {clip.createdAt} ·{' '}
                          <span
                            className={
                              readiness.tone === 'emerald'
                                ? 'text-emerald-400'
                                : readiness.tone === 'amber'
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                            }
                          >
                            {readiness.label}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void onPinClipToKnight(clip.name)}
                          className={`px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                            pinned
                              ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#dfc486]'
                              : 'border-white/15 text-neutral-300 hover:border-white/30'
                          }`}
                        >
                          {pinned ? 'Pinned Base Ref' : 'Pin as Base Ref'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveClip(clip.id)}
                          className="p-1.5 text-neutral-500 hover:text-rose-400 cursor-pointer"
                          title="Delete clip"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <audio controls src={clip.url} className="w-full h-8" />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Right: Jarvis Continuous Voice Dispatch & Automation Rules */}
      <section className="xl:col-span-6 border border-white/10 bg-[#0d1219] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Jarvis Continuous Voice Dispatch
            </h3>
            <p className="text-xs text-neutral-400">
              Assimilated local-first wake-word listener &amp; device workflow router with Excalibur L4 gating.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleJarvisMic}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border cursor-pointer whitespace-nowrap ${
                jarvisListening
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-[#121924] border-[#d4af37]/60 text-[#dfc486] hover:bg-[#d4af37] hover:text-[#080b10]'
              }`}
            >
              {jarvisListening ? <MicOff className="w-3.5 h-3.5" /> : <Radio className="w-3.5 h-3.5" />}
              {jarvisListening ? 'Stop Wake Listener' : 'Start Wake Listener'}
            </button>
            <button
              type="button"
              disabled={savingJarvis}
              onClick={async () => {
                setSavingJarvis(true);
                try {
                  await onSaveJarvis(draftJarvis);
                } finally {
                  setSavingJarvis(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {savingJarvis ? 'Saving…' : 'Save Jarvis'}
            </button>
          </div>
        </div>

        {jarvisError && (
          <div className="border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-xs text-amber-200">
            {jarvisError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs text-neutral-400">
            <span>Wake Phrase</span>
            <input
              type="text"
              value={draftJarvis.wakePhrase}
              onChange={(e) => setDraftJarvis((prev) => ({ ...prev, wakePhrase: e.target.value }))}
              className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs text-neutral-400">
            <span>Paired Target Device</span>
            <input
              type="text"
              value={draftJarvis.targetDevice}
              onChange={(e) => setDraftJarvis((prev) => ({ ...prev, targetDevice: e.target.value }))}
              className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
            />
          </label>
        </div>

        {jarvisHeardText && (
          <div className="flex items-center justify-between gap-2 border border-white/10 bg-[#080b10] px-3 py-2 text-xs">
            <span className="text-neutral-400 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[#dfc486]" />
              Heard: <strong className="text-white">&ldquo;{jarvisHeardText}&rdquo;</strong>
            </span>
            <span className="font-mono text-[11px] text-emerald-400">Active</span>
          </div>
        )}

        {/* Automation Rules List */}
        <div className="divide-y divide-white/10 border border-white/10 bg-[#080b10]">
          {draftJarvis.rules.map((rule) => {
            const knight = knights.find((k) => k.id === rule.targetKnightId);
            return (
              <div
                key={rule.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-white font-medium">
                    <span className="font-mono text-[#dfc486]">&ldquo;{rule.phrase}&rdquo;</span>
                    <span className="text-neutral-500">·</span>
                    <span>{knight?.name || rule.targetKnightId}</span>
                    <span className="text-neutral-500">·</span>
                    <span
                      className={`font-mono text-[11px] ${
                        rule.requiresBioAuth ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {rule.riskTier} {rule.requiresBioAuth ? 'Excalibur Gate' : 'Auto-Safe'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-neutral-400 truncate">{rule.actionSummary}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void onTriggerJarvisRoute(
                        `${draftJarvis.wakePhrase}, ${rule.phrase}: ${rule.actionSummary}`,
                        rule.targetKnightId,
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-white/15 bg-[#121924] hover:border-[#d4af37] text-neutral-200 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3 h-3 text-[#dfc486]" />
                    Test Trigger
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftJarvis((prev) => ({
                        ...prev,
                        rules: prev.rules.filter((r) => r.id !== rule.id),
                      }))
                    }
                    className="p-1 text-neutral-500 hover:text-rose-400 cursor-pointer"
                    title="Remove rule"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add New Wake Rule */}
        <form onSubmit={handleAddJarvisRule} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-white/10">
          <input
            type="text"
            value={newRulePhrase}
            onChange={(e) => setNewRulePhrase(e.target.value)}
            placeholder="Trigger phrase…"
            className="sm:col-span-3 bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:border-[#d4af37] focus:outline-none"
          />
          <select
            value={newRuleKnight}
            onChange={(e) => setNewRuleKnight(e.target.value)}
            className="sm:col-span-3 bg-[#080b10] border border-white/15 px-2 py-1.5 text-xs text-white focus:border-[#d4af37] focus:outline-none"
          >
            {knights.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={newRuleAction}
            onChange={(e) => setNewRuleAction(e.target.value)}
            placeholder="Action summary…"
            className="sm:col-span-3 bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:border-[#d4af37] focus:outline-none"
          />
          <select
            value={newRuleRisk}
            onChange={(e) => setNewRuleRisk(e.target.value as RiskTier)}
            className="sm:col-span-1 bg-[#080b10] border border-white/15 px-1.5 py-1.5 text-xs font-mono text-white focus:border-[#d4af37] focus:outline-none"
          >
            <option value="L1">L1</option>
            <option value="L2">L2</option>
            <option value="L3">L3</option>
            <option value="L4">L4</option>
          </select>
          <button
            type="submit"
            disabled={!newRulePhrase.trim() || !newRuleAction.trim()}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold border border-[#d4af37]/60 text-[#dfc486] hover:bg-[#d4af37] hover:text-[#080b10] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Rule
          </button>
        </form>

        <div className="flex items-center gap-2 text-[11px] text-neutral-400">
          <Shield className="w-3.5 h-3.5 text-[#dfc486] shrink-0" />
          <span>
            Jarvis rules marked L4 automatically pause at the Excalibur Bio-Auth gate until a signed lease is present.
          </span>
        </div>
      </section>
    </div>
  );
};
