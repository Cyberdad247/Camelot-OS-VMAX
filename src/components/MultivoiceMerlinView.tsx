import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  AudioLines,
  Box,
  CheckCircle2,
  Download,
  FileAudio,
  Flame,
  Languages,
  Loader2,
  Mic,
  PhoneCall,
  Play,
  Plus,
  Save,
  Send,
  Shield,
  Sliders,
  Trash2,
  Users,
  Volume2,
  Workflow,
} from 'lucide-react';
import type {
  ArmorAlloyId,
  CoreColorId,
  EcosystemSnapshot,
  HelmStyleId,
  JarvisDispatchConfig,
  KnightVoiceProfile,
  OmniVoiceBudgetPolicy,
  PipecatPipelineConfig,
  RiskTier,
  SovereignClientSession,
  VoiceCitadelState,
  VoiceMoodId,
  VoicePersonaId,
  VoiceRouterLlmTarget,
  VoiceRouterReceipt,
  VoiceSynthEngineId,
} from '../shared/types.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';
import { LiveCommsAudioPanel, type LiveCommsMode } from './LiveCommsAudioPanel.tsx';
import {
  VoiceCitadelStudioPanel,
  type LocalVoiceClip,
} from './VoiceCitadelStudioPanel.tsx';

interface MultivoiceMerlinViewProps {
  snapshot: EcosystemSnapshot;
  sovereignSession?: SovereignClientSession | null;
  onRefresh: () => void;
  onNavigateToExcalibur: () => void;
  onNavigateToForge?: () => void;
}

type CitadelTab = 'citadel' | 'router_council' | 'pipeline' | 'cloning_jarvis' | 'live_comms';

const VOICE_PRESETS: Array<KnightVoiceProfile['voiceName']> = [
  'Charon',
  'Fenrir',
  'Zephyr',
  'Kore',
  'Puck',
];

const ZONOS_LANGUAGES = [
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'es-ES', label: 'Spanish (Español)' },
  { code: 'fr-FR', label: 'French (Français)' },
  { code: 'de-DE', label: 'German (Deutsch)' },
  { code: 'ja-JP', label: 'Japanese (日本語)' },
  { code: 'ko-KR', label: 'Korean (한국어)' },
  { code: 'zh-CN', label: 'Mandarin (中文)' },
  { code: 'hi-IN', label: 'Hindi (हिन्दी)' },
  { code: 'pt-BR', label: 'Portuguese (BR)' },
  { code: 'ar-SA', label: 'Arabic (العربية)' },
  { code: 'it-IT', label: 'Italian (Italiano)' },
];

const ALLOY_OPTIONS: Array<{ id: ArmorAlloyId; label: string; swatch: string }> = [
  { id: 'obsidian-steel', label: 'Obsidian Steel', swatch: '#1e2531' },
  { id: 'burnished-gold', label: 'Burnished Gold', swatch: '#c29b38' },
  { id: 'titanium-slate', label: 'Titanium Slate', swatch: '#627084' },
  { id: 'emerald-plate', label: 'Emerald Plate', swatch: '#143d34' },
];

const HELM_OPTIONS: Array<{ id: HelmStyleId; label: string }> = [
  { id: 'sovereign', label: 'Sovereign Crown' },
  { id: 'sentinel', label: 'Sentinel Visor' },
  { id: 'archsage', label: 'Arch-Sage Cowl' },
  { id: 'valkyrie', label: 'Valkyrie Wing' },
];

const CORE_OPTIONS: Array<{ id: CoreColorId; label: string; swatch: string }> = [
  { id: 'luxora-gold', label: 'Luxora Gold', swatch: '#f0c954' },
  { id: 'emerald-pulse', label: 'Emerald Pulse', swatch: '#10b981' },
  { id: 'crimson-guard', label: 'Crimson Guard', swatch: '#ef4444' },
  { id: 'frost-silver', label: 'Frost Silver', swatch: '#93c5fd' },
];

const ROUTER_QUICK_PROMPTS = [
  'Summarize Round Table memory floor and World Tree sync readiness',
  'Verify Bifrost perimeter integrity and tenant boundary isolation',
  'Tune Pipecat VAD silence and Zonos 3-Mini 80ms local latency budget',
  'Prepare an executive release sign-off verdict under Excalibur governance',
];

export const MultivoiceMerlinView: React.FC<MultivoiceMerlinViewProps> = ({
  snapshot,
  sovereignSession,
  onRefresh,
  onNavigateToExcalibur,
  onNavigateToForge,
}) => {
  const [activeTab, setActiveTab] = useState<CitadelTab>('citadel');
  const [liveCommsMode, setLiveCommsMode] = useState<LiveCommsMode>('live_voice');
  const [citadel, setCitadel] = useState<VoiceCitadelState | null>(null);
  const [loadingState, setLoadingState] = useState(true);

  // Active Knight + editable draft
  const [selectedKnightId, setSelectedKnightId] = useState<string>('merlin-omega');
  const [draftKnight, setDraftKnight] = useState<KnightVoiceProfile | null>(null);
  const [savingKnight, setSavingKnight] = useState(false);
  const [syncing3D, setSyncing3D] = useState(false);

  // Create Custom Knight inline drawer
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [newKnightName, setNewKnightName] = useState('');
  const [newKnightCallsign, setNewKnightCallsign] = useState('');
  const [newKnightRole, setNewKnightRole] = useState('');
  const [newKnightVoice, setNewKnightVoice] = useState<KnightVoiceProfile['voiceName']>('Zephyr');
  const [creatingKnight, setCreatingKnight] = useState(false);

  // Knowledge Source inline add
  const [newSourceName, setNewSourceName] = useState('');
  const [newSourceSummary, setNewSourceSummary] = useState('');

  // Autonomous Voice & Intent Router Bar
  const [routerPrompt, setRouterPrompt] = useState('');
  const [routingBusy, setRoutingBusy] = useState(false);
  const [latestDecision, setLatestDecision] = useState<VoiceRouterReceipt | null>(null);
  const [routerAudioUrl, setRouterAudioUrl] = useState<string | null>(null);
  const [speakingReply, setSpeakingReply] = useState(false);

  // Knight Audition Synthesizer
  const [auditionText, setAuditionText] = useState('');
  const [synthesizing, setSynthesizing] = useState(false);
  const [auditionAudioUrl, setAuditionAudioUrl] = useState<string | null>(null);
  const [auditionReceipt, setAuditionReceipt] = useState<string | null>(null);

  // OmniVoice Budget Policy draft
  const [draftPolicy, setDraftPolicy] = useState<OmniVoiceBudgetPolicy | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Dual-speaker Round Table Council Debate
  const personas = snapshot.voicePersonas || [];
  const [speakerAId, setSpeakerAId] = useState<VoicePersonaId>('merlin');
  const [speakerBId, setSpeakerBId] = useState<VoicePersonaId>('heimdall');
  const [councilTopic, setCouncilTopic] = useState(
    'Coordinating local Zonos 3-Mini 80ms voice cloning with Excalibur Bio-Auth governance',
  );
  const [generatingDialogue, setGeneratingDialogue] = useState(false);
  const [dialogueAudioUrl, setDialogueAudioUrl] = useState<string | null>(null);
  const [dialogueResult, setDialogueResult] = useState<{
    lines: Array<{ speaker: string; text: string }>;
    model: string;
    scriptModel: string;
    receiptHash: string;
  } | null>(null);

  // Local browser voice cloning clips
  const [localClips, setLocalClips] = useState<LocalVoiceClip[]>([]);

  // Feedback banners
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sovereignSession?.leaseId) {
      headers['x-camelot-lease-id'] = sovereignSession.leaseId;
    }
    return headers;
  }, [sovereignSession]);

  const loadCitadelState = useCallback(async () => {
    try {
      const res = await fetch('/api/voice-citadel/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as VoiceCitadelState;
      setCitadel(data);
      setDraftPolicy(data.omniPolicy);
      setSelectedKnightId((prev) =>
        data.knights.some((k) => k.id === prev) ? prev : data.knights[0]?.id || 'merlin-omega',
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load Voice Citadel runtime state.',
      );
    } finally {
      setLoadingState(false);
    }
  }, []);

  useEffect(() => {
    void loadCitadelState();
  }, [loadCitadelState]);

  const activeKnight = useMemo(() => {
    if (!citadel) return null;
    return citadel.knights.find((k) => k.id === selectedKnightId) ?? citadel.knights[0] ?? null;
  }, [citadel, selectedKnightId]);

  const activeMood = useMemo(() => {
    if (!citadel || !draftKnight) return null;
    return citadel.moods.find((m) => m.id === draftKnight.moodId) ?? citadel.moods[0] ?? null;
  }, [citadel, draftKnight]);

  useEffect(() => {
    if (activeKnight) {
      setDraftKnight({
        ...activeKnight,
        traits: [...activeKnight.traits],
        sources: activeKnight.sources.map((s) => ({ ...s })),
        zonos: { ...activeKnight.zonos, emotionVector: { ...activeKnight.zonos.emotionVector } },
        armor: { ...activeKnight.armor },
      });
      setAuditionText(activeKnight.signatureQuote);
    }
  }, [activeKnight]);

  const handleSaveKnight = async (syncTo3DForge: boolean) => {
    if (!draftKnight) return;
    setErrorMessage(null);
    setStatusMessage(null);
    if (syncTo3DForge) setSyncing3D(true);
    else setSavingKnight(true);

    try {
      const res = await fetch(`/api/voice-citadel/knights/${encodeURIComponent(draftKnight.id)}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ ...draftKnight, syncTo3DForge }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Unable to save Knight voice profile.');
        return;
      }
      setCitadel(data.state);
      setStatusMessage(
        syncTo3DForge
          ? `Saved ${draftKnight.name} and synced 3D armor (${draftKnight.armor.armorAlloy}, ${draftKnight.armor.helmStyle}) to 3D Knight Forge.`
          : `Saved ${draftKnight.name} (${draftKnight.voiceName} · ${activeMood?.label || draftKnight.moodId}).`,
      );
      onRefresh();
      if (syncTo3DForge && onNavigateToForge) {
        onNavigateToForge();
      }
    } catch {
      setErrorMessage('Network error while saving Knight voice profile.');
    } finally {
      setSavingKnight(false);
      setSyncing3D(false);
    }
  };

  const handleCreateCustomKnight = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setCreatingKnight(true);
    try {
      const res = await fetch('/api/voice-citadel/knights', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          name: newKnightName,
          callsign: newKnightCallsign,
          role: newKnightRole || 'Sovereign Voice Knight',
          voiceName: newKnightVoice,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Could not forge custom Knight.');
        return;
      }
      setCitadel(data.state);
      setSelectedKnightId(data.knight.id);
      setNewKnightName('');
      setNewKnightCallsign('');
      setNewKnightRole('');
      setCreatingOpen(false);
      setStatusMessage(`Forged custom Knight ${data.knight.name} (${data.knight.callsign}).`);
      onRefresh();
    } catch {
      setErrorMessage('Network error while forging custom Knight.');
    } finally {
      setCreatingKnight(false);
    }
  };

  const handleDeleteCustomKnight = async (id: string, name: string) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/voice-citadel/knights/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Could not remove Knight.');
        return;
      }
      setCitadel(data.state);
      setSelectedKnightId(data.state.knights[0]?.id || 'merlin-omega');
      setStatusMessage(`Removed custom Knight ${name}.`);
      onRefresh();
    } catch {
      setErrorMessage('Network error while removing Knight.');
    }
  };

  const handleRouteIntent = async (
    overridePrompt?: string,
    source: 'router_bar' | 'jarvis_wake' = 'router_bar',
    preferredKnightId?: string,
  ) => {
    const promptToRun = (overridePrompt ?? routerPrompt).trim();
    if (promptToRun.length < 2) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setRouterAudioUrl(null);
    setRoutingBusy(true);

    try {
      const res = await fetch('/api/voice-citadel/route', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          prompt: promptToRun,
          source,
          preferredKnightId: preferredKnightId || selectedKnightId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Voice Router LLM request failed.');
        return;
      }
      setCitadel(data.state);
      setLatestDecision(data.decision);
      if (data.knight?.id) {
        setSelectedKnightId(data.knight.id);
      }
      setStatusMessage(
        `Routed to ${data.decision.selectedKnightName} (${Math.round(data.decision.confidence * 100)}% confidence · ${data.decision.selectedTier}).`,
      );
      onRefresh();
    } catch {
      setErrorMessage('Network error contacting /api/voice-citadel/route.');
    } finally {
      setRoutingBusy(false);
    }
  };

  const handleSpeakSynthesized = async (
    knightId: string,
    text: string,
    target: 'router' | 'audition',
    moodId?: VoiceMoodId,
    voiceName?: KnightVoiceProfile['voiceName'],
  ) => {
    setErrorMessage(null);
    if (target === 'router') setSpeakingReply(true);
    else setSynthesizing(true);

    try {
      const res = await fetch('/api/voice-citadel/synthesize', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ knightId, text, moodId, voiceName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Voice Citadel synthesis failed.');
        return;
      }
      const mime = data.mimeType || 'audio/wav';
      const dataUrl = `data:${mime};base64,${data.audioBase64}`;
      if (target === 'router') {
        setRouterAudioUrl(dataUrl);
      } else {
        setAuditionAudioUrl(dataUrl);
        setAuditionReceipt(data.receipt?.receiptHash || '');
      }
      setStatusMessage(
        `Synthesized ${data.knight?.name || knightId} (${data.voiceName} · ${data.mood?.label || 'Active Mood'}) WAV briefing.`,
      );
      void loadCitadelState();
      onRefresh();
    } catch {
      setErrorMessage('Network error contacting /api/voice-citadel/synthesize.');
    } finally {
      if (target === 'router') setSpeakingReply(false);
      else setSynthesizing(false);
    }
  };

  const handleSavePolicy = async () => {
    if (!draftPolicy) return;
    setSavingPolicy(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/voice-citadel/policy', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(draftPolicy),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || 'Unable to update OmniVoice policy.');
        return;
      }
      setCitadel(data.state);
      setStatusMessage('Updated OmniVoice Cost & HITL Governance Policy.');
      onRefresh();
    } catch {
      setErrorMessage('Network error updating OmniVoice policy.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleSavePipeline = async (nextPipeline: PipecatPipelineConfig) => {
    setErrorMessage(null);
    const res = await fetch('/api/voice-citadel/pipeline', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(nextPipeline),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMessage(data.error || 'Unable to save Pipecat pipeline.');
      return;
    }
    setCitadel(data.state);
    setStatusMessage(
      `Saved Pipecat frame pipeline (${nextPipeline.transportProfile} · VAD ${nextPipeline.vadSilenceMs}ms).`,
    );
    onRefresh();
  };

  const handleSaveJarvis = async (nextJarvis: JarvisDispatchConfig) => {
    setErrorMessage(null);
    const res = await fetch('/api/voice-citadel/jarvis', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(nextJarvis),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMessage(data.error || 'Unable to save Jarvis configuration.');
      return;
    }
    setCitadel(data.state);
    setStatusMessage(`Saved Jarvis wake dispatch ("${nextJarvis.wakePhrase}").`);
    onRefresh();
  };

  const handlePinClipToKnight = async (clipName: string) => {
    if (!draftKnight) return;
    const next: KnightVoiceProfile = {
      ...draftKnight,
      zonos: { ...draftKnight.zonos, pinnedClipName: clipName },
    };
    setDraftKnight(next);
    const res = await fetch(`/api/voice-citadel/knights/${encodeURIComponent(next.id)}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(next),
    });
    const data = await res.json();
    if (res.ok) {
      setCitadel(data.state);
      setStatusMessage(`Pinned "${clipName}" as ${next.name}'s Zonos 3-Mini zero-shot base reference.`);
    }
  };

  const handleDownloadWorkerBundle = (knightId: string) => {
    const a = document.createElement('a');
    a.href = `/api/voice-citadel/knights/${encodeURIComponent(knightId)}/worker-bundle`;
    a.download = `camelot-voice-worker-${knightId}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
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
        kicker="SLOT-07 · Knight Armor Voice Citadel & Multivoice Router"
        title="Voice Citadel, Knight Customization & LLM Voice Router"
        description="Customize each Round Table Knight's voice preset, 8-mood prosody, Zonos 3-Mini emotion vector, LLM route, and 3D armor silhouette—paired with OmniVoice cost routing, Pipecat/Outspeed pipelines, Jarvis wake dispatch, and Gemini Live audio."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {onNavigateToForge && (
              <button
                type="button"
                onClick={onNavigateToForge}
                className="flex items-center gap-1.5 border border-white/15 bg-[#0d1219] px-3.5 py-2 text-xs font-medium text-neutral-200 transition-colors hover:border-[#d4af37] hover:text-white cursor-pointer whitespace-nowrap"
              >
                <Box className="h-3.5 w-3.5 text-[#dfc486]" />
                Open 3D Knight Forge
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateToExcalibur}
              className="flex items-center gap-1.5 border border-[#d4af37]/60 bg-[#d4af37]/10 px-3.5 py-2 text-xs font-medium text-[#dfc486] transition-colors hover:bg-[#d4af37] hover:text-[#080b10] cursor-pointer whitespace-nowrap"
            >
              <Flame className="h-3.5 w-3.5" />
              Excalibur Command
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      />

      {/* Autonomous Voice & Intent Router Bar (Multivoice-router / Anya_Ω) */}
      <section className="border border-white/10 bg-[#0d1219] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-2 text-neutral-300">
            <span className="font-display font-semibold text-white">
              Autonomous Voice &amp; Intent Router
            </span>
            <span className="text-neutral-600">·</span>
            <span className="font-mono text-[11px] text-neutral-400">
              Anya_Ω · gemini-4-hydrogen · OmniVoice Policy
            </span>
          </div>
          <span className="font-mono text-[11px] text-neutral-400">
            Excalibur Lease:{' '}
            <strong className={sovereignSession ? 'text-emerald-400' : 'text-amber-400'}>
              {sovereignSession ? 'Active' : 'Step-Up Required for L4'}
            </strong>
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleRouteIntent();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={routerPrompt}
            onChange={(e) => setRouterPrompt(e.target.value)}
            placeholder="Type an operator command or spoken intent to route to the optimal Knight…"
            className="flex-1 bg-[#080b10] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:border-[#d4af37] focus:outline-none"
          />
          <button
            type="submit"
            disabled={routingBusy || routerPrompt.trim().length < 2}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {routingBusy ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Routing…
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                Route Intent
              </>
            )}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {ROUTER_QUICK_PROMPTS.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setRouterPrompt(sample);
                void handleRouteIntent(sample);
              }}
              className="px-2.5 py-1 text-[11px] border border-white/10 bg-[#080b10] text-neutral-400 hover:border-[#d4af37]/50 hover:text-neutral-200 transition-colors cursor-pointer text-left truncate max-w-xs"
            >
              {sample}
            </button>
          ))}
        </div>

        {/* Live Routing Decision Output */}
        {latestDecision && (
          <div className="border-t border-white/10 pt-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-2 font-mono text-[11px]">
                <span className="text-[#dfc486] font-semibold">
                  Selected: {latestDecision.selectedKnightName}
                </span>
                <span className="text-neutral-600">·</span>
                <span className="text-neutral-300 tabular-nums">
                  {Math.round(latestDecision.confidence * 100)}% match
                </span>
                <span className="text-neutral-600">·</span>
                <span className="text-neutral-400">
                  Tier: {latestDecision.selectedTier} (${latestDecision.estimatedCostUsd.toFixed(4)})
                </span>
                <span className="text-neutral-600">·</span>
                <span
                  className={
                    latestDecision.approvalStatus === 'AWAITING_EXCALIBUR'
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }
                >
                  {latestDecision.approvalStatus === 'AWAITING_EXCALIBUR'
                    ? 'Awaiting Excalibur Bio-Auth'
                    : 'Policy Cleared'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {latestDecision.approvalStatus === 'AWAITING_EXCALIBUR' && (
                  <button
                    type="button"
                    onClick={onNavigateToExcalibur}
                    className="px-2.5 py-1 text-[11px] font-medium border border-amber-500/50 text-amber-300 hover:bg-amber-500/15 cursor-pointer whitespace-nowrap"
                  >
                    Unlock Excalibur
                  </button>
                )}
                <button
                  type="button"
                  disabled={speakingReply}
                  onClick={() =>
                    void handleSpeakSynthesized(
                      latestDecision.selectedKnightId,
                      latestDecision.replyText,
                      'router',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-semibold border border-[#d4af37]/60 bg-[#d4af37]/10 text-[#dfc486] hover:bg-[#d4af37] hover:text-[#080b10] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {speakingReply ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Volume2 className="w-3 h-3" />
                  )}
                  Speak Response
                </button>
              </div>
            </div>
            <p className="text-sm text-neutral-100 leading-relaxed">{latestDecision.replyText}</p>
            <p className="text-[11px] font-mono text-neutral-500">
              {latestDecision.reason} · Receipt {latestDecision.receiptHash}
            </p>
            {routerAudioUrl && <audio controls autoPlay src={routerAudioUrl} className="w-full h-9" />}
          </div>
        )}
      </section>

      {/* Banners */}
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

      {/* Primary Workspace Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-3" role="tablist">
        {(
          [
            { id: 'citadel', label: 'Knight Citadel & Zonos', icon: Shield },
            { id: 'router_council', label: 'OmniVoice & Council', icon: Users },
            { id: 'pipeline', label: 'Pipecat & Outspeed', icon: Workflow },
            { id: 'cloning_jarvis', label: 'Cloning Vault & Jarvis', icon: Mic },
            { id: 'live_comms', label: 'Live Comms (Gemini Live)', icon: PhoneCall },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#121924] text-white border-[#d4af37]/60'
                  : 'bg-[#080b10] text-neutral-400 border-white/10 hover:text-white hover:border-white/25'
              }`}
            >
              <Icon className="w-3.5 h-3.5" style={{ color: active ? '#dfc486' : '#737b8a' }} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loadingState || !citadel || !draftKnight ? (
        <div className="border border-white/10 bg-[#0d1219] p-8 flex items-center justify-center gap-3 text-xs font-mono text-neutral-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#dfc486]" />
          Loading Voice Citadel Knight profiles and Zonos acoustic matrices…
        </div>
      ) : (
        <>
          {/* TAB 1: KNIGHT CITADEL & ZONOS 3-MINI CUSTOMIZATION */}
          {activeTab === 'citadel' && (
            <div className="space-y-6">
              {/* Knight Armor Selector Strip */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-white">
                      Knight Armor Voice Roster
                    </h2>
                    <p className="text-xs text-neutral-400">
                      Select a Knight to configure voice preset, mood prosody, Zonos 3-Mini emotion weights, LLM route, and 3D armor.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreatingOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#d4af37]/50 bg-[#121924] text-[#dfc486] hover:bg-[#d4af37] hover:text-[#080b10] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {creatingOpen ? 'Close Forge Form' : 'Forge Custom Knight'}
                  </button>
                </div>

                {creatingOpen && (
                  <form
                    onSubmit={handleCreateCustomKnight}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-3 border border-[#d4af37]/40 bg-[#0d1219] p-4 items-end"
                  >
                    <label className="sm:col-span-3 space-y-1 text-xs text-neutral-400">
                      <span>Knight Name</span>
                      <input
                        type="text"
                        required
                        value={newKnightName}
                        onChange={(e) => setNewKnightName(e.target.value)}
                        placeholder="Sir Valerius"
                        className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      />
                    </label>
                    <label className="sm:col-span-2 space-y-1 text-xs text-neutral-400">
                      <span>Callsign</span>
                      <input
                        type="text"
                        value={newKnightCallsign}
                        onChange={(e) => setNewKnightCallsign(e.target.value.toUpperCase())}
                        placeholder="VALR-08"
                        className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs font-mono text-white focus:border-[#d4af37] focus:outline-none"
                      />
                    </label>
                    <label className="sm:col-span-3 space-y-1 text-xs text-neutral-400">
                      <span>Role / Domain</span>
                      <input
                        type="text"
                        value={newKnightRole}
                        onChange={(e) => setNewKnightRole(e.target.value)}
                        placeholder="Acoustic Mastering Specialist"
                        className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      />
                    </label>
                    <label className="sm:col-span-2 space-y-1 text-xs text-neutral-400">
                      <span>Voice Preset</span>
                      <select
                        value={newKnightVoice}
                        onChange={(e) =>
                          setNewKnightVoice(e.target.value as KnightVoiceProfile['voiceName'])
                        }
                        className="w-full bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      >
                        {VOICE_PRESETS.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="submit"
                      disabled={creatingKnight || newKnightName.trim().length < 2}
                      className="sm:col-span-2 px-3 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {creatingKnight ? 'Forging…' : 'Create Knight'}
                    </button>
                  </form>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
                  {citadel.knights.map((knight) => {
                    const selected = knight.id === selectedKnightId;
                    const mood = citadel.moods.find((m) => m.id === knight.moodId);
                    return (
                      <button
                        key={knight.id}
                        type="button"
                        onClick={() => setSelectedKnightId(knight.id)}
                        className={`p-3 text-left border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#121924] border-[#d4af37] text-white'
                            : 'bg-[#0d1219] border-white/10 text-neutral-400 hover:border-white/25 hover:text-neutral-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[10px] text-[#dfc486]">
                            {knight.callsign}
                          </span>
                          <span className="font-mono text-[10px] text-neutral-500">
                            {knight.riskTier}
                          </span>
                        </div>
                        <div className="mt-1 font-display text-sm font-semibold text-white truncate">
                          {knight.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-neutral-400 truncate">
                          {knight.voiceName} · {mood?.label || knight.moodId}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Two-Column Knight Customization Workbench */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Left Column: Identity, Mood Prosody, LLM Route, Knowledge Sources & 3D Armor Sync */}
                <section className="xl:col-span-7 border border-white/10 bg-[#0d1219] p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <div>
                      <h3 className="font-display text-lg font-semibold text-white">
                        {draftKnight.name} · Voice &amp; Armor Specification
                      </h3>
                      <p className="text-xs text-neutral-400">
                        {draftKnight.division} · {draftKnight.callsign} · {draftKnight.riskTier}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {draftKnight.isCustom && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteCustomKnight(draftKnight.id, draftKnight.name)}
                          className="p-2 border border-rose-500/40 text-rose-300 hover:bg-rose-950/40 cursor-pointer"
                          title="Delete custom Knight"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={savingKnight}
                        onClick={() => void handleSaveKnight(false)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-white/15 bg-[#121924] hover:border-[#d4af37] text-white cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Save className="w-3.5 h-3.5 text-[#dfc486]" />
                        {savingKnight ? 'Saving…' : 'Save Knight'}
                      </button>
                      <button
                        type="button"
                        disabled={syncing3D}
                        onClick={() => void handleSaveKnight(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Box className="w-3.5 h-3.5" />
                        {syncing3D ? 'Syncing…' : 'Sync to 3D Forge'}
                      </button>
                    </div>
                  </div>

                  {/* Identity & Routing Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="space-y-1 text-xs text-neutral-400">
                      <span>Knight Name</span>
                      <input
                        type="text"
                        value={draftKnight.name}
                        onChange={(e) =>
                          setDraftKnight((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                        }
                        className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1 text-xs text-neutral-400">
                      <span>Role</span>
                      <input
                        type="text"
                        value={draftKnight.role}
                        onChange={(e) =>
                          setDraftKnight((prev) => (prev ? { ...prev, role: e.target.value } : prev))
                        }
                        className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1 text-xs text-neutral-400">
                      <span>Gemini Voice Preset</span>
                      <select
                        value={draftKnight.voiceName}
                        onChange={(e) =>
                          setDraftKnight((prev) =>
                            prev
                              ? { ...prev, voiceName: e.target.value as KnightVoiceProfile['voiceName'] }
                              : prev,
                          )
                        }
                        className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      >
                        {VOICE_PRESETS.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-xs text-neutral-400">
                      <span>Voice Router LLM Target</span>
                      <select
                        value={draftKnight.llmTarget}
                        onChange={(e) =>
                          setDraftKnight((prev) =>
                            prev ? { ...prev, llmTarget: e.target.value as VoiceRouterLlmTarget } : prev,
                          )
                        }
                        className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      >
                        <option value="gemini-4-hydrogen">gemini-4-hydrogen (Cloud Router)</option>
                        <option value="zonos-hybrid-router">Hybrid Gemini + Local Zonos</option>
                        <option value="local-edge-router">Local Edge LLM Worker</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-xs text-neutral-400">
                      <span>Preferred Synthesis Engine</span>
                      <select
                        value={draftKnight.preferredEngine}
                        onChange={(e) =>
                          setDraftKnight((prev) =>
                            prev
                              ? { ...prev, preferredEngine: e.target.value as VoiceSynthEngineId }
                              : prev,
                          )
                        }
                        className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      >
                        <option value="zonos_3_mini">Zonos 3-Mini (100M MoE · 80ms)</option>
                        <option value="gemini_live">Gemini Live / Flash TTS</option>
                        <option value="kokoro_onnx">Kokoro ONNX (Local Free)</option>
                        <option value="mistral_voxtral">Mistral Voxtral (Paid HITL)</option>
                        <option value="browser_speech">Browser Speech Fallback</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-xs text-neutral-400">
                      <span>Governance Risk Tier</span>
                      <select
                        value={draftKnight.riskTier}
                        onChange={(e) =>
                          setDraftKnight((prev) =>
                            prev ? { ...prev, riskTier: e.target.value as RiskTier } : prev,
                          )
                        }
                        className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs font-mono text-white focus:border-[#d4af37] focus:outline-none"
                      >
                        <option value="L1">L1 · Read-Only Voice</option>
                        <option value="L2">L2 · Standard Operator</option>
                        <option value="L3">L3 · Scoped Dispatch</option>
                        <option value="L4">L4 · Excalibur Bio-Auth Gate</option>
                      </select>
                    </label>
                  </div>

                  {/* 8 Structured Mood & Prosody Directives (Multivoice-router) */}
                  <div className="space-y-2 border-t border-white/10 pt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-white">
                        Vocal Mood &amp; Prosody Directive
                      </span>
                      {activeMood && (
                        <span className="font-mono text-[11px] text-neutral-400">
                          {activeMood.prosody.pitch} pitch · {activeMood.prosody.tempo} tempo ·{' '}
                          {activeMood.prosody.cadence}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {citadel.moods.map((m) => {
                        const selected = draftKnight.moodId === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              setDraftKnight((prev) => (prev ? { ...prev, moodId: m.id } : prev))
                            }
                            className={`px-3 py-2 text-left border transition-colors cursor-pointer ${
                              selected
                                ? 'bg-[#121924] border-[#d4af37] text-white'
                                : 'bg-[#080b10] border-white/10 text-neutral-400 hover:text-white'
                            }`}
                          >
                            <div className="text-xs font-medium truncate">{m.label}</div>
                            <div className="text-[10px] font-mono text-neutral-500 truncate">
                              {m.prosody.tempo} · {m.prosody.cadence}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {activeMood && (
                      <p className="text-xs text-neutral-400">{activeMood.prosodyDirective}</p>
                    )}
                  </div>

                  {/* System Instruction & Signature Quote */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-white/10 pt-4">
                    <label className="space-y-1 text-xs text-neutral-400">
                      <span>LLM System Instruction</span>
                      <textarea
                        rows={3}
                        value={draftKnight.systemInstruction}
                        onChange={(e) =>
                          setDraftKnight((prev) =>
                            prev ? { ...prev, systemInstruction: e.target.value } : prev,
                          )
                        }
                        className="w-full bg-[#080b10] border border-white/15 p-2.5 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      />
                    </label>
                    <label className="space-y-1 text-xs text-neutral-400">
                      <span>Signature Briefing Quote</span>
                      <textarea
                        rows={3}
                        value={draftKnight.signatureQuote}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftKnight((prev) => (prev ? { ...prev, signatureQuote: val } : prev));
                          setAuditionText(val);
                        }}
                        className="w-full bg-[#080b10] border border-white/15 p-2.5 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      />
                    </label>
                  </div>

                  {/* 3D Knight Forge Armor Sync Binding */}
                  <div className="space-y-3 border-t border-white/10 pt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-white">
                        3D Knight Forge Armor Binding
                      </span>
                      <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
                        Aura Luminance: {Math.round(draftKnight.armor.auraIntensity * 100)}%
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <span className="text-[11px] text-neutral-400">Armor Alloy</span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {ALLOY_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setDraftKnight((prev) =>
                                  prev
                                    ? { ...prev, armor: { ...prev.armor, armorAlloy: opt.id } }
                                    : prev,
                                )
                              }
                              className={`flex items-center gap-1.5 px-2 py-1.5 text-[11px] border cursor-pointer ${
                                draftKnight.armor.armorAlloy === opt.id
                                  ? 'bg-[#121924] border-[#d4af37] text-white'
                                  : 'bg-[#080b10] border-white/10 text-neutral-400'
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 shrink-0 border border-white/25"
                                style={{ backgroundColor: opt.swatch }}
                              />
                              <span className="truncate">{opt.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] text-neutral-400">Helm Silhouette</span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {HELM_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setDraftKnight((prev) =>
                                  prev
                                    ? { ...prev, armor: { ...prev.armor, helmStyle: opt.id } }
                                    : prev,
                                )
                              }
                              className={`px-2 py-1.5 text-[11px] border text-left truncate cursor-pointer ${
                                draftKnight.armor.helmStyle === opt.id
                                  ? 'bg-[#121924] border-[#d4af37] text-white'
                                  : 'bg-[#080b10] border-white/10 text-neutral-400'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[11px] text-neutral-400">Core Conduit</span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {CORE_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setDraftKnight((prev) =>
                                  prev
                                    ? { ...prev, armor: { ...prev.armor, coreColor: opt.id } }
                                    : prev,
                                )
                              }
                              className={`flex items-center gap-1.5 px-2 py-1.5 text-[11px] border cursor-pointer ${
                                draftKnight.armor.coreColor === opt.id
                                  ? 'bg-[#121924] border-[#d4af37] text-white'
                                  : 'bg-[#080b10] border-white/10 text-neutral-400'
                              }`}
                            >
                              <span
                                className="w-2.5 h-2.5 shrink-0"
                                style={{ backgroundColor: opt.swatch }}
                              />
                              <span className="truncate">{opt.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <input
                      type="range"
                      min={0.2}
                      max={1}
                      step={0.05}
                      value={draftKnight.armor.auraIntensity}
                      onChange={(e) =>
                        setDraftKnight((prev) =>
                          prev
                            ? {
                                ...prev,
                                armor: { ...prev.armor, auraIntensity: Number(e.target.value) },
                              }
                            : prev,
                        )
                      }
                      className="w-full accent-[#d4af37] cursor-pointer"
                    />
                  </div>

                  {/* Knight Knowledge Sources */}
                  <div className="space-y-2 border-t border-white/10 pt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-white">
                        Attached Knowledge Sources ({draftKnight.sources.length})
                      </span>
                      <span className="text-[11px] text-neutral-500">
                        Injected into voice routing &amp; worker bundles
                      </span>
                    </div>
                    {draftKnight.sources.length > 0 && (
                      <div className="divide-y divide-white/10 border border-white/10 bg-[#080b10]">
                        {draftKnight.sources.map((src) => (
                          <div
                            key={src.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-neutral-200">{src.name}</span>
                              <span className="mx-1.5 text-neutral-600">·</span>
                              <span className="text-neutral-400">{src.summary}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftKnight((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        sources: prev.sources.filter((s) => s.id !== src.id),
                                      }
                                    : prev,
                                )
                              }
                              className="p-1 text-neutral-500 hover:text-rose-400 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={newSourceName}
                        onChange={(e) => setNewSourceName(e.target.value)}
                        placeholder="Source title…"
                        className="sm:col-span-4 bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={newSourceSummary}
                        onChange={(e) => setNewSourceSummary(e.target.value)}
                        placeholder="Key rules or context snippet…"
                        className="sm:col-span-6 bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!newSourceName.trim() || !newSourceSummary.trim()}
                        onClick={() => {
                          setDraftKnight((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  sources: [
                                    ...prev.sources,
                                    {
                                      id: `src-${Date.now()}`,
                                      name: newSourceName.trim(),
                                      kind: 'spec',
                                      summary: newSourceSummary.trim(),
                                    },
                                  ],
                                }
                              : prev,
                          );
                          setNewSourceName('');
                          setNewSourceSummary('');
                        }}
                        className="sm:col-span-2 px-2.5 py-1.5 text-xs font-medium border border-white/15 bg-[#121924] hover:border-[#d4af37] text-neutral-200 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        Add Source
                      </button>
                    </div>
                  </div>
                </section>

                {/* Right Column: Zonos 3-Mini Acoustic Matrix + Live Mood-Conditioned Audition */}
                <div className="xl:col-span-5 space-y-6">
                  {/* Zonos 3-Mini 100M Active MoE Acoustic & Emotion Conditioning */}
                  <section className="border border-white/10 bg-[#0d1219] p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
                      <div>
                        <h3 className="font-display text-base font-semibold text-white flex items-center gap-2">
                          <Sliders className="w-4 h-4 text-[#dfc486]" />
                          Zonos 3-Mini Acoustic Matrix
                        </h3>
                        <p className="text-xs text-neutral-400">
                          800M / 100M active MoE · 80ms TTFA target · 43 languages
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadWorkerBundle(draftKnight.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border border-white/15 bg-[#080b10] hover:border-[#d4af37] text-neutral-200 cursor-pointer whitespace-nowrap"
                      >
                        <Download className="w-3 h-3 text-[#dfc486]" />
                        Worker JSON
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1 text-xs text-neutral-400">
                        <span>Local Engine Variant</span>
                        <select
                          value={draftKnight.zonos.modelVariant}
                          onChange={(e) =>
                            setDraftKnight((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    zonos: {
                                      ...prev.zonos,
                                      modelVariant: e.target.value as KnightVoiceProfile['zonos']['modelVariant'],
                                    },
                                  }
                                : prev,
                            )
                          }
                          className="w-full bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                        >
                          <option value="zonos3-mini-100m-moe">Zonos 3-Mini 100M MoE</option>
                          <option value="zonos3-mini-webgpu">Zonos 3-Mini WebGPU</option>
                          <option value="kokoro-onnx-local">Kokoro ONNX Local</option>
                        </select>
                      </label>

                      <label className="space-y-1 text-xs text-neutral-400">
                        <span>Language (43 Supported)</span>
                        <select
                          value={draftKnight.zonos.language}
                          onChange={(e) =>
                            setDraftKnight((prev) =>
                              prev
                                ? { ...prev, zonos: { ...prev.zonos, language: e.target.value } }
                                : prev,
                            )
                          }
                          className="w-full bg-[#080b10] border border-white/15 px-2.5 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                        >
                          {ZONOS_LANGUAGES.map((l) => (
                            <option key={l.code} value={l.code}>
                              {l.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs text-neutral-400">
                          <span>Speaking Rate</span>
                          <span className="font-mono tabular-nums text-[#dfc486]">
                            {draftKnight.zonos.speakingRate.toFixed(2)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.7}
                          max={1.4}
                          step={0.02}
                          value={draftKnight.zonos.speakingRate}
                          onChange={(e) =>
                            setDraftKnight((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    zonos: { ...prev.zonos, speakingRate: Number(e.target.value) },
                                  }
                                : prev,
                            )
                          }
                          className="w-full accent-[#d4af37] cursor-pointer"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs text-neutral-400">
                          <span>Pitch Variance</span>
                          <span className="font-mono tabular-nums text-[#dfc486]">
                            {Math.round(draftKnight.zonos.pitchVariance * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.1}
                          max={0.95}
                          step={0.05}
                          value={draftKnight.zonos.pitchVariance}
                          onChange={(e) =>
                            setDraftKnight((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    zonos: { ...prev.zonos, pitchVariance: Number(e.target.value) },
                                  }
                                : prev,
                            )
                          }
                          className="w-full accent-[#d4af37] cursor-pointer"
                        />
                      </div>
                    </div>

                    {/* 6-Axis Emotion Conditioning Sliders */}
                    <div className="space-y-2 border-t border-white/10 pt-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-neutral-200">
                          Acoustic Emotion Vector
                        </span>
                        <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
                          {draftKnight.zonos.sampleRateHz} Hz · {draftKnight.zonos.targetTtfaMs} ms TTFA
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                        {(
                          [
                            ['calm', 'Calm'],
                            ['command', 'Command'],
                            ['urgency', 'Urgency'],
                            ['skepticism', 'Skepticism'],
                            ['empathy', 'Empathy'],
                            ['whisper', 'Whisper'],
                          ] as const
                        ).map(([key, label]) => (
                          <div key={key} className="space-y-0.5">
                            <div className="flex justify-between text-[11px] text-neutral-400">
                              <span>{label}</span>
                              <span className="font-mono tabular-nums text-neutral-200">
                                {draftKnight.zonos.emotionVector[key]}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={2}
                              value={draftKnight.zonos.emotionVector[key]}
                              onChange={(e) =>
                                setDraftKnight((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        zonos: {
                                          ...prev.zonos,
                                          emotionVector: {
                                            ...prev.zonos.emotionVector,
                                            [key]: Number(e.target.value),
                                          },
                                        },
                                      }
                                    : prev,
                                )
                              }
                              className="w-full accent-[#d4af37] cursor-pointer"
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-white/10 items-end">
                      <label className="sm:col-span-8 space-y-1 text-[11px] text-neutral-400">
                        <span>Local Zonos Worker Endpoint</span>
                        <input
                          type="text"
                          value={draftKnight.zonos.localWorkerUrl}
                          onChange={(e) =>
                            setDraftKnight((prev) =>
                              prev
                                ? { ...prev, zonos: { ...prev.zonos, localWorkerUrl: e.target.value } }
                                : prev,
                            )
                          }
                          className="w-full bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs font-mono text-neutral-200 focus:border-[#d4af37] focus:outline-none"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftKnight((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  zonos: {
                                    ...prev.zonos,
                                    sampleRateHz: prev.zonos.sampleRateHz === 44100 ? 24000 : 44100,
                                  },
                                }
                              : prev,
                          )
                        }
                        className="sm:col-span-4 px-2.5 py-1.5 text-xs font-mono border border-white/15 bg-[#080b10] hover:border-[#d4af37] text-[#dfc486] cursor-pointer whitespace-nowrap"
                      >
                        {draftKnight.zonos.sampleRateHz === 44100 ? '44.1 kHz Studio' : '24 kHz Fast'}
                      </button>
                    </div>
                  </section>

                  {/* Live Mood & Zonos Conditioned Voice Audition */}
                  <section className="border border-white/10 bg-[#0d1219] p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                      <div>
                        <h3 className="font-display text-base font-semibold text-white">
                          Live Voice Audition
                        </h3>
                        <p className="text-xs text-neutral-400">
                          {draftKnight.voiceName} · {activeMood?.label} · gemini-3.8-flash-lite-tts
                        </p>
                      </div>
                      <Volume2 className="w-4 h-4 text-[#dfc486]" />
                    </div>

                    <textarea
                      rows={3}
                      maxLength={1200}
                      value={auditionText}
                      onChange={(e) => setAuditionText(e.target.value)}
                      className="w-full bg-[#080b10] border border-white/15 p-3 text-sm text-white focus:border-[#d4af37] focus:outline-none"
                    />

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] tabular-nums text-neutral-500">
                        {auditionText.length} / 1200 chars
                      </span>
                      <button
                        type="button"
                        disabled={synthesizing || auditionText.trim().length < 2}
                        onClick={() =>
                          void handleSpeakSynthesized(
                            draftKnight.id,
                            auditionText,
                            'audition',
                            draftKnight.moodId,
                            draftKnight.voiceName,
                          )
                        }
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {synthesizing ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Synthesizing…
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            Synthesize Voice
                          </>
                        )}
                      </button>
                    </div>

                    {auditionAudioUrl && (
                      <div className="border border-[#d4af37]/30 bg-[#080b10] p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
                          <span className="text-[#dfc486]">
                            {draftKnight.name} ({draftKnight.voiceName})
                          </span>
                          {auditionReceipt && <span>Receipt {auditionReceipt}</span>}
                        </div>
                        <audio controls autoPlay src={auditionAudioUrl} className="w-full h-9" />
                      </div>
                    )}
                  </section>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: OMNIVOICE COST ROUTER, VOICE-001..005 CONTRACTS & ROUND TABLE COUNCIL */}
          {activeTab === 'router_council' && draftPolicy && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* OmniVoice Cost & Policy Switchboard */}
                <section className="xl:col-span-6 border border-white/10 bg-[#0d1219] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-white">
                        OmniVoice Cost &amp; Fallback Policy
                      </h3>
                      <p className="text-xs text-neutral-400">
                        Assimilated from Multivoice-router: Cache → Local Free → Remote Free → Paid HITL
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingPolicy}
                      onClick={() => void handleSavePolicy()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingPolicy ? 'Saving…' : 'Save Policy'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setDraftPolicy((p) => (p ? { ...p, preferLocal: !p.preferLocal } : p))
                      }
                      className={`p-3 border text-left cursor-pointer ${
                        draftPolicy.preferLocal
                          ? 'bg-[#121924] border-[#d4af37]/60 text-white'
                          : 'bg-[#080b10] border-white/10 text-neutral-400'
                      }`}
                    >
                      <div className="font-medium">Prefer Local-Free Engines</div>
                      <div className="mt-0.5 text-[11px] font-mono text-[#dfc486]">
                        {draftPolicy.preferLocal ? 'Active (Zonos 3-Mini / Kokoro first)' : 'Disabled'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setDraftPolicy((p) => (p ? { ...p, allowPaid: !p.allowPaid } : p))
                      }
                      className={`p-3 border text-left cursor-pointer ${
                        draftPolicy.allowPaid
                          ? 'bg-[#121924] border-[#d4af37]/60 text-white'
                          : 'bg-[#080b10] border-white/10 text-neutral-400'
                      }`}
                    >
                      <div className="font-medium">Allow Paid Engines (Voxtral)</div>
                      <div className="mt-0.5 text-[11px] font-mono text-neutral-400">
                        {draftPolicy.allowPaid ? 'Permitted within ceiling' : 'Blocked (Zero surprise billing)'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setDraftPolicy((p) =>
                          p ? { ...p, requireApprovalForPaid: !p.requireApprovalForPaid } : p,
                        )
                      }
                      className={`p-3 border text-left cursor-pointer ${
                        draftPolicy.requireApprovalForPaid
                          ? 'bg-[#121924] border-[#d4af37]/60 text-white'
                          : 'bg-[#080b10] border-white/10 text-neutral-400'
                      }`}
                    >
                      <div className="font-medium">Require Excalibur HITL Gate</div>
                      <div className="mt-0.5 text-[11px] font-mono text-emerald-400">
                        {draftPolicy.requireApprovalForPaid ? 'Enforced on paid & L4' : 'Advisory only'}
                      </div>
                    </button>

                    <label className="p-3 border border-white/10 bg-[#080b10] space-y-1 block">
                      <span className="text-neutral-300 font-medium">Max Cost Ceiling (USD)</span>
                      <input
                        type="number"
                        min={0}
                        max={25}
                        step={0.01}
                        value={draftPolicy.maxEstimatedCostUsd}
                        onChange={(e) =>
                          setDraftPolicy((p) =>
                            p ? { ...p, maxEstimatedCostUsd: Number(e.target.value) } : p,
                          )
                        }
                        className="w-full bg-[#0d1219] border border-white/15 px-2.5 py-1 text-xs font-mono tabular-nums text-white focus:border-[#d4af37] focus:outline-none"
                      />
                    </label>
                  </div>

                  {/* VOICE-001..005 Governance Contracts */}
                  <div className="space-y-2 border-t border-white/10 pt-4">
                    <h4 className="text-xs font-medium text-neutral-200">
                      VOICE-001 to VOICE-005 Governance Contracts
                    </h4>
                    <div className="divide-y divide-white/10 border border-white/10 bg-[#080b10]">
                      {citadel.contracts.map((c) => (
                        <div key={c.code} className="px-3 py-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-white">
                              <span className="font-mono text-[#dfc486] mr-2">{c.code}</span>
                              {c.title}
                            </span>
                            <span
                              className={`font-mono text-[10px] ${
                                c.status === 'VERIFIED'
                                  ? 'text-emerald-400'
                                  : c.status === 'ACTIVE'
                                    ? 'text-[#dfc486]'
                                    : 'text-amber-400'
                              }`}
                            >
                              {c.status}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-neutral-400">{c.summary}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Dual-Speaker Round Table Council Debate (gemini-3.8-flash-tts) */}
                <section className="xl:col-span-6 border border-white/10 bg-[#0d1219] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-white">
                        Round Table Dual-Speaker Voice Debate
                      </h3>
                      <p className="text-xs text-neutral-400">
                        gemini-4-hydrogen script synthesis + gemini-3.8-flash-tts dual-speaker WAV
                      </p>
                    </div>
                    <Users className="w-4 h-4 text-[#dfc486]" />
                  </div>

                  <form onSubmit={handleGenerateDialogue} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1 text-xs text-neutral-400">
                        <span>Speaker One</span>
                        <select
                          value={speakerAId}
                          onChange={(e) => setSpeakerAId(e.target.value as VoicePersonaId)}
                          className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                        >
                          {personas.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.voiceName})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1 text-xs text-neutral-400">
                        <span>Speaker Two</span>
                        <select
                          value={speakerBId}
                          onChange={(e) => setSpeakerBId(e.target.value as VoicePersonaId)}
                          className="w-full bg-[#080b10] border border-white/15 px-3 py-2 text-xs text-white focus:border-[#d4af37] focus:outline-none"
                        >
                          {personas.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.voiceName})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <label className="block space-y-1 text-xs text-neutral-400">
                      <span>Council Debate Topic</span>
                      <input
                        type="text"
                        maxLength={400}
                        value={councilTopic}
                        onChange={(e) => setCouncilTopic(e.target.value)}
                        className="w-full bg-[#080b10] border border-white/15 px-3 py-2.5 text-sm text-white focus:border-[#d4af37] focus:outline-none"
                      />
                    </label>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={generatingDialogue || councilTopic.trim().length < 4}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {generatingDialogue ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Synthesizing Council…
                          </>
                        ) : (
                          <>
                            <AudioLines className="w-3.5 h-3.5" />
                            Generate Council Dialogue
                          </>
                        )}
                      </button>
                    </div>
                  </form>

                  {dialogueAudioUrl && dialogueResult && (
                    <div className="border border-[#d4af37]/30 bg-[#080b10] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#dfc486]">
                          {dialogueResult.scriptModel} + {dialogueResult.model}
                        </span>
                        <span className="text-neutral-500">Receipt {dialogueResult.receiptHash}</span>
                      </div>
                      <audio controls src={dialogueAudioUrl} className="w-full h-9" />
                      <div className="space-y-1.5 border-t border-white/10 pt-2.5 text-xs">
                        {dialogueResult.lines.map((line, i) => (
                          <div key={i} className="leading-relaxed">
                            <span className="font-mono font-semibold text-[#dfc486]">
                              {line.speaker}:{' '}
                            </span>
                            <span className="text-neutral-300">{line.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* Unified SHA-256 Voice Router & Synthesis Receipt Ledger */}
              <section className="border border-white/10 bg-[#0d1219] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Voice Router &amp; Provenance Receipt Ledger
                  </h3>
                  <span className="font-mono text-xs tabular-nums text-neutral-500">
                    {citadel.receipts.length} citadel events · {snapshot.voiceLogs?.length || 0} studio logs
                  </span>
                </div>
                {citadel.receipts.length === 0 ? (
                  <p className="border border-white/10 bg-[#080b10] p-4 text-xs text-neutral-400">
                    No Voice Router decisions recorded yet. Enter an intent in the Autonomous Router Bar above or synthesize a Knight voice audition.
                  </p>
                ) : (
                  <div className="divide-y divide-white/10 border border-white/10 bg-[#080b10]">
                    {citadel.receipts.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 font-mono text-[11px]">
                            <span className="text-[#dfc486]">{rec.selectedKnightName}</span>
                            <span className="text-neutral-600">·</span>
                            <span className="text-neutral-400">{rec.selectedTier}</span>
                            <span className="text-neutral-600">·</span>
                            <span
                              className={
                                rec.approvalStatus === 'AWAITING_EXCALIBUR'
                                  ? 'text-amber-400'
                                  : 'text-emerald-400'
                              }
                            >
                              {rec.approvalStatus}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-neutral-300">{rec.prompt}</p>
                        </div>
                        <div className="shrink-0 font-mono text-[11px] text-neutral-500 tabular-nums">
                          {rec.llmModel} · {rec.receiptHash}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* TAB 3: PIPECAT & OUTSPEED PIPELINE */}
          {activeTab === 'pipeline' && (
            <VoiceCitadelStudioPanel
              section="pipeline"
              activeKnight={draftKnight}
              knights={citadel.knights}
              pipeline={citadel.pipeline}
              jarvis={citadel.jarvis}
              clips={localClips}
              onAddClip={(clip) => setLocalClips((prev) => [clip, ...prev])}
              onRemoveClip={(id) => setLocalClips((prev) => prev.filter((c) => c.id !== id))}
              onPinClipToKnight={handlePinClipToKnight}
              onSavePipeline={handleSavePipeline}
              onSaveJarvis={handleSaveJarvis}
              onTriggerJarvisRoute={(prompt, targetId) =>
                handleRouteIntent(prompt, 'jarvis_wake', targetId)
              }
              onDownloadWorkerBundle={handleDownloadWorkerBundle}
            />
          )}

          {/* TAB 4: VOICE CLONING VAULT & JARVIS DISPATCH */}
          {activeTab === 'cloning_jarvis' && (
            <VoiceCitadelStudioPanel
              section="studio_jarvis"
              activeKnight={draftKnight}
              knights={citadel.knights}
              pipeline={citadel.pipeline}
              jarvis={citadel.jarvis}
              clips={localClips}
              onAddClip={(clip) => setLocalClips((prev) => [clip, ...prev])}
              onRemoveClip={(id) => setLocalClips((prev) => prev.filter((c) => c.id !== id))}
              onPinClipToKnight={handlePinClipToKnight}
              onSavePipeline={handleSavePipeline}
              onSaveJarvis={handleSaveJarvis}
              onTriggerJarvisRoute={(prompt, targetId) =>
                handleRouteIntent(prompt, 'jarvis_wake', targetId)
              }
              onDownloadWorkerBundle={handleDownloadWorkerBundle}
            />
          )}

          {/* TAB 5: LIVE COMMS (GEMINI LIVE VOICE, TRANSLATION & TRANSCRIPTION) */}
          {activeTab === 'live_comms' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border border-white/10 bg-[#0d1219] px-4 py-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'live_voice', label: 'Live Voice (gemini-4-live)', icon: PhoneCall },
                      { id: 'live_translate', label: 'Live Translation', icon: Languages },
                      { id: 'transcribe', label: 'Transcribe (Live + File)', icon: FileAudio },
                    ] as const
                  ).map((sub) => {
                    const Icon = sub.icon;
                    const active = liveCommsMode === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setLiveCommsMode(sub.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#121924] text-white border-[#d4af37]/60'
                            : 'bg-[#080b10] text-neutral-400 border-white/10 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 text-[#dfc486]" />
                        {sub.label}
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs font-mono text-neutral-400">
                  Active Knight Binding:{' '}
                  <strong className="text-[#dfc486]">
                    {draftKnight.name} ({draftKnight.voiceName} · {activeMood?.label})
                  </strong>
                </span>
              </div>

              <LiveCommsAudioPanel
                mode={liveCommsMode}
                onRefresh={onRefresh}
                initialPersona={draftKnight.name}
                initialVoiceName={draftKnight.voiceName}
                moodLabel={activeMood?.label}
                prosodyDirective={
                  activeMood
                    ? `${activeMood.prosodyDirective} ${draftKnight.systemInstruction}`
                    : draftKnight.systemInstruction
                }
              />
            </div>
          )}
        </>
      )}
    </div>
  );
};
