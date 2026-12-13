import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileAudio,
  Languages,
  Loader2,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Radio,
  Upload,
} from 'lucide-react';

export type LiveCommsMode = 'live_voice' | 'live_translate' | 'transcribe';

interface TranscriptTurn {
  id: string;
  speaker: 'you' | 'model' | 'transcript';
  text: string;
  time: string;
}

const TARGET_LANGUAGES = [
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'de', label: 'German (Deutsch)' },
  { code: 'ja', label: 'Japanese (日本語)' },
  { code: 'ko', label: 'Korean (한국어)' },
  { code: 'zh', label: 'Mandarin (中文)' },
  { code: 'pt', label: 'Portuguese (Português)' },
  { code: 'it', label: 'Italian (Italiano)' },
  { code: 'ar', label: 'Arabic (العربية)' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'en', label: 'English' },
];

const VOICE_OPTIONS = ['Fenrir', 'Zephyr', 'Kore', 'Puck', 'Charon'];

function float32ToPcm16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const count = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read audio file.'));
    reader.readAsDataURL(file);
  });
}

interface LiveCommsAudioPanelProps {
  mode: LiveCommsMode;
  onRefresh: () => void;
  initialPersona?: string;
  initialVoiceName?: string;
  moodLabel?: string;
  prosodyDirective?: string;
}

export const LiveCommsAudioPanel: React.FC<LiveCommsAudioPanelProps> = ({
  mode,
  onRefresh,
  initialPersona,
  initialVoiceName,
  moodLabel,
  prosodyDirective,
}) => {
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Voice & Translate config
  const [persona, setPersona] = useState(initialPersona || 'Merlin');
  const [voiceName, setVoiceName] = useState(initialVoiceName || 'Fenrir');
  const [targetLang, setTargetLang] = useState('es');
  const [translateVoice, setTranslateVoice] = useState('mirror');

  useEffect(() => {
    if (initialPersona && !connected) setPersona(initialPersona);
  }, [initialPersona, connected]);

  useEffect(() => {
    if (initialVoiceName && !connected) setVoiceName(initialVoiceName);
  }, [initialVoiceName, connected]);

  // Live transcripts
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [interimText, setInterimText] = useState('');
  const [micLevel, setMicLevel] = useState(0);

  // Uploaded audio transcription state
  const [audioFileName, setAudioFileName] = useState('');
  const [audioFileMime, setAudioFileMime] = useState('audio/mp3');
  const [audioFileBase64, setAudioFileBase64] = useState<string | null>(null);
  const [includeTimestamps, setIncludeTimestamps] = useState(false);
  const [transcribingFile, setTranscribingFile] = useState(false);
  const [fileTranscript, setFileTranscript] = useState('');

  // Audio + WS refs (never stale inside onaudioprocess)
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const stopOutputPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore already stopped
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const schedulePcmPlayback = useCallback((base64Audio: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    if (outCtx.state === 'suspended') {
      void outCtx.resume();
    }
    const samples = base64Pcm16ToFloat32(base64Audio);
    if (samples.length === 0) return;

    const buffer = outCtx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outCtx.destination);

    const startAt = Math.max(outCtx.currentTime, nextStartTimeRef.current);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(src);
    src.onended = () => {
      activeSourcesRef.current.delete(src);
    };
  }, []);

  const stopLiveSession = useCallback(() => {
    stopOutputPlayback();

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setConnected(false);
    setConnecting(false);
    setMicLevel(0);
    setInterimText('');
  }, [stopOutputPlayback]);

  // Tear down when switching modes or unmounting
  useEffect(() => {
    stopLiveSession();
    setErrorMessage(null);
    setStatusMessage(null);
    return () => {
      stopLiveSession();
    };
  }, [mode, stopLiveSession]);

  const appendTurn = (speaker: TranscriptTurn['speaker'], text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTurns((prev) => [
      ...prev.slice(-40),
      {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        speaker,
        text: clean,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      },
    ]);
  };

  const startLiveSession = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setConnecting(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      mediaStreamRef.current = stream;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      let wsPath = '/ws/live-voice';
      const params = new URLSearchParams();

      if (mode === 'live_voice') {
        wsPath = '/ws/live-voice';
        params.set('voice', voiceName);
        params.set('persona', persona);
        if (moodLabel) params.set('mood', moodLabel);
        if (prosodyDirective) params.set('directive', prosodyDirective.slice(0, 420));
      } else if (mode === 'live_translate') {
        wsPath = '/ws/live-translate';
        params.set('targetLang', targetLang);
        params.set('voice', translateVoice);
      } else {
        wsPath = '/ws/live-transcribe';
      }

      const ws = new WebSocket(`${protocol}//${window.location.host}${wsPath}?${params.toString()}`);
      wsRef.current = ws;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      const inputCtx = new AudioCtx({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;

      if (mode !== 'transcribe') {
        const outputCtx = new AudioCtx({ sampleRate: 24000 });
        outputCtxRef.current = outputCtx;
      }

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (event) => {
          const activeWs = wsRef.current;
          if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;
          const samples = event.inputBuffer.getChannelData(0);
          let sumSq = 0;
          for (let i = 0; i < samples.length; i++) sumSq += samples[i] * samples[i];
          const rms = Math.min(100, Math.round(Math.sqrt(sumSq / samples.length) * 320));
          setMicLevel(rms);
          const b64 = float32ToPcm16Base64(samples);
          activeWs.send(JSON.stringify({ audio: b64 }));
        };

        source.connect(processor);
        processor.connect(inputCtx.destination);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            ready?: boolean;
            model?: string;
            audio?: string;
            interrupted?: boolean;
            inputTranscript?: string;
            outputTranscript?: string;
            transcript?: string;
            interimTranscript?: string;
            error?: string;
            closed?: boolean;
          };

          if (msg.ready) {
            setConnected(true);
            setConnecting(false);
            setStatusMessage(`Connected live stream (${msg.model || mode}). Speak into your microphone.`);
          }
          if (msg.error) {
            setErrorMessage(msg.error);
            stopLiveSession();
          }
          if (msg.interrupted) {
            stopOutputPlayback();
          }
          if (msg.audio) {
            schedulePcmPlayback(msg.audio);
          }
          if (msg.inputTranscript) {
            appendTurn('you', msg.inputTranscript);
          }
          if (msg.outputTranscript) {
            appendTurn('model', msg.outputTranscript);
          }
          if (msg.interimTranscript !== undefined) {
            setInterimText(msg.interimTranscript);
          }
          if (msg.transcript) {
            setInterimText('');
            appendTurn('transcript', msg.transcript);
          }
          if (msg.closed) {
            stopLiveSession();
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setErrorMessage('WebSocket connection error while bridging to Gemini Live API.');
        stopLiveSession();
      };

      ws.onclose = () => {
        setConnected(false);
        setConnecting(false);
      };
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Microphone access or Live API initialization failed.',
      );
      stopLiveSession();
    }
  };

  const handleTranscribeUploadedFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!audioFileBase64) {
      setErrorMessage('Select an audio file (.mp3, .wav, .webm, .m4a, .ogg) first.');
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setTranscribingFile(true);
    try {
      const res = await fetch('/api/gemini/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: audioFileBase64,
          mimeType: audioFileMime,
          fileName: audioFileName,
          includeTimestamps,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Audio file transcription failed.');
        return;
      }
      setFileTranscript(data.transcript || '');
      setStatusMessage(`Transcribed "${audioFileName}" via gemini-3.5-transcribe.`);
      onRefresh();
    } catch {
      setErrorMessage('Network error contacting /api/gemini/transcribe.');
    } finally {
      setTranscribingFile(false);
    }
  };

  return (
    <div className="space-y-4">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 border border-rose-500/40 bg-rose-950/25 px-4 py-3 text-sm text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMessage}</span>
        </div>
      )}
      {statusMessage && (
        <div
          aria-live="polite"
          className="flex items-start gap-3 border border-emerald-500/40 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* LIVE VOICE OR LIVE TRANSLATION CONTROL DECK */}
      {(mode === 'live_voice' || mode === 'live_translate') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 border border-white/10 bg-[#0b1017]/95 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37] flex items-center gap-2">
                {mode === 'live_voice' ? (
                  <PhoneCall className="w-3.5 h-3.5" />
                ) : (
                  <Languages className="w-3.5 h-3.5" />
                )}
                {mode === 'live_voice'
                  ? 'Live Voice (gemini-4-live)'
                  : 'Live Translation (gemini-4-live-translate)'}
              </span>
              <span
                className={`font-mono text-[10px] uppercase ${
                  connected ? 'text-emerald-400' : 'text-neutral-500'
                }`}
              >
                {connected ? 'LIVE 16k→24k PCM' : 'STANDBY'}
              </span>
            </div>

            {mode === 'live_voice' ? (
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs text-neutral-400">
                  <span className="font-mono uppercase text-[10px]">Round Table Persona</span>
                  <select
                    value={persona}
                    disabled={connected}
                    onChange={(e) => setPersona(e.target.value)}
                    className="w-full bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs text-neutral-100 disabled:opacity-60"
                  >
                    <option value="Merlin">Merlin (Architect)</option>
                    <option value="Arthur">King Arthur (Authority)</option>
                    <option value="Anya">Anya (Intent Compiler)</option>
                    <option value="Heimdall">Heimdall (Perimeter)</option>
                    {initialPersona &&
                      !['Merlin', 'Arthur', 'Anya', 'Heimdall'].includes(initialPersona) && (
                        <option value={initialPersona}>{initialPersona} (Citadel Sync)</option>
                      )}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-neutral-400">
                  <span className="font-mono uppercase text-[10px]">Preset Voice</span>
                  <select
                    value={voiceName}
                    disabled={connected}
                    onChange={(e) => setVoiceName(e.target.value)}
                    className="w-full bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs text-neutral-100 disabled:opacity-60"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs text-neutral-400">
                  <span className="font-mono uppercase text-[10px]">Target Language</span>
                  <select
                    value={targetLang}
                    disabled={connected}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="w-full bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs text-neutral-100 disabled:opacity-60"
                  >
                    {TARGET_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs text-neutral-400">
                  <span className="font-mono uppercase text-[10px]">Interpreter Voice</span>
                  <select
                    value={translateVoice}
                    disabled={connected}
                    onChange={(e) => setTranslateVoice(e.target.value)}
                    className="w-full bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs text-neutral-100 disabled:opacity-60"
                  >
                    <option value="mirror">Mirror Speaker Voice</option>
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        Preset: {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {/* Live Mic Meter */}
            <div className="space-y-1.5 border border-white/10 bg-[#080b10] p-3">
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
                <span>Microphone PCM Level (16 kHz)</span>
                <span className="tabular-nums">{micLevel}%</span>
              </div>
              <div className="h-1.5 w-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#d4af37] transition-all duration-75"
                  style={{ width: `${micLevel}%` }}
                />
              </div>
            </div>

            {connected ? (
              <button
                type="button"
                onClick={stopLiveSession}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                End Live Audio Session
              </button>
            ) : (
              <button
                type="button"
                disabled={connecting}
                onClick={() => void startLiveSession()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-60 cursor-pointer"
              >
                {connecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
                {connecting
                  ? 'Bridging to Gemini Live v1beta…'
                  : mode === 'live_voice'
                    ? 'Start Live Voice Conversation'
                    : 'Start Real-Time Speech Translation'}
              </button>
            )}
          </div>

          {/* Live Transcript Stream */}
          <div className="lg:col-span-7 border border-white/10 bg-[#070a0f] p-5 flex flex-col min-h-[320px]">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5 mb-3">
              <span className="text-xs font-mono uppercase tracking-[0.16em] text-neutral-300">
                {mode === 'live_voice'
                  ? 'Bidirectional Conversation Transcript'
                  : 'Source Speech & Live Translation Feed'}
              </span>
              {turns.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTurns([])}
                  className="text-[11px] font-mono text-neutral-500 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[340px] pr-1">
              {turns.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-neutral-500 space-y-2 py-12">
                  <Radio className="w-7 h-7 text-neutral-600" />
                  <p className="text-xs font-mono max-w-sm">
                    {mode === 'live_voice'
                      ? 'Start a live session to speak directly with the Round Table via gemini-4-live.'
                      : 'Speak naturally — gemini-4-live-translate streams low-latency spoken translations back at 24 kHz.'}
                  </p>
                </div>
              ) : (
                turns.map((turn) => (
                  <div
                    key={turn.id}
                    className={`p-3 border text-xs leading-relaxed ${
                      turn.speaker === 'you'
                        ? 'border-white/10 bg-[#0d1219] text-neutral-200'
                        : 'border-[#d4af37]/30 bg-[#121924] text-neutral-100'
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] text-neutral-500 mb-1">
                      <span className={turn.speaker === 'model' ? 'text-[#d4af37]' : ''}>
                        {turn.speaker === 'you'
                          ? 'OPERATOR MIC'
                          : mode === 'live_translate'
                            ? `TRANSLATED (${targetLang.toUpperCase()})`
                            : persona.toUpperCase()}
                      </span>
                      <span className="tabular-nums">{turn.time}</span>
                    </div>
                    <div>{turn.text}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* DUAL-MODE AUDIO TRANSCRIPTION (LIVE MIC + FILE UPLOAD) */}
      {mode === 'transcribe' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Live Streaming Transcription */}
          <div className="border border-white/10 bg-[#0b1017]/95 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37] flex items-center gap-2">
                <Mic className="w-3.5 h-3.5" />
                Live Streaming Mic (gemini-3.5-transcribe-live)
              </span>
              <span className="font-mono text-[10px] text-neutral-500 tabular-nums">
                {connected ? `MIC ${micLevel}%` : 'IDLE'}
              </span>
            </div>

            {connected ? (
              <button
                type="button"
                onClick={stopLiveSession}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
              >
                <MicOff className="w-4 h-4" />
                Stop Live Transcription
              </button>
            ) : (
              <button
                type="button"
                disabled={connecting}
                onClick={() => void startLiveSession()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-60 cursor-pointer"
              >
                {connecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
                Start Real-Time Dictation
              </button>
            )}

            <div className="border border-white/10 bg-[#070a0f] p-4 min-h-[220px] max-h-[300px] overflow-y-auto space-y-2 text-xs">
              {turns.length === 0 && !interimText ? (
                <div className="text-neutral-500 font-mono">
                  Finalized and interim transcripts stream here in real time.
                </div>
              ) : (
                <>
                  {turns.map((t) => (
                    <div key={t.id} className="text-neutral-100 leading-relaxed">
                      <span className="font-mono text-[10px] text-neutral-500 mr-2 tabular-nums">
                        [{t.time}]
                      </span>
                      {t.text}
                    </div>
                  ))}
                  {interimText && (
                    <div className="text-amber-300/80 italic">{interimText}…</div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Pre-Recorded Audio File Upload Transcription */}
          <form
            onSubmit={handleTranscribeUploadedFile}
            className="border border-white/10 bg-[#0b1017]/95 p-5 space-y-4"
          >
            <div className="text-xs font-mono uppercase tracking-[0.16em] text-[#d4af37] flex items-center gap-2">
              <FileAudio className="w-3.5 h-3.5" />
              Uploaded Audio File (gemini-3.5-transcribe)
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border border-white/10 bg-[#080b10] p-3">
              <label className="inline-flex items-center gap-2 px-3 py-2 border border-white/15 bg-[#121924] text-xs text-neutral-100 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#d4af37]" />
                {audioFileName || 'Choose Audio (.mp3, .wav, .webm, .m4a)'}
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setAudioFileName(f.name);
                    setAudioFileMime(f.type || 'audio/mp3');
                    setAudioFileBase64(await readFileAsBase64(f));
                  }}
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeTimestamps}
                  onChange={(e) => setIncludeTimestamps(e.target.checked)}
                />
                Speaker Labels &amp; Timestamps
              </label>
            </div>

            <button
              type="submit"
              disabled={transcribingFile || !audioFileBase64}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#121924] border border-[#d4af37]/50 text-[#d4af37] hover:bg-[#d4af37] hover:text-[#080b10] disabled:opacity-50 cursor-pointer"
            >
              {transcribingFile ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileAudio className="w-4 h-4" />
              )}
              {transcribingFile ? 'Transcribing Audio File…' : 'Transcribe Uploaded Audio'}
            </button>

            <div className="border border-white/10 bg-[#070a0f] p-4 min-h-[160px] max-h-[260px] overflow-y-auto">
              {fileTranscript ? (
                <pre className="whitespace-pre-wrap text-xs text-neutral-200 font-sans leading-relaxed">
                  {fileTranscript}
                </pre>
              ) : (
                <div className="text-xs font-mono text-neutral-500">
                  Upload any pre-recorded audio clip to generate an accurate transcript via gemini-3.5-transcribe.
                </div>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
