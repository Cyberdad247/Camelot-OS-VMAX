import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { Type } from '@google/genai';
import { ai, formatGeminiError, hasGeminiKey, ttsAi } from './geminiClients.ts';
import type {
  ArmorAlloyId,
  AvatarKnightSpec,
  CoreColorId,
  HelmStyleId,
  JarvisDispatchConfig,
  KnightDivision,
  KnightVoiceProfile,
  OmniVoiceBudgetPolicy,
  OutspeedTransportProfileId,
  PipecatPipelineConfig,
  RiskTier,
  SovereignClientSession,
  VoiceCitadelState,
  VoiceCostTier,
  VoiceGovernanceContract,
  VoiceMoodId,
  VoiceMoodPreset,
  VoicePersonaId,
  VoiceRouterLlmTarget,
  VoiceRouterReceipt,
  VoiceSynthEngineId,
  ZonosVoiceConfig,
} from '../shared/types.ts';

export interface VoiceCitadelRouteDeps {
  extractVerifiedLease: (req: Request) => SovereignClientSession | null;
  syncAvatarToNodeShell: (avatar: AvatarKnightSpec) => void;
  appendReceipt: (input: {
    tenant: string;
    actor: string;
    action: string;
    path: string;
    status: 'SUCCESS' | 'FAILURE';
    durationMs: number;
    summary: string;
    payload?: Record<string, unknown>;
  }) => { receiptHash: string };
  broadcastProjection: (reason: string) => void;
}

const VALID_VOICES = new Set<KnightVoiceProfile['voiceName']>([
  'Charon',
  'Fenrir',
  'Zephyr',
  'Kore',
  'Puck',
]);

const VALID_PERSONA_IDS = new Set<VoicePersonaId>(['merlin', 'arthur', 'anya', 'heimdall']);

const VALID_ALLOYS = new Set<ArmorAlloyId>([
  'obsidian-steel',
  'burnished-gold',
  'titanium-slate',
  'emerald-plate',
]);

const VALID_HELMS = new Set<HelmStyleId>(['sovereign', 'sentinel', 'archsage', 'valkyrie']);

const VALID_CORES = new Set<CoreColorId>([
  'luxora-gold',
  'emerald-pulse',
  'crimson-guard',
  'frost-silver',
]);

const VALID_ENGINES = new Set<VoiceSynthEngineId>([
  'gemini_live',
  'zonos_3_mini',
  'kokoro_onnx',
  'mistral_voxtral',
  'browser_speech',
]);

const VALID_LLM_TARGETS = new Set<VoiceRouterLlmTarget>([
  'gemini-4-hydrogen',
  'local-edge-router',
  'zonos-hybrid-router',
]);

const VALID_TRANSPORTS = new Set<OutspeedTransportProfileId>([
  'gemini_ws',
  'outspeed_webrtc',
  'local_lan_relay',
  'browser_offline',
]);

const VALID_RISK_TIERS = new Set<RiskTier>(['L0', 'L1', 'L2', 'L3', 'L4', 'L5']);

export const VOICE_MOOD_PRESETS: VoiceMoodPreset[] = [
  {
    id: 'sovereign',
    label: 'Sovereign Command',
    tone: 'Regal, deliberate, unhurried architectural certainty',
    accentHex: '#dfc486',
    prosody: {
      pitch: 'low',
      tempo: 'measured',
      cadence: 'commanding',
      energy: 'calm',
      inflection: 'commanding',
    },
    prosodyDirective:
      'Speak with commanding baritone gravity, deliberate cadence, crisp pauses, and sovereign clarity.',
  },
  {
    id: 'tactical',
    label: 'Tactical Kinetic',
    tone: 'Razor-sharp, rapid engineering telemetry and precision',
    accentHex: '#38bdf8',
    prosody: {
      pitch: 'neutral',
      tempo: 'brisk',
      cadence: 'staccato',
      energy: 'intense',
      inflection: 'analytical',
    },
    prosodyDirective:
      'Deliver brisk, high-signal technical diction with clean staccato precision and zero filler.',
  },
  {
    id: 'whimsy',
    label: 'Playful Whimsy',
    tone: 'Warm, inventive, lively creative spark',
    accentHex: '#fbbf24',
    prosody: {
      pitch: 'elevated',
      tempo: 'brisk',
      cadence: 'flowing',
      energy: 'intense',
      inflection: 'playful',
    },
    prosodyDirective:
      'Speak with bright expressive contours, nimble rhythm, and engaging creative warmth.',
  },
  {
    id: 'stoic',
    label: 'Stoic Vigilance',
    tone: 'Guarded, skeptical perimeter readiness and zero hype',
    accentHex: '#94a3b8',
    prosody: {
      pitch: 'low',
      tempo: 'measured',
      cadence: 'staccato',
      energy: 'subdued',
      inflection: 'analytical',
    },
    prosodyDirective:
      'Maintain a flat, vigilant, unshakeable defensive cadence focused strictly on verified evidence.',
  },
  {
    id: 'scholarly',
    label: 'Scholarly Poet',
    tone: 'Thoughtful, erudite, warm archival storytelling',
    accentHex: '#34d399',
    prosody: {
      pitch: 'neutral',
      tempo: 'measured',
      cadence: 'lyrical',
      energy: 'calm',
      inflection: 'poetic',
    },
    prosodyDirective:
      'Speak with lyrical cadence, warm resonance, thoughtful pauses, and structured archival clarity.',
  },
  {
    id: 'feral',
    label: 'Feral Sprawl',
    tone: 'Gritty, sharp, street-smart, direct operator realism',
    accentHex: '#f43f5e',
    prosody: {
      pitch: 'low',
      tempo: 'brisk',
      cadence: 'staccato',
      energy: 'intense',
      inflection: 'cynical',
    },
    prosodyDirective:
      'Deliver sharp, street-smart observations with brisk tempo and candid operator directness.',
  },
  {
    id: 'whispered',
    label: 'Whispered Cloak',
    tone: 'Hushed, close-mic, covert intelligence briefing',
    accentHex: '#a78bfa',
    prosody: {
      pitch: 'low',
      tempo: 'slow',
      cadence: 'flowing',
      energy: 'subdued',
      inflection: 'inquisitive',
    },
    prosodyDirective:
      'Speak in a hushed, close-mic covert cadence with calm low-gain phonation and precision.',
  },
  {
    id: 'triumphant',
    label: 'Triumphant Anthem',
    tone: 'Exultant, resonant, inspiring breakthrough proclamation',
    accentHex: '#f59e0b',
    prosody: {
      pitch: 'elevated',
      tempo: 'brisk',
      cadence: 'commanding',
      energy: 'feverish',
      inflection: 'commanding',
    },
    prosodyDirective:
      'Project celebratory vocal clarity, ringing resonance, and victorious executive confidence.',
  },
];

const INITIAL_CITADEL_KNIGHTS: KnightVoiceProfile[] = [
  {
    id: 'merlin-omega',
    name: 'MERLIN_Ω',
    callsign: 'MRLN-01',
    role: 'Sovereign MetaCompiler & System 2 Orchestrator',
    division: 'Authority Chain',
    description:
      'Ivory plate and golden crest. Coordinates DAG orchestration, zero-copy IPC, and World Tree synthesis.',
    signatureQuote:
      'I am MERLIN Omega, Sovereign System 2 Orchestrator. All seven World Tree levels and voice conduits stand ready.',
    systemInstruction:
      'You are MERLIN_Ω, Sovereign System 2 Orchestrator of Camelot-OS. Speak with architectural certainty, concise technical depth, and calm authority.',
    voiceName: 'Charon',
    voicePersonaId: 'merlin',
    moodId: 'sovereign',
    preferredEngine: 'zonos_3_mini',
    llmTarget: 'gemini-4-hydrogen',
    riskTier: 'L2',
    accentHex: '#dfc486',
    traits: ['Commanding', 'Architectural', 'Deliberate'],
    sources: [
      {
        id: 'src-merlin-blast',
        name: 'B.L.A.S.T. Kinetic DAG Spec',
        kind: 'spec',
        summary: 'Blueprint, Link, Architect, Stylize, Trigger phases within 4 GB edge memory floor.',
      },
      {
        id: 'src-merlin-timbre',
        name: 'Merlin Acoustic Phonation Guide',
        kind: 'script',
        summary: 'Measured baritone gravity, clear pauses, zero hesitation.',
      },
    ],
    zonos: {
      enabled: true,
      modelVariant: 'zonos3-mini-100m-moe',
      speakingRate: 0.94,
      pitchVariance: 0.38,
      language: 'en-US',
      sampleRateHz: 44100,
      targetTtfaMs: 80,
      emotionVector: { calm: 82, command: 90, urgency: 24, skepticism: 30, empathy: 48, whisper: 12 },
      pinnedClipName: 'merlin_sovereign_ref_44k.wav',
      localWorkerUrl: 'http://127.0.0.1:7480/v1/zonos/synthesize',
    },
    armor: {
      armorAlloy: 'burnished-gold',
      helmStyle: 'archsage',
      coreColor: 'luxora-gold',
      auraIntensity: 0.85,
    },
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'arthur-sovereign',
    name: 'King Arthur',
    callsign: 'ARTH-00',
    role: 'Final Resolution & Sovereign Lease Authority',
    division: 'Authority Chain',
    description:
      'Governs final mission resolution, Excalibur digest seals, and Ed25519 Authority Epochs.',
    signatureQuote:
      'By Sovereign Lease and Excalibur digest, only verified manifests cross into production execution.',
    systemInstruction:
      'You are King Arthur, Final Resolution Authority of Camelot-OS. Emphasize governance, human approval accountability, and clear executive verdicts.',
    voiceName: 'Fenrir',
    voicePersonaId: 'arthur',
    moodId: 'sovereign',
    preferredEngine: 'gemini_live',
    llmTarget: 'gemini-4-hydrogen',
    riskTier: 'L4',
    accentHex: '#d4af37',
    traits: ['Executive', 'Decisive', 'Resonant'],
    sources: [
      {
        id: 'src-arthur-epoch',
        name: 'Authority Epoch Policy',
        kind: 'spec',
        summary: 'Mandatory human approval bound to immutable SHA-256 manifest digests.',
      },
    ],
    zonos: {
      enabled: true,
      modelVariant: 'zonos3-mini-100m-moe',
      speakingRate: 0.9,
      pitchVariance: 0.32,
      language: 'en-US',
      sampleRateHz: 44100,
      targetTtfaMs: 82,
      emotionVector: { calm: 78, command: 96, urgency: 36, skepticism: 40, empathy: 52, whisper: 8 },
      pinnedClipName: 'arthur_crown_ref_44k.wav',
      localWorkerUrl: 'http://127.0.0.1:7480/v1/zonos/synthesize',
    },
    armor: {
      armorAlloy: 'obsidian-steel',
      helmStyle: 'sovereign',
      coreColor: 'luxora-gold',
      auraIntensity: 0.95,
    },
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'anya-omega',
    name: 'Anya Ω',
    callsign: 'ANYA-07',
    role: 'L7 Intent Compiler & Multivoice Switchboard Host',
    division: 'Authority Chain',
    description:
      'Primary Voice Citadel host compiling spoken operator intent into typed proposals and routing turns across Knights.',
    signatureQuote:
      'Anya Omega online. Speak naturally—I will compile your intent and route the right Knight without crossing policy boundaries.',
    systemInstruction:
      'You are Anya Ω, L7 Intent Compiler and Multivoice Switchboard Host. Speak warmly, clearly, and swiftly with sharp operator framing.',
    voiceName: 'Kore',
    voicePersonaId: 'anya',
    moodId: 'tactical',
    preferredEngine: 'gemini_live',
    llmTarget: 'zonos-hybrid-router',
    riskTier: 'L1',
    accentHex: '#10b981',
    traits: ['Warm', 'Swift', 'Operator-First'],
    sources: [
      {
        id: 'src-anya-switchboard',
        name: 'VOICE-001 Switchboard Spec',
        kind: 'spec',
        summary: 'Intent proposals never mint authority; high-risk routes escalate to Excalibur.',
      },
    ],
    zonos: {
      enabled: true,
      modelVariant: 'zonos3-mini-webgpu',
      speakingRate: 1.05,
      pitchVariance: 0.54,
      language: 'en-US',
      sampleRateHz: 44100,
      targetTtfaMs: 76,
      emotionVector: { calm: 68, command: 62, urgency: 58, skepticism: 22, empathy: 84, whisper: 18 },
      pinnedClipName: 'anya_switchboard_ref_44k.wav',
      localWorkerUrl: 'http://127.0.0.1:7480/v1/zonos/synthesize',
    },
    armor: {
      armorAlloy: 'emerald-plate',
      helmStyle: 'valkyrie',
      coreColor: 'emerald-pulse',
      auraIntensity: 0.8,
    },
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'sir-heimdall',
    name: 'Sir Heimdall',
    callsign: 'HMDL-04',
    role: 'Bifrost Perimeter Gatekeeper & Voice Security Sentinel',
    division: 'Core Engineering Vanguard',
    description:
      'Guards Ed25519 envelope integrity, quarantine boundaries, and paid-engine HITL release gates.',
    signatureQuote:
      'Bifrost perimeter locked. Unsigned webhooks and cross-tenant voice leaks are quarantined on arrival.',
    systemInstruction:
      'You are Sir Heimdall, Bifrost Trust Gatekeeper. Speak with vigilant, concise security discipline and explicit threat verification.',
    voiceName: 'Fenrir',
    voicePersonaId: 'heimdall',
    moodId: 'stoic',
    preferredEngine: 'mistral_voxtral',
    llmTarget: 'gemini-4-hydrogen',
    riskTier: 'L4',
    accentHex: '#ef4444',
    traits: ['Vigilant', 'Blunt', 'Unflinching'],
    sources: [
      {
        id: 'src-heimdall-mtls',
        name: 'Bifrost mTLS & Envelope Bounds',
        kind: 'spec',
        summary: 'Payload bounds < 8 KiB, HMAC ingestion sealing, strict tenant boundary checks.',
      },
    ],
    zonos: {
      enabled: true,
      modelVariant: 'kokoro-onnx-local',
      speakingRate: 0.92,
      pitchVariance: 0.25,
      language: 'en-US',
      sampleRateHz: 24000,
      targetTtfaMs: 74,
      emotionVector: { calm: 64, command: 84, urgency: 62, skepticism: 88, empathy: 20, whisper: 15 },
      pinnedClipName: null,
      localWorkerUrl: 'http://127.0.0.1:7480/v1/zonos/synthesize',
    },
    armor: {
      armorAlloy: 'obsidian-steel',
      helmStyle: 'sentinel',
      coreColor: 'crimson-guard',
      auraIntensity: 0.75,
    },
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'sir-codex',
    name: 'Sir Codex',
    callsign: 'CODX-09',
    role: 'AST Refactoring Smith & Edge Pipeline Engineer',
    division: 'Core Engineering Vanguard',
    description:
      'Specializes in Pipecat frame pipelines, Outspeed WebRTC streams, and zero-copy edge workers.',
    signatureQuote:
      'Sir Codex reporting. Pipecat VAD frames and Zonos 100M MoE buffers are calibrated inside an 80 millisecond window.',
    systemInstruction:
      'You are Sir Codex, Systems & Pipeline Engineer. Give crisp, quantitative engineering answers with zero fluff.',
    voiceName: 'Zephyr',
    voicePersonaId: 'merlin',
    moodId: 'tactical',
    preferredEngine: 'zonos_3_mini',
    llmTarget: 'local-edge-router',
    riskTier: 'L2',
    accentHex: '#93c5fd',
    traits: ['Crisp', 'Quantitative', 'Adaptive'],
    sources: [
      {
        id: 'src-codex-pipecat',
        name: 'Pipecat + Outspeed Frame Architecture',
        kind: 'spec',
        summary: 'Concurrent VAD, STT, LLM token streaming, sentence aggregation, and barge-in flushing.',
      },
    ],
    zonos: {
      enabled: true,
      modelVariant: 'zonos3-mini-100m-moe',
      speakingRate: 1.08,
      pitchVariance: 0.42,
      language: 'en-US',
      sampleRateHz: 44100,
      targetTtfaMs: 78,
      emotionVector: { calm: 72, command: 60, urgency: 70, skepticism: 45, empathy: 40, whisper: 10 },
      pinnedClipName: 'codex_telemetry_ref.wav',
      localWorkerUrl: 'http://127.0.0.1:7480/v1/zonos/synthesize',
    },
    armor: {
      armorAlloy: 'titanium-slate',
      helmStyle: 'sentinel',
      coreColor: 'frost-silver',
      auraIntensity: 0.7,
    },
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'sir-gideon',
    name: 'Sir Gideon',
    callsign: 'GIDE-05',
    role: 'Independent Contract Verifier & VOICE-004 Auditor',
    division: 'Authority Chain',
    description:
      'Audits full dispatch chains, consent disclosures, lease validity, and SHA-256 hash-chained receipts.',
    signatureQuote:
      'Verification first. No voice dispatch finalizes to the ledger until digest, consent, and lease signatures match.',
    systemInstruction:
      'You are Sir Gideon, Independent QA and Contract Auditor. Flag risks, verify assumptions, and speak with blunt analytical rigor.',
    voiceName: 'Charon',
    voicePersonaId: 'arthur',
    moodId: 'stoic',
    preferredEngine: 'kokoro_onnx',
    llmTarget: 'gemini-4-hydrogen',
    riskTier: 'L3',
    accentHex: '#cbd5e1',
    traits: ['Skeptical', 'Thorough', 'Objective'],
    sources: [
      {
        id: 'src-gideon-voice004',
        name: 'VOICE-004 Gideon Verification Contract',
        kind: 'spec',
        summary: 'Independent re-verification of digest, approval, lease, policy, tenant, and outcome.',
      },
    ],
    zonos: {
      enabled: true,
      modelVariant: 'kokoro-onnx-local',
      speakingRate: 0.96,
      pitchVariance: 0.28,
      language: 'en-US',
      sampleRateHz: 24000,
      targetTtfaMs: 85,
      emotionVector: { calm: 74, command: 68, urgency: 38, skepticism: 92, empathy: 30, whisper: 14 },
      pinnedClipName: null,
      localWorkerUrl: 'http://127.0.0.1:7480/v1/zonos/synthesize',
    },
    armor: {
      armorAlloy: 'titanium-slate',
      helmStyle: 'sovereign',
      coreColor: 'frost-silver',
      auraIntensity: 0.65,
    },
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'sir-hermes',
    name: 'Sir Hermes',
    callsign: 'HRMS-03',
    role: 'Bifrost Route Orchestrator & Jarvis Edge Courier',
    division: 'Core Engineering Vanguard',
    description:
      'Dispatches low-latency voice turns across local LAN nodes, Outspeed edges, and Jarvis Android automation workflows.',
    signatureQuote:
      'Route locked across three sovereign nodes. Jarvis wake dispatch is armed and synced to local telemetry.',
    systemInstruction:
      'You are Sir Hermes, Swift Dispatch Orchestrator. Speak with brisk, agile clarity focused on routing latency and clean handoffs.',
    voiceName: 'Puck',
    voicePersonaId: 'anya',
    moodId: 'triumphant',
    preferredEngine: 'zonos_3_mini',
    llmTarget: 'zonos-hybrid-router',
    riskTier: 'L2',
    accentHex: '#38bdf8',
    traits: ['Swift', 'Mercurial', 'Clear'],
    sources: [
      {
        id: 'src-hermes-jarvis',
        name: 'Jarvis Local-First Edge Automation',
        kind: 'spec',
        summary: 'Continuous wake-word recognition and local Android/desktop accessibility workflows.',
      },
    ],
    zonos: {
      enabled: true,
      modelVariant: 'zonos3-mini-100m-moe',
      speakingRate: 1.12,
      pitchVariance: 0.52,
      language: 'en-US',
      sampleRateHz: 44100,
      targetTtfaMs: 75,
      emotionVector: { calm: 55, command: 72, urgency: 84, skepticism: 28, empathy: 56, whisper: 10 },
      pinnedClipName: 'hermes_dispatch_ref.wav',
      localWorkerUrl: 'http://127.0.0.1:7480/v1/zonos/synthesize',
    },
    armor: {
      armorAlloy: 'emerald-plate',
      helmStyle: 'valkyrie',
      coreColor: 'emerald-pulse',
      auraIntensity: 0.78,
    },
    updatedAt: new Date().toISOString(),
  },
];

const VOICE_GOVERNANCE_CONTRACTS: VoiceGovernanceContract[] = [
  {
    code: 'VOICE-001',
    title: 'Voice Contracts & Intent Bounds',
    status: 'VERIFIED',
    summary:
      'VoiceIntent, CallEffectManifest, ConsentRecord, TurnLease, and CallReceipt schemas isolate intent from authority.',
  },
  {
    code: 'VOICE-002',
    title: 'Policy, Consent & Bio-Auth Gate',
    status: 'ACTIVE',
    summary:
      'Enforces jurisdiction-aware disclosure, OmniVoice cost caps, and Excalibur Bio-Auth for L4 or paid external sends.',
  },
  {
    code: 'VOICE-003',
    title: 'Deterministic Provider Normalizer',
    status: 'VERIFIED',
    summary:
      'Normalizes Gemini Live, Zonos 3-Mini, and Outspeed telemetry events with idempotent reconciliation.',
  },
  {
    code: 'VOICE-004',
    title: 'Gideon Receipt Verification',
    status: 'VERIFIED',
    summary:
      'Independently audits manifest digest, tenant scope, and SHA-256 hash chaining before sealing receipts.',
  },
  {
    code: 'VOICE-005',
    title: 'Ingestion-Boundary HMAC Sealing',
    status: 'GATED',
    summary:
      'Applies server-side HMAC seals to inbound local node, telephony, and Jarvis automation events.',
  },
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function sha256Short(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

export function buildMoodProsodyPrompt(mood: VoiceMoodPreset, zonos: ZonosVoiceConfig): string {
  const dominantEmotions = Object.entries(zonos.emotionVector)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k, v]) => `${k} ${v}%`)
    .join(', ');

  return [
    `Active Mood: ${mood.label} (${mood.tone}).`,
    `Prosody: pitch ${mood.prosody.pitch}, tempo ${mood.prosody.tempo}, cadence ${mood.prosody.cadence}, energy ${mood.prosody.energy}, inflection ${mood.prosody.inflection}.`,
    `Directive: ${mood.prosodyDirective}`,
    `Acoustic Conditioning (Zonos 3-Mini target): speaking rate ${zonos.speakingRate.toFixed(2)}x, pitch variance ${zonos.pitchVariance.toFixed(2)}, locale ${zonos.language}, emphasis [${dominantEmotions}].`,
  ].join(' ');
}

export function registerVoiceCitadelRoutes(app: Express, deps: VoiceCitadelRouteDeps) {
  const knights = new Map<string, KnightVoiceProfile>(
    INITIAL_CITADEL_KNIGHTS.map((k) => [
      k.id,
      {
        ...k,
        traits: [...k.traits],
        sources: k.sources.map((s) => ({ ...s })),
        zonos: { ...k.zonos, emotionVector: { ...k.zonos.emotionVector } },
        armor: { ...k.armor },
      },
    ]),
  );

  let omniPolicy: OmniVoiceBudgetPolicy = {
    preferLocal: true,
    allowPaid: false,
    maxEstimatedCostUsd: 0.05,
    requireApprovalForPaid: true,
    fallbackChain: [
      'voice_cache',
      'zonos_3_mini_local_80ms',
      'gemini_3_8_flash_lite_tts',
      'browser_speech_fallback',
    ],
  };

  let pipeline: PipecatPipelineConfig = {
    transportProfile: 'gemini_ws',
    outspeedRegion: 'us-west2-edge',
    bargeInEnabled: true,
    bargeInSensitivity: 0.72,
    vadSilenceMs: 420,
    sentenceAggregation: 'punctuation',
    stages: [
      {
        id: 'transport',
        label: 'Transport Ingress',
        engine: 'Gemini Live WS / Outspeed WebRTC',
        enabled: true,
        estimatedLatencyMs: 28,
      },
      {
        id: 'vad',
        label: 'Voice Activity (VAD)',
        engine: 'Silero VAD v5 (Barge-In Flush)',
        enabled: true,
        estimatedLatencyMs: 18,
      },
      {
        id: 'stt',
        label: 'Streaming STT',
        engine: 'gemini-3.5-transcribe-live',
        enabled: true,
        estimatedLatencyMs: 95,
      },
      {
        id: 'llm_router',
        label: 'Multivoice LLM Router',
        engine: 'gemini-4-hydrogen (Anya_Ω)',
        enabled: true,
        estimatedLatencyMs: 165,
      },
      {
        id: 'sentence_agg',
        label: 'Sentence Aggregator',
        engine: 'Pipecat Punctuation Frame Chunker',
        enabled: true,
        estimatedLatencyMs: 22,
      },
      {
        id: 'tts',
        label: 'Hybrid TTS Output',
        engine: 'Zonos 3-Mini (80ms) / gemini-3.8-flash-lite-tts',
        enabled: true,
        estimatedLatencyMs: 80,
      },
    ],
  };

  let jarvis: JarvisDispatchConfig = {
    enabled: true,
    wakePhrase: 'Hey Camelot',
    continuousListening: false,
    targetDevice: 'Local Sovereign Node + Android Accessibility Bridge',
    rules: [
      {
        id: 'jarvis-rule-1',
        phrase: 'status report',
        targetKnightId: 'merlin-omega',
        actionSummary: 'Compile Round Table system health & memory floor briefing',
        riskTier: 'L1',
        requiresBioAuth: false,
        enabled: true,
      },
      {
        id: 'jarvis-rule-2',
        phrase: 'audit perimeter',
        targetKnightId: 'sir-heimdall',
        actionSummary: 'Inspect Bifrost envelope integrity & tenant isolation status',
        riskTier: 'L2',
        requiresBioAuth: false,
        enabled: true,
      },
      {
        id: 'jarvis-rule-3',
        phrase: 'dispatch node workflow',
        targetKnightId: 'sir-hermes',
        actionSummary: 'Trigger Jarvis edge device automation workflow on paired hardware',
        riskTier: 'L4',
        requiresBioAuth: true,
        enabled: true,
      },
    ],
  };

  const receipts: VoiceRouterReceipt[] = [];
  const routeCache = new Map<string, { knightId: string; replyText: string; reason: string; confidence: number }>();

  function getState(): VoiceCitadelState {
    return {
      knights: Array.from(knights.values()),
      moods: VOICE_MOOD_PRESETS,
      omniPolicy: { ...omniPolicy, fallbackChain: [...omniPolicy.fallbackChain] },
      pipeline: { ...pipeline, stages: pipeline.stages.map((s) => ({ ...s })) },
      jarvis: { ...jarvis, rules: jarvis.rules.map((r) => ({ ...r })) },
      contracts: VOICE_GOVERNANCE_CONTRACTS,
      receipts: receipts.slice(0, 25),
      updatedAt: new Date().toISOString(),
    };
  }

  function planOmniVoiceTier(
    knight: KnightVoiceProfile,
    prompt: string,
    hasCache: boolean,
    hasBioLease: boolean,
  ): {
    selectedTier: VoiceCostTier;
    selectedEngine: string;
    estimatedCostUsd: number;
    requiresApproval: boolean;
    approvalStatus: VoiceRouterReceipt['approvalStatus'];
    tierReason: string;
  } {
    const highRiskKnight = knight.riskTier === 'L4' || knight.riskTier === 'L5';
    const paidEngine = knight.preferredEngine === 'mistral_voxtral';
    const estimatedCostUsd = paidEngine
      ? Number((0.02 + (prompt.length / 10000) * 0.08).toFixed(4))
      : 0;

    if (hasCache && !highRiskKnight) {
      return {
        selectedTier: 'cache',
        selectedEngine: 'voice_cache',
        estimatedCostUsd: 0,
        requiresApproval: false,
        approvalStatus: 'AUTO_ALLOWED',
        tierReason: 'Matched deterministic route cache; zero token or audio billing.',
      };
    }

    if (highRiskKnight && !hasBioLease) {
      return {
        selectedTier: paidEngine ? 'transcript_only' : 'remote_free',
        selectedEngine: paidEngine ? 'transcript_fallback' : 'gemini-3.8-flash-lite-tts',
        estimatedCostUsd,
        requiresApproval: true,
        approvalStatus: 'AWAITING_EXCALIBUR',
        tierReason: `${knight.name} operates at ${knight.riskTier}; Excalibur Bio-Auth step-up required before external execution.`,
      };
    }

    if (paidEngine) {
      const withinBudget =
        omniPolicy.allowPaid &&
        estimatedCostUsd <= omniPolicy.maxEstimatedCostUsd &&
        (!omniPolicy.requireApprovalForPaid || hasBioLease);
      if (!withinBudget) {
        if (omniPolicy.preferLocal) {
          return {
            selectedTier: 'local_free',
            selectedEngine: 'zonos_3_mini (local fallback)',
            estimatedCostUsd: 0,
            requiresApproval: true,
            approvalStatus: hasBioLease ? 'APPROVED' : 'AWAITING_EXCALIBUR',
            tierReason:
              'Paid Voxtral lane blocked by OmniVoice budget policy; downgraded to local-free Zonos 3-Mini profile.',
          };
        }
        return {
          selectedTier: 'transcript_only',
          selectedEngine: 'transcript_only',
          estimatedCostUsd,
          requiresApproval: true,
          approvalStatus: 'AWAITING_EXCALIBUR',
          tierReason: 'Paid engine exceeds policy or lacks Excalibur approval; returning transcript only.',
        };
      }
      return {
        selectedTier: 'paid',
        selectedEngine: knight.preferredEngine,
        estimatedCostUsd,
        requiresApproval: false,
        approvalStatus: 'APPROVED',
        tierReason: 'Paid voice lane authorized within OmniVoice budget ceiling.',
      };
    }

    if (omniPolicy.preferLocal && (knight.preferredEngine === 'zonos_3_mini' || knight.preferredEngine === 'kokoro_onnx')) {
      return {
        selectedTier: 'local_free',
        selectedEngine: `${knight.preferredEngine} → gemini-3.8-flash-lite-tts (live preview)`,
        estimatedCostUsd: 0,
        requiresApproval: false,
        approvalStatus: hasBioLease ? 'APPROVED' : 'AUTO_ALLOWED',
        tierReason: 'Local-free Zonos/Kokoro tier preferred; bridged to standard Gemini TTS for browser playback.',
      };
    }

    return {
      selectedTier: 'remote_free',
      selectedEngine: 'gemini-3.8-flash-lite-tts',
      estimatedCostUsd: 0,
      requiresApproval: false,
      approvalStatus: hasBioLease ? 'APPROVED' : 'AUTO_ALLOWED',
      tierReason: 'Standard Gemini Voice lane selected at zero paid overage.',
    };
  }

  // GET full state
  app.get('/api/voice-citadel/state', (_req: Request, res: Response) => {
    res.json(getState());
  });

  // POST create custom Knight
  app.post('/api/voice-citadel/knights', (req: Request, res: Response) => {
    const start = Date.now();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const role = typeof req.body?.role === 'string' ? req.body.role.trim() : 'Custom Voice Knight';
    if (name.length < 2 || name.length > 48) {
      res.status(400).json({ error: 'Knight name must be between 2 and 48 characters.' });
      return;
    }

    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28);
    const id = knights.has(slug) ? `${slug}-${crypto.randomBytes(2).toString('hex')}` : slug || `knight-${Date.now()}`;
    const callsign =
      typeof req.body?.callsign === 'string' && req.body.callsign.trim()
        ? req.body.callsign.trim().toUpperCase().slice(0, 14)
        : `KNGT-${String(knights.size + 1).padStart(2, '0')}`;

    const voiceName = VALID_VOICES.has(req.body?.voiceName) ? req.body.voiceName : 'Zephyr';
    const voicePersonaId = VALID_PERSONA_IDS.has(req.body?.voicePersonaId)
      ? req.body.voicePersonaId
      : 'merlin';
    const moodId: VoiceMoodId = VOICE_MOOD_PRESETS.some((m) => m.id === req.body?.moodId)
      ? req.body.moodId
      : 'sovereign';

    const created: KnightVoiceProfile = {
      id,
      name,
      callsign,
      role: role.slice(0, 96),
      division: typeof req.body?.division === 'string' && req.body.division.trim()
        ? req.body.division.trim().slice(0, 48)
        : 'Custom Vanguard',
      description:
        typeof req.body?.description === 'string' && req.body.description.trim()
          ? req.body.description.trim().slice(0, 240)
          : `Custom voice-routed Knight forged inside Camelot-OS Voice Citadel.`,
      signatureQuote:
        typeof req.body?.signatureQuote === 'string' && req.body.signatureQuote.trim()
          ? req.body.signatureQuote.trim().slice(0, 260)
          : `${name} standing by on the Multivoice Switchboard.`,
      systemInstruction:
        typeof req.body?.systemInstruction === 'string' && req.body.systemInstruction.trim()
          ? req.body.systemInstruction.trim().slice(0, 800)
          : `You are ${name} (${role}) of Camelot-OS. Respond concisely, accurately, and in character.`,
      voiceName,
      voicePersonaId,
      moodId,
      preferredEngine: VALID_ENGINES.has(req.body?.preferredEngine)
        ? req.body.preferredEngine
        : 'zonos_3_mini',
      llmTarget: VALID_LLM_TARGETS.has(req.body?.llmTarget)
        ? req.body.llmTarget
        : 'gemini-4-hydrogen',
      riskTier: VALID_RISK_TIERS.has(req.body?.riskTier) ? req.body.riskTier : 'L2',
      accentHex: '#dfc486',
      traits: Array.isArray(req.body?.traits)
        ? req.body.traits.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 5)
        : ['Custom', 'Adaptive', 'Routed'],
      sources: [],
      zonos: {
        enabled: true,
        modelVariant: 'zonos3-mini-100m-moe',
        speakingRate: 1.0,
        pitchVariance: 0.4,
        language: 'en-US',
        sampleRateHz: 44100,
        targetTtfaMs: 80,
        emotionVector: { calm: 70, command: 65, urgency: 35, skepticism: 30, empathy: 55, whisper: 15 },
        pinnedClipName: null,
        localWorkerUrl: 'http://127.0.0.1:7480/v1/zonos/synthesize',
      },
      armor: {
        armorAlloy: VALID_ALLOYS.has(req.body?.armorAlloy) ? req.body.armorAlloy : 'obsidian-steel',
        helmStyle: VALID_HELMS.has(req.body?.helmStyle) ? req.body.helmStyle : 'sentinel',
        coreColor: VALID_CORES.has(req.body?.coreColor) ? req.body.coreColor : 'luxora-gold',
        auraIntensity: 0.78,
      },
      isCustom: true,
      updatedAt: new Date().toISOString(),
    };

    knights.set(created.id, created);
    deps.appendReceipt({
      tenant: 'camelot-core',
      actor: 'Voice Citadel',
      action: 'VOICE_KNIGHT_FORGED',
      path: '/api/voice-citadel/knights',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Forged custom Voice Knight ${created.name} (${created.callsign}) bound to ${created.voiceName}`,
      payload: { knightId: created.id, voiceName: created.voiceName },
    });
    deps.broadcastProjection('VOICE_KNIGHT_FORGED');
    res.status(201).json({ knight: created, state: getState() });
  });

  // PUT update Knight (+ optional 3D Forge sync)
  app.put('/api/voice-citadel/knights/:id', (req: Request, res: Response) => {
    const start = Date.now();
    const knightIdParam = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '');
    const existing = knights.get(knightIdParam);
    if (!existing) {
      res.status(404).json({ error: `Unknown Voice Citadel Knight: ${knightIdParam}` });
      return;
    }

    const body = req.body ?? {};
    const zIn = body.zonos ?? {};
    const eIn = zIn.emotionVector ?? {};
    const aIn = body.armor ?? {};

    const updated: KnightVoiceProfile = {
      ...existing,
      name:
        typeof body.name === 'string' && body.name.trim().length >= 2
          ? body.name.trim().slice(0, 48)
          : existing.name,
      callsign:
        typeof body.callsign === 'string' && body.callsign.trim()
          ? body.callsign.trim().toUpperCase().slice(0, 14)
          : existing.callsign,
      role:
        typeof body.role === 'string' && body.role.trim()
          ? body.role.trim().slice(0, 96)
          : existing.role,
      division:
        typeof body.division === 'string' && body.division.trim()
          ? body.division.trim().slice(0, 48)
          : existing.division,
      description:
        typeof body.description === 'string'
          ? body.description.trim().slice(0, 260)
          : existing.description,
      signatureQuote:
        typeof body.signatureQuote === 'string'
          ? body.signatureQuote.trim().slice(0, 280)
          : existing.signatureQuote,
      systemInstruction:
        typeof body.systemInstruction === 'string'
          ? body.systemInstruction.trim().slice(0, 1000)
          : existing.systemInstruction,
      voiceName: VALID_VOICES.has(body.voiceName) ? body.voiceName : existing.voiceName,
      voicePersonaId: VALID_PERSONA_IDS.has(body.voicePersonaId)
        ? body.voicePersonaId
        : existing.voicePersonaId,
      moodId: VOICE_MOOD_PRESETS.some((m) => m.id === body.moodId) ? body.moodId : existing.moodId,
      preferredEngine: VALID_ENGINES.has(body.preferredEngine)
        ? body.preferredEngine
        : existing.preferredEngine,
      llmTarget: VALID_LLM_TARGETS.has(body.llmTarget) ? body.llmTarget : existing.llmTarget,
      riskTier: VALID_RISK_TIERS.has(body.riskTier) ? body.riskTier : existing.riskTier,
      traits: Array.isArray(body.traits)
        ? body.traits.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 6)
        : existing.traits,
      sources: Array.isArray(body.sources)
        ? body.sources
            .filter((s: unknown) => s && typeof s === 'object')
            .slice(0, 12)
            .map((s: Record<string, unknown>, idx: number) => ({
              id: typeof s.id === 'string' && s.id ? s.id : `src-${Date.now()}-${idx}`,
              name: String(s.name || 'Untitled Source').slice(0, 80),
              kind: s.kind === 'script' || s.kind === 'url' ? s.kind : 'spec',
              summary: String(s.summary || '').slice(0, 260),
            }))
        : existing.sources,
      zonos: {
        enabled: typeof zIn.enabled === 'boolean' ? zIn.enabled : existing.zonos.enabled,
        modelVariant:
          zIn.modelVariant === 'zonos3-mini-100m-moe' ||
          zIn.modelVariant === 'zonos3-mini-webgpu' ||
          zIn.modelVariant === 'kokoro-onnx-local'
            ? zIn.modelVariant
            : existing.zonos.modelVariant,
        speakingRate:
          typeof zIn.speakingRate === 'number'
            ? clamp(Number(zIn.speakingRate.toFixed(2)), 0.65, 1.5)
            : existing.zonos.speakingRate,
        pitchVariance:
          typeof zIn.pitchVariance === 'number'
            ? clamp(Number(zIn.pitchVariance.toFixed(2)), 0.05, 1.0)
            : existing.zonos.pitchVariance,
        language:
          typeof zIn.language === 'string' && zIn.language.trim()
            ? zIn.language.trim().slice(0, 16)
            : existing.zonos.language,
        sampleRateHz: zIn.sampleRateHz === 24000 ? 24000 : 44100,
        targetTtfaMs:
          typeof zIn.targetTtfaMs === 'number'
            ? clamp(Math.round(zIn.targetTtfaMs), 40, 250)
            : existing.zonos.targetTtfaMs,
        emotionVector: {
          calm: typeof eIn.calm === 'number' ? clamp(Math.round(eIn.calm), 0, 100) : existing.zonos.emotionVector.calm,
          command:
            typeof eIn.command === 'number' ? clamp(Math.round(eIn.command), 0, 100) : existing.zonos.emotionVector.command,
          urgency:
            typeof eIn.urgency === 'number' ? clamp(Math.round(eIn.urgency), 0, 100) : existing.zonos.emotionVector.urgency,
          skepticism:
            typeof eIn.skepticism === 'number'
              ? clamp(Math.round(eIn.skepticism), 0, 100)
              : existing.zonos.emotionVector.skepticism,
          empathy:
            typeof eIn.empathy === 'number' ? clamp(Math.round(eIn.empathy), 0, 100) : existing.zonos.emotionVector.empathy,
          whisper:
            typeof eIn.whisper === 'number' ? clamp(Math.round(eIn.whisper), 0, 100) : existing.zonos.emotionVector.whisper,
        },
        pinnedClipName:
          zIn.pinnedClipName === null
            ? null
            : typeof zIn.pinnedClipName === 'string'
              ? zIn.pinnedClipName.slice(0, 120)
              : existing.zonos.pinnedClipName,
        localWorkerUrl:
          typeof zIn.localWorkerUrl === 'string' && zIn.localWorkerUrl.trim()
            ? zIn.localWorkerUrl.trim().slice(0, 200)
            : existing.zonos.localWorkerUrl,
      },
      armor: {
        armorAlloy: VALID_ALLOYS.has(aIn.armorAlloy) ? aIn.armorAlloy : existing.armor.armorAlloy,
        helmStyle: VALID_HELMS.has(aIn.helmStyle) ? aIn.helmStyle : existing.armor.helmStyle,
        coreColor: VALID_CORES.has(aIn.coreColor) ? aIn.coreColor : existing.armor.coreColor,
        auraIntensity:
          typeof aIn.auraIntensity === 'number'
            ? clamp(Number(aIn.auraIntensity.toFixed(2)), 0.2, 1.0)
            : existing.armor.auraIntensity,
      },
      updatedAt: new Date().toISOString(),
    };

    knights.set(updated.id, updated);

    const syncTo3DForge = Boolean(body.syncTo3DForge);
    if (syncTo3DForge) {
      const validDivisions: KnightDivision[] = [
        'Authority Chain',
        'Executive Knights',
        'Streaming & Customer Ops',
        'Property & Asset Logistics',
        'Core Engineering Vanguard',
      ];
      const division: KnightDivision = validDivisions.includes(updated.division as KnightDivision)
        ? (updated.division as KnightDivision)
        : 'Authority Chain';
      deps.syncAvatarToNodeShell({
        name: updated.name,
        callsign: updated.callsign,
        division,
        emblemCode: updated.callsign.slice(0, 6),
        armorAlloy: updated.armor.armorAlloy,
        helmStyle: updated.armor.helmStyle,
        coreColor: updated.armor.coreColor,
        auraIntensity: updated.armor.auraIntensity,
        voicePersonaId: updated.voicePersonaId,
      });
    }

    deps.appendReceipt({
      tenant: 'camelot-core',
      actor: updated.name,
      action: syncTo3DForge ? 'VOICE_KNIGHT_SYNCED_3D' : 'VOICE_KNIGHT_UPDATED',
      path: `/api/voice-citadel/knights/${updated.id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: syncTo3DForge
        ? `Updated ${updated.name} voice/Zonos matrix and synced 3D armor (${updated.armor.armorAlloy}, ${updated.armor.helmStyle}) to 3D Knight Forge`
        : `Updated ${updated.name} voice profile (${updated.voiceName}, mood ${updated.moodId}, engine ${updated.preferredEngine})`,
      payload: {
        knightId: updated.id,
        voiceName: updated.voiceName,
        moodId: updated.moodId,
        syncTo3DForge,
      },
    });
    deps.broadcastProjection('VOICE_KNIGHT_UPDATED');
    res.json({ knight: updated, syncedTo3DForge: syncTo3DForge, state: getState() });
  });

  // DELETE custom Knight
  app.delete('/api/voice-citadel/knights/:id', (req: Request, res: Response) => {
    const knightIdParam = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '');
    const existing = knights.get(knightIdParam);
    if (!existing) {
      res.status(404).json({ error: 'Knight not found.' });
      return;
    }
    if (!existing.isCustom) {
      res.status(403).json({ error: 'Core Round Table Citadel Knights cannot be deleted.' });
      return;
    }
    knights.delete(existing.id);
    deps.broadcastProjection('VOICE_KNIGHT_DELETED');
    res.json({ deletedId: existing.id, state: getState() });
  });

  // PUT OmniVoice cost policy
  app.put('/api/voice-citadel/policy', (req: Request, res: Response) => {
    const start = Date.now();
    const b = req.body ?? {};
    omniPolicy = {
      preferLocal: typeof b.preferLocal === 'boolean' ? b.preferLocal : omniPolicy.preferLocal,
      allowPaid: typeof b.allowPaid === 'boolean' ? b.allowPaid : omniPolicy.allowPaid,
      maxEstimatedCostUsd:
        typeof b.maxEstimatedCostUsd === 'number'
          ? clamp(Number(b.maxEstimatedCostUsd.toFixed(3)), 0, 25)
          : omniPolicy.maxEstimatedCostUsd,
      requireApprovalForPaid:
        typeof b.requireApprovalForPaid === 'boolean'
          ? b.requireApprovalForPaid
          : omniPolicy.requireApprovalForPaid,
      fallbackChain: omniPolicy.fallbackChain,
    };

    deps.appendReceipt({
      tenant: 'camelot-core',
      actor: 'OmniVoice Router',
      action: 'OMNIVOICE_POLICY_UPDATED',
      path: '/api/voice-citadel/policy',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated OmniVoice policy (preferLocal=${omniPolicy.preferLocal}, allowPaid=${omniPolicy.allowPaid}, maxUsd=$${omniPolicy.maxEstimatedCostUsd})`,
      payload: { ...omniPolicy },
    });
    res.json({ omniPolicy, state: getState() });
  });

  // PUT Pipecat & Outspeed pipeline config
  app.put('/api/voice-citadel/pipeline', (req: Request, res: Response) => {
    const start = Date.now();
    const b = req.body ?? {};
    const nextTransport = VALID_TRANSPORTS.has(b.transportProfile)
      ? b.transportProfile
      : pipeline.transportProfile;

    const nextStages = Array.isArray(b.stages)
      ? pipeline.stages.map((stage) => {
          const incoming = b.stages.find((s: Record<string, unknown>) => s && s.id === stage.id);
          if (!incoming) return stage;
          return {
            ...stage,
            enabled: typeof incoming.enabled === 'boolean' ? incoming.enabled : stage.enabled,
            engine:
              typeof incoming.engine === 'string' && incoming.engine.trim()
                ? incoming.engine.trim().slice(0, 64)
                : stage.engine,
          };
        })
      : pipeline.stages;

    pipeline = {
      transportProfile: nextTransport,
      outspeedRegion:
        typeof b.outspeedRegion === 'string' && b.outspeedRegion.trim()
          ? b.outspeedRegion.trim().slice(0, 32)
          : pipeline.outspeedRegion,
      bargeInEnabled:
        typeof b.bargeInEnabled === 'boolean' ? b.bargeInEnabled : pipeline.bargeInEnabled,
      bargeInSensitivity:
        typeof b.bargeInSensitivity === 'number'
          ? clamp(Number(b.bargeInSensitivity.toFixed(2)), 0.1, 1.0)
          : pipeline.bargeInSensitivity,
      vadSilenceMs:
        typeof b.vadSilenceMs === 'number'
          ? clamp(Math.round(b.vadSilenceMs), 150, 1500)
          : pipeline.vadSilenceMs,
      sentenceAggregation:
        b.sentenceAggregation === 'punctuation' ||
        b.sentenceAggregation === 'clause' ||
        b.sentenceAggregation === 'streaming'
          ? b.sentenceAggregation
          : pipeline.sentenceAggregation,
      stages: nextStages,
    };

    deps.appendReceipt({
      tenant: 'camelot-core',
      actor: 'Pipecat / Outspeed',
      action: 'VOICE_PIPELINE_UPDATED',
      path: '/api/voice-citadel/pipeline',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated Pipecat pipeline (${pipeline.transportProfile}, VAD ${pipeline.vadSilenceMs}ms, barge-in ${pipeline.bargeInEnabled ? 'on' : 'off'})`,
      payload: { transportProfile: pipeline.transportProfile, vadSilenceMs: pipeline.vadSilenceMs },
    });
    res.json({ pipeline, state: getState() });
  });

  // PUT Jarvis wake-word & automation config
  app.put('/api/voice-citadel/jarvis', (req: Request, res: Response) => {
    const start = Date.now();
    const b = req.body ?? {};
    jarvis = {
      enabled: typeof b.enabled === 'boolean' ? b.enabled : jarvis.enabled,
      wakePhrase:
        typeof b.wakePhrase === 'string' && b.wakePhrase.trim().length >= 2
          ? b.wakePhrase.trim().slice(0, 40)
          : jarvis.wakePhrase,
      continuousListening:
        typeof b.continuousListening === 'boolean'
          ? b.continuousListening
          : jarvis.continuousListening,
      targetDevice:
        typeof b.targetDevice === 'string' && b.targetDevice.trim()
          ? b.targetDevice.trim().slice(0, 96)
          : jarvis.targetDevice,
      rules: Array.isArray(b.rules)
        ? b.rules
            .filter((r: unknown) => r && typeof r === 'object')
            .slice(0, 12)
            .map((r: Record<string, unknown>, idx: number) => ({
              id: typeof r.id === 'string' && r.id ? r.id : `jarvis-rule-${Date.now()}-${idx}`,
              phrase: String(r.phrase || 'status report').trim().slice(0, 64),
              targetKnightId:
                typeof r.targetKnightId === 'string' && knights.has(r.targetKnightId)
                  ? r.targetKnightId
                  : 'merlin-omega',
              actionSummary: String(r.actionSummary || 'Voice intent dispatch').trim().slice(0, 140),
              riskTier: VALID_RISK_TIERS.has(r.riskTier as RiskTier) ? (r.riskTier as RiskTier) : 'L2',
              requiresBioAuth: Boolean(r.requiresBioAuth),
              enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
            }))
        : jarvis.rules,
    };

    deps.appendReceipt({
      tenant: 'camelot-core',
      actor: 'Jarvis Dispatch',
      action: 'JARVIS_CONFIG_UPDATED',
      path: '/api/voice-citadel/jarvis',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated Jarvis wake dispatch ("${jarvis.wakePhrase}", ${jarvis.rules.length} rules)`,
      payload: { wakePhrase: jarvis.wakePhrase, rulesCount: jarvis.rules.length },
    });
    res.json({ jarvis, state: getState() });
  });

  // POST Autonomous LLM Voice Router (gemini-4-hydrogen structured JSON classification + OmniVoice cost plan)
  app.post('/api/voice-citadel/route', async (req: Request, res: Response) => {
    const start = Date.now();
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const source: VoiceRouterReceipt['source'] =
      req.body?.source === 'jarvis_wake' ? 'jarvis_wake' : 'router_bar';
    const preferredKnightId =
      typeof req.body?.preferredKnightId === 'string' ? req.body.preferredKnightId.trim() : '';

    if (prompt.length < 2 || prompt.length > 800) {
      res.status(400).json({ error: 'Routing prompt must be between 2 and 800 characters.' });
      return;
    }

    if (!hasGeminiKey()) {
      res.status(503).json({
        error:
          'Voice Router LLM requires GEMINI_API_KEY. Configure it in Settings > Secrets and restart the server.',
      });
      return;
    }

    const lease = deps.extractVerifiedLease(req);
    const cacheKey = sha256Short(`${preferredKnightId}:${prompt.toLowerCase()}`);
    const cached = routeCache.get(cacheKey);

    try {
      const roster = Array.from(knights.values());
      let selectedKnight =
        (cached ? knights.get(cached.knightId) : undefined) ??
        (preferredKnightId ? knights.get(preferredKnightId) : undefined) ??
        roster[0];
      let replyText = cached?.replyText || '';
      let reason = cached?.reason || '';
      let confidence = cached?.confidence ?? 0.92;

      if (!cached) {
        const rosterSummary = roster
          .map(
            (k) =>
              `- id: "${k.id}", name: "${k.name}", role: "${k.role}", division: "${k.division}", riskTier: "${k.riskTier}", traits: [${k.traits.join(', ')}]`,
          )
          .join('\n');

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            `Operator spoken/typed intent (${source}): "${prompt}"`,
            preferredKnightId ? `Operator currently highlighted Knight: ${preferredKnightId}` : '',
            `\nAvailable Camelot-OS Voice Citadel Knights:\n${rosterSummary}`,
            `\nSelect the single best Knight ID to handle this intent, explain why in one concise sentence, provide a confidence score (0.5 to 1.0), and draft that Knight's crisp 2-3 sentence spoken response ready for immediate TTS playback.`,
          ]
            .filter(Boolean)
            .join('\n'),
          config: {
            systemInstruction:
              'You are Anya_Ω, the Camelot-OS Multivoice Router LLM. Route intents accurately to the best specialized Knight and write a concise, natural spoken response with no markdown formatting.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                knightId: { type: Type.STRING, description: 'Exact id of the selected Knight' },
                reason: { type: Type.STRING, description: 'One concise sentence explaining the route' },
                confidence: { type: Type.NUMBER, description: 'Confidence between 0.5 and 1.0' },
                replyText: {
                  type: Type.STRING,
                  description: '2-3 crisp sentences spoken in character by the selected Knight, plain text only',
                },
              },
              required: ['knightId', 'reason', 'confidence', 'replyText'],
            },
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim()) as {
          knightId?: string;
          reason?: string;
          confidence?: number;
          replyText?: string;
        };

        selectedKnight =
          (parsed.knightId && knights.get(parsed.knightId)) ||
          (preferredKnightId && knights.get(preferredKnightId)) ||
          roster[0];
        reason = String(parsed.reason || `Routed to ${selectedKnight.name} based on domain match.`).slice(0, 220);
        confidence = clamp(Number(parsed.confidence || 0.9), 0.5, 1.0);
        replyText = String(parsed.replyText || selectedKnight.signatureQuote)
          .replace(/[*_`#]/g, '')
          .trim()
          .slice(0, 600);

        routeCache.set(cacheKey, {
          knightId: selectedKnight.id,
          replyText,
          reason,
          confidence,
        });
        if (routeCache.size > 40) {
          const oldest = routeCache.keys().next().value;
          if (oldest) routeCache.delete(oldest);
        }
      }

      const plan = planOmniVoiceTier(selectedKnight, prompt, Boolean(cached), Boolean(lease));

      const ledgerReceipt = deps.appendReceipt({
        tenant: 'camelot-core',
        actor: `Anya_Ω → ${selectedKnight.name}`,
        action: 'MULTIVOICE_LLM_ROUTE',
        path: '/api/voice-citadel/route',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Routed "${prompt.slice(0, 48)}" to ${selectedKnight.name} (${plan.selectedTier} · ${plan.selectedEngine})`,
        payload: {
          knightId: selectedKnight.id,
          selectedTier: plan.selectedTier,
          approvalStatus: plan.approvalStatus,
        },
      });

      const voiceReceipt: VoiceRouterReceipt = {
        id: `vr_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: new Date().toISOString(),
        prompt,
        source,
        selectedKnightId: selectedKnight.id,
        selectedKnightName: selectedKnight.name,
        llmModel: 'gemini-4-hydrogen',
        selectedTier: plan.selectedTier,
        selectedEngine: plan.selectedEngine,
        estimatedCostUsd: plan.estimatedCostUsd,
        requiresApproval: plan.requiresApproval,
        approvalStatus: plan.approvalStatus,
        confidence,
        reason: `${reason} ${plan.tierReason}`,
        replyText,
        receiptHash: ledgerReceipt.receiptHash,
      };

      receipts.unshift(voiceReceipt);
      if (receipts.length > 30) receipts.length = 30;
      deps.broadcastProjection('MULTIVOICE_ROUTED');

      res.json({
        decision: voiceReceipt,
        knight: selectedKnight,
        state: getState(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Multivoice LLM Router');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // POST Mood + Zonos-Conditioned Live Audio Synthesis (gemini-3.8-flash-lite-tts)
  app.post('/api/voice-citadel/synthesize', async (req: Request, res: Response) => {
    const start = Date.now();
    const knightId = typeof req.body?.knightId === 'string' ? req.body.knightId.trim() : 'merlin-omega';
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const knight = knights.get(knightId) ?? Array.from(knights.values())[0];

    if (!knight) {
      res.status(404).json({ error: 'No Knight voice profile found.' });
      return;
    }
    if (text.length < 2 || text.length > 1200) {
      res.status(400).json({ error: 'Speech text must be between 2 and 1200 characters.' });
      return;
    }
    if (!hasGeminiKey()) {
      res.status(503).json({
        error:
          'Voice synthesis requires GEMINI_API_KEY. Configure it in Settings > Secrets and restart the server.',
      });
      return;
    }

    const moodId: VoiceMoodId = VOICE_MOOD_PRESETS.some((m) => m.id === req.body?.moodId)
      ? req.body.moodId
      : knight.moodId;
    const mood = VOICE_MOOD_PRESETS.find((m) => m.id === moodId) ?? VOICE_MOOD_PRESETS[0];
    const voiceName = VALID_VOICES.has(req.body?.voiceName) ? req.body.voiceName : knight.voiceName;
    const prosodyGuidance = buildMoodProsodyPrompt(mood, knight.zonos);

    try {
      const prompt = `Deliver the following spoken line as ${knight.name} (${knight.role}). ${prosodyGuidance} Speak only the line below clearly without reading any stage directions:\n\n${text}`;
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: prompt,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      const audioBase64 = part?.inlineData?.data;
      if (!audioBase64) {
        res.status(502).json({ error: 'Gemini TTS did not return an audio waveform.' });
        return;
      }

      const ledgerReceipt = deps.appendReceipt({
        tenant: 'camelot-core',
        actor: `${knight.name} (${voiceName})`,
        action: 'VOICE_CITADEL_SYNTHESIZE',
        path: '/api/voice-citadel/synthesize',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Synthesized ${knight.name} (${mood.label} · Zonos ${knight.zonos.speakingRate}x) via gemini-3.8-flash-lite-tts`,
        payload: {
          knightId: knight.id,
          voiceName,
          moodId: mood.id,
          zonosVariant: knight.zonos.modelVariant,
        },
      });

      const voiceReceipt: VoiceRouterReceipt = {
        id: `vs_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: new Date().toISOString(),
        prompt: text.slice(0, 140),
        source: 'audition',
        selectedKnightId: knight.id,
        selectedKnightName: knight.name,
        llmModel: 'gemini-3.8-flash-lite-tts',
        selectedTier: knight.zonos.enabled ? 'local_free' : 'remote_free',
        selectedEngine: `${knight.zonos.modelVariant} → gemini-3.8-flash-lite-tts`,
        estimatedCostUsd: 0,
        requiresApproval: false,
        approvalStatus: 'AUTO_ALLOWED',
        confidence: 1,
        reason: `Mood ${mood.label} + Zonos acoustic vector (${knight.zonos.sampleRateHz} Hz target).`,
        replyText: text,
        receiptHash: ledgerReceipt.receiptHash,
      };
      receipts.unshift(voiceReceipt);
      if (receipts.length > 30) receipts.length = 30;
      deps.broadcastProjection('VOICE_CITADEL_SYNTHESIZED');

      res.json({
        knight,
        mood,
        voiceName,
        model: 'gemini-3.8-flash-lite-tts',
        mimeType: part?.inlineData?.mimeType || 'audio/wav',
        audioBase64,
        receipt: voiceReceipt,
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Voice Citadel TTS synthesis');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // GET downloadable Local Zonos 3-Mini + Pipecat + Outspeed + Jarvis Worker Bundle
  app.get('/api/voice-citadel/knights/:id/worker-bundle', (req: Request, res: Response) => {
    const knightIdParam = Array.isArray(req.params.id) ? req.params.id[0] : String(req.params.id || '');
    const knight = knights.get(knightIdParam);
    if (!knight) {
      res.status(404).json({ error: `Unknown Voice Citadel Knight: ${knightIdParam}` });
      return;
    }

    const mood = VOICE_MOOD_PRESETS.find((m) => m.id === knight.moodId) ?? VOICE_MOOD_PRESETS[0];
    const manifestPayload = {
      schema: 'camelot.voice-citadel.local-worker.v1',
      generatedAt: new Date().toISOString(),
      cartridgeSlot: 'SLOT-07 (pillar-voice-citadel)',
      knight,
      mood,
      omniPolicy,
      pipecatPipeline: pipeline,
      jarvisDispatch: jarvis,
      assimilatedRepos: {
        multivoiceRouter: 'https://github.com/Cyberdad247/Multivoice-router',
        zonos3Mini: 'https://github.com/Cyberdad247/RayCodes_ZONOS3-Mini',
        pipecat: 'https://github.com/Cyberdad247/pipecat',
        outspeed: 'https://github.com/Cyberdad247/outspeed',
        jarvis: 'https://github.com/Cyberdad247/Jarvis',
      },
      bootstrapCommands: [
        'python -m venv .venv && source .venv/bin/activate',
        'pip install pipecat-ai outspeed torch torchaudio',
        `# Start local Zonos 3-Mini worker on ${knight.zonos.localWorkerUrl}`,
        `python zonos3_worker.py --knight ${knight.id} --rate ${knight.zonos.speakingRate} --sample-rate ${knight.zonos.sampleRateHz}`,
      ],
    };

    const canonical = JSON.stringify(manifestPayload, null, 2);
    const sha256 = crypto.createHash('sha256').update(canonical).digest('hex');

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="camelot-voice-worker-${knight.id}.json"`,
    );
    res.send(JSON.stringify({ sha256, ...manifestPayload }, null, 2));
  });
}
