import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  AudioLines,
  CheckCircle2,
  FileAudio,
  Flame,
  Languages,
  Loader2,
  PhoneCall,
  Play,
  Users,
  Volume2,
} from 'lucide-react';
import type { EcosystemSnapshot, VoicePersonaId } from '../shared/types';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';
import { LiveCommsAudioPanel, type LiveCommsMode } from './LiveCommsAudioPanel.tsx';

interface MultivoiceMerlinViewProps {
  snapshot: EcosystemSnapshot;
  onRefresh: () => void;
  onNavigateToExcalibur: () => void;
}

const PERSONA_PORTRAITS: Record<VoicePersonaId, string> = {
  merlin: '/src/assets/images/persona_merlin_1797031293595.jpg',
  arthur: '/src/assets/images/persona_arthur_1797031294666.jpg',
  anya: '/src/assets/images/persona_anya_1797031294612.jpg',
  heimdall: '/src/assets/images/persona_heimdall_1797031295193.jpg',
};

const PERSONA_PRESET_SCRIPTS: Record<VoicePersonaId, string> = {
  merlin:
    'Round Table status confirmed. All six Camelot-OS contract invariants hold at Epoch fourteen, and the Vmax Hypervisor remains well below the four-gigabyte sovereign memory floor.',
  arthur:
    'By Sovereign Lease and Ed25519 Authority Epoch, high-risk mission promotions remain bound to exact manifest digests and Excalibur verification before execution.',
  anya:
    'Twin-Brain reconciliation complete. External provider evidence remains strictly fenced while Open-Notebooks preserves tenant-scoped semantic memory across the World Tree.',
  heimdall:
    'Bifrost perimeter locked. Ed25519 envelope verification is active across all four inference routers, and Shadow Subspace enforces zero host escalation.',
};

export const MultivoiceMerlinView: React.FC<MultivoiceMerlinViewProps> = ({
  snapshot,
  onRefresh,
  onNavigateToExcalibur,
}) => {
  const personas = snapshot.voicePersonas || [];
  const [voiceMode, setVoiceMode] = useState<'tts' | LiveCommsMode>('tts');
  const [selectedPersonaId, setSelectedPersonaId] = useState<VoicePersonaId>('merlin');
  const [scriptText, setScriptText] = useState<string>(PERSONA_PRESET_SCRIPTS.merlin);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Single-speaker TTS state
  const [synthesizing, setSynthesizing] = useState(false);
  const [singleAudioUrl, setSingleAudioUrl] = useState<string | null>(null);
  const [singleMeta, setSingleMeta] = useState<{
    speaker: string;
    voice: string;
    model: string;
    receiptHash: string;
  } | null>(null);

  // Dual-speaker Council Dialogue state
  const [speakerAId, setSpeakerAId] = useState<VoicePersonaId>('merlin');
  const [speakerBId, setSpeakerBId] = useState<VoicePersonaId>('heimdall');
  const [councilTopic, setCouncilTopic] = useState(
    'Balancing 4 GB edge memory limits with zero-downtime Bifrost inference failover',
  );
  const [generatingDialogue, setGeneratingDialogue] = useState(false);
  const [dialogueAudioUrl, setDialogueAudioUrl] = useState<string | null>(null);
  const [dialogueResult, setDialogueResult] = useState<{
    lines: Array<{ speaker: string; text: string }>;
    model: string;
    scriptModel: string;
    receiptHash: string;
  } | null>(null);

  // Status / error banners
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const selectedPersona = useMemo(
    () => personas.find((p) => p.id === selectedPersonaId) ?? personas[0],
    [personas, selectedPersonaId],
  );

  const handleSelectPersona = (id: VoicePersonaId) => {
    setSelectedPersonaId(id);
    setScriptText(PERSONA_PRESET_SCRIPTS[id]);
    setErrorMessage(null);
  };

  const handleSynthesizeVoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setSynthesizing(true);
    try {
      const res = await fetch('/api/voice/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personaId: selectedPersonaId, text: scriptText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Voice synthesis failed.');
        return;
      }
      const mime = data.mimeType || 'audio/wav';
      setSingleAudioUrl(`data:${mime};base64,${data.audioBase64}`);
      setSingleMeta({
        speaker: data.persona?.name || selectedPersona?.name || selectedPersonaId,
        voice: data.persona?.voiceName || selectedPersona?.voiceName || 'Fenrir',
        model: data.model || 'gemini-3.8-flash-lite-tts',
        receiptHash: data.receipt?.receiptHash || '',
      });
      setStatusMessage(
        `Synthesized live ${data.persona?.name || selectedPersonaId} WAV briefing and recorded SHA-256 receipt.`,
      );
      onRefresh();
    } catch {
      setErrorMessage('Network error while contacting /api/voice/synthesize.');
    } finally {
      setSynthesizing(false);
    }
  };

  const handleGenerateDialogue = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    if (speakerAId === speakerBId) {
      setErrorMessage('Choose two different Round Table personas for a Council dialogue.');
      return;
    }
    setGeneratingDialogue(true);
    try {
      const res = await fetch('/api/voice/dialogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speakerAId, speakerBId, topic: councilTopic }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Council dialogue generation failed.');
        return;
      }
      const mime = data.mimeType || 'audio/wav';
      setDialogueAudioUrl(`data:${mime};base64,${data.audioBase64}`);
      setDialogueResult({
        lines: data.lines || [],
        model: data.model || 'gemini-3.8-flash-tts',
        scriptModel: data.scriptModel || 'gemini-4-hydrogen',
        receiptHash: data.receipt?.receiptHash || '',
      });
      setStatusMessage('Generated dual-speaker Round Table Council dialogue WAV and ledger receipt.');
      onRefresh();
    } catch {
      setErrorMessage('Network error while contacting /api/voice/dialogue.');
    } finally {
      setGeneratingDialogue(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Band */}
      <WorkspaceHeaderBanner
        compact
        kicker="Invisioned Marketing · Multivoice & Live Comms Studio"
        title="Multivoice, Live Voice, Translation & Transcription"
        description="Synthesize Arthurian TTS briefings, hold real-time bidirectional Live Voice conversations (gemini-4-live), run live speech-to-speech translation (gemini-4-live-translate), and transcribe live mic or uploaded audio."
        actions={
          <button
            type="button"
            onClick={onNavigateToExcalibur}
            className="flex items-center gap-2 border border-[#d4af37]/60 bg-[#d4af37]/10 px-4 py-2 text-xs font-mono uppercase tracking-wider text-[#d4af37] transition-colors hover:bg-[#d4af37] hover:text-[#050505] cursor-pointer whitespace-nowrap"
          >
            <Flame className="h-3.5 w-3.5" />
            Open Merlin&apos;s Forge in Excalibur
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        }
      />

      {/* Audio Mode Switcher */}
      <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-3" role="tablist">
        {[
          { id: 'tts' as const, label: 'TTS & Council Briefings', icon: Volume2 },
          { id: 'live_voice' as const, label: 'Live Voice (gemini-4-live)', icon: PhoneCall },
          { id: 'live_translate' as const, label: 'Live Translation', icon: Languages },
          { id: 'transcribe' as const, label: 'Transcribe (Live + File)', icon: FileAudio },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = voiceMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setVoiceMode(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#121924] text-white border-[#d4af37]/55'
                  : 'bg-[#0a0e15] text-neutral-400 border-white/10 hover:text-white hover:border-white/20'
              }`}
            >
              <Icon className="w-3.5 h-3.5" style={{ color: active ? '#d4af37' : '#737b8a' }} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {voiceMode !== 'tts' ? (
        <LiveCommsAudioPanel mode={voiceMode} onRefresh={onRefresh} />
      ) : (
        <>
      {/* Actionable Error / Status Banners */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 border border-red-500/40 bg-red-950/25 px-4 py-3 text-sm text-red-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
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

      {/* Round Table Arthurian Persona Deck */}
      <section aria-label="Round Table Voice Personas">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-['Cinzel'] text-sm font-semibold uppercase tracking-[0.2em] text-zinc-300">
            Round Table Persona Roster
          </h2>
          <span className="font-mono text-xs text-zinc-500">
            4 Sovereign Voices · WAV 24kHz Output
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {personas.map((persona) => {
            const isSelected = persona.id === selectedPersonaId;
            const imgSrc = PERSONA_PORTRAITS[persona.id];
            const imgFailed = failedImages[persona.id];
            return (
              <button
                key={persona.id}
                type="button"
                onClick={() => handleSelectPersona(persona.id)}
                className={`group flex flex-col border text-left transition-colors ${
                  isSelected
                    ? 'border-[#d4af37] bg-[#111015]'
                    : 'border-zinc-800/90 bg-[#0c0c0f] hover:border-zinc-700'
                }`}
              >
                <div className="relative aspect-square w-full overflow-hidden bg-gradient-to-br from-[#141218] via-[#0b0b0f] to-[#1a150a]">
                  {!imgFailed ? (
                    <img
                      src={imgSrc}
                      alt={`${persona.name} — ${persona.title}`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [persona.id]: true }))
                      }
                      className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center font-['Cinzel'] text-3xl text-[#d4af37]/70">
                      {persona.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050505] via-[#050505]/30 to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                    <div>
                      <p className="font-['Cinzel'] text-lg font-semibold text-zinc-100">
                        {persona.name}
                      </p>
                      <p className="text-xs text-[#d4af37]">{persona.title}</p>
                    </div>
                    <span className="border border-zinc-700/80 bg-[#050505]/90 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-300">
                      {persona.voiceName}
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <p className="text-xs leading-relaxed text-zinc-400">{persona.tagline}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-zinc-800/80 pt-2.5 font-mono text-[11px]">
                    <span className="text-zinc-500">{persona.division}</span>
                    <span className={isSelected ? 'text-[#d4af37]' : 'text-zinc-500'}>
                      {isSelected ? 'SELECTED' : 'SELECT'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {/* Single Persona Briefing Synthesizer */}
            <section className="flex flex-col border border-zinc-800/90 bg-[#0c0c0f] p-6">
              <div className="flex items-start justify-between gap-4 border-b border-zinc-800/80 pb-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#d4af37]">
                    Single-Speaker Synthesis · gemini-3.8-flash-lite-tts
                  </p>
                  <h3 className="mt-1 font-['Cinzel'] text-lg font-semibold text-zinc-100">
                    {selectedPersona?.name || 'Merlin'} Voice Briefing
                  </h3>
                </div>
                <Volume2 className="h-5 w-5 text-[#d4af37]" />
              </div>

              <form onSubmit={handleSynthesizeVoice} className="mt-4 flex flex-1 flex-col gap-4">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <label htmlFor="voice-script" className="font-mono uppercase tracking-wider text-zinc-400">
                      Briefing Script ({selectedPersona?.voiceName})
                    </label>
                    <span className="font-mono tabular-nums text-zinc-500">
                      {scriptText.length} / 1200
                    </span>
                  </div>
                  <textarea
                    id="voice-script"
                    rows={4}
                    maxLength={1200}
                    value={scriptText}
                    onChange={(e) => setScriptText(e.target.value)}
                    placeholder="Enter operational briefing text for Arthurian voice synthesis..."
                    className="w-full border border-zinc-800 bg-[#050505] p-3 text-sm text-zinc-100 placeholder-zinc-600 focus:border-[#d4af37] focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setScriptText(PERSONA_PRESET_SCRIPTS[selectedPersonaId])}
                    className="border border-zinc-800 px-3 py-2 font-mono text-xs text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-200"
                  >
                    Load Preset Script
                  </button>
                  <button
                    type="submit"
                    disabled={synthesizing || scriptText.trim().length < 2}
                    className="flex items-center gap-2 border border-[#d4af37] bg-[#d4af37] px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#050505] transition-colors hover:bg-[#e5c158] disabled:opacity-50"
                  >
                    {synthesizing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Synthesizing…
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        Synthesize Voice
                      </>
                    )}
                  </button>
                </div>
              </form>

              {singleAudioUrl && singleMeta && (
                <div className="mt-5 border border-[#d4af37]/30 bg-[#050505] p-4">
                  <div className="mb-2 flex items-center justify-between font-mono text-[11px]">
                    <span className="text-[#d4af37]">
                      {singleMeta.speaker} · {singleMeta.voice} · {singleMeta.model}
                    </span>
                    <span className="text-zinc-500">Receipt {singleMeta.receiptHash}</span>
                  </div>
                  <audio controls src={singleAudioUrl} className="w-full" />
                </div>
              )}
            </section>

            {/* Dual-Speaker Council Dialogue */}
            <section className="flex flex-col border border-zinc-800/90 bg-[#0c0c0f] p-6">
              <div className="flex items-start justify-between gap-4 border-b border-zinc-800/80 pb-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#d4af37]">
                    Dual-Speaker Council · gemini-3.8-flash-tts
                  </p>
                  <h3 className="mt-1 font-['Cinzel'] text-lg font-semibold text-zinc-100">
                    Round Table Voice Debate
                  </h3>
                </div>
                <Users className="h-5 w-5 text-[#d4af37]" />
              </div>

              <form onSubmit={handleGenerateDialogue} className="mt-4 flex flex-1 flex-col gap-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="speaker-a"
                      className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-zinc-400"
                    >
                      Speaker One
                    </label>
                    <select
                      id="speaker-a"
                      value={speakerAId}
                      onChange={(e) => setSpeakerAId(e.target.value as VoicePersonaId)}
                      className="w-full border border-zinc-800 bg-[#050505] px-3 py-2 text-sm text-zinc-100 focus:border-[#d4af37] focus:outline-none"
                    >
                      {personas.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.voiceName})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="speaker-b"
                      className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-zinc-400"
                    >
                      Speaker Two
                    </label>
                    <select
                      id="speaker-b"
                      value={speakerBId}
                      onChange={(e) => setSpeakerBId(e.target.value as VoicePersonaId)}
                      className="w-full border border-zinc-800 bg-[#050505] px-3 py-2 text-sm text-zinc-100 focus:border-[#d4af37] focus:outline-none"
                    >
                      {personas.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.voiceName})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="council-topic"
                    className="mb-1.5 block font-mono text-[11px] uppercase tracking-wider text-zinc-400"
                  >
                    Council Topic
                  </label>
                  <input
                    id="council-topic"
                    type="text"
                    maxLength={400}
                    value={councilTopic}
                    onChange={(e) => setCouncilTopic(e.target.value)}
                    placeholder="Topic for the 2-speaker Council exchange..."
                    className="w-full border border-zinc-800 bg-[#050505] px-3 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:border-[#d4af37] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={generatingDialogue || councilTopic.trim().length < 4}
                    className="flex items-center gap-2 border border-[#d4af37] bg-[#d4af37]/15 px-5 py-2 text-xs font-semibold uppercase tracking-wider text-[#d4af37] transition-colors hover:bg-[#d4af37] hover:text-[#050505] disabled:opacity-50"
                  >
                    {generatingDialogue ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Forging Council Audio…
                      </>
                    ) : (
                      <>
                        <AudioLines className="h-3.5 w-3.5" />
                        Generate Council Dialogue
                      </>
                    )}
                  </button>
                </div>
              </form>

              {dialogueAudioUrl && dialogueResult && (
                <div className="mt-5 space-y-3 border border-[#d4af37]/30 bg-[#050505] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="text-[#d4af37]">
                      {dialogueResult.scriptModel} + {dialogueResult.model}
                    </span>
                    <span className="text-zinc-500">Receipt {dialogueResult.receiptHash}</span>
                  </div>
                  <audio controls src={dialogueAudioUrl} className="w-full" />
                  <div className="space-y-2 border-t border-zinc-800/80 pt-3">
                    {dialogueResult.lines.map((line, i) => (
                      <div key={i} className="text-xs leading-relaxed">
                        <span className="font-mono font-semibold text-[#d4af37]">
                          {line.speaker}:{' '}
                        </span>
                        <span className="text-zinc-300">{line.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Recent Voice Synthesis Ledger */}
          <section className="border border-zinc-800/90 bg-[#0c0c0f] p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-['Cinzel'] text-sm font-semibold uppercase tracking-[0.2em] text-zinc-200">
                Recent Voice Provenance Receipts
              </h3>
              <span className="font-mono text-xs tabular-nums text-zinc-500">
                {snapshot.voiceLogs?.length || 0} recorded
              </span>
            </div>
            {(snapshot.voiceLogs || []).length === 0 ? (
              <p className="border border-zinc-800/80 bg-[#050505] p-4 text-xs text-zinc-500">
                No voice briefings synthesized in this runtime session yet. Select a persona above
                and run Synthesize Voice or Generate Council Dialogue.
              </p>
            ) : (
              <div className="divide-y divide-zinc-800/80 border border-zinc-800/80 bg-[#050505]">
                {(snapshot.voiceLogs || []).map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col gap-1.5 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <span className="font-mono uppercase text-[#d4af37]">
                        [{log.mode === 'dialogue' ? 'COUNCIL' : 'SOLO'}] {log.speakers.join(' × ')}
                      </span>
                      <p className="mt-0.5 truncate text-zinc-300">{log.scriptPreview}</p>
                    </div>
                    <div className="shrink-0 font-mono text-[11px] text-zinc-500">
                      {log.model} · {log.receiptHash}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
      </div>
        </>
      )}
    </div>
  );
};
