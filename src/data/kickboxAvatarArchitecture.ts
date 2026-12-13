import type {
  ArmorAlloyId,
  BioKineticKnightStatus,
  CoreColorId,
  GenesisKnightJsonLd,
  HelmStyleId,
  KickboxArmorArchetypeId,
  KickboxAvatarClass,
} from '../shared/types.ts';

export interface KickboxArmorArchetype {
  id: KickboxArmorArchetypeId;
  title: string;
  shortLabel: string;
  prompt: string;
  color: string;
  sigil: string;
  visor: string;
  armorAlloy: ArmorAlloyId;
  helmStyle: HelmStyleId;
  coreColor: CoreColorId;
  kineticDef: number;
  elementalRes: number;
  weightKg: number;
  enchantment: string;
}

export const KNIGHT_ARMOR_ARCHETYPES: KickboxArmorArchetype[] = [
  {
    id: 'GOTHIC_OBSIDIAN',
    title: 'Gothic Obsidian Plate Armor',
    shortLabel: 'Gothic Obsidian',
    prompt:
      'Full body gothic obsidian knight plate armor with 24k gold engraved filigree, dragonscale pauldrons, articulated fluted cuirass, and spiked battle visor',
    color: '#D4AF37',
    sigil: 'Dragon',
    visor: 'Diamond',
    armorAlloy: 'obsidian-steel',
    helmStyle: 'sovereign',
    coreColor: 'luxora-gold',
    kineticDef: 98,
    elementalRes: 92,
    weightKg: 24,
    enchantment: 'Excalibur Sovereign Aegis',
  },
  {
    id: 'CYBER_ARTHURIAN',
    title: 'Cyber-Arthurian Excalibur Armor',
    shortLabel: 'Cyber-Arthurian',
    prompt:
      'Futuristic high-tech Arthurian knight armor crafted from carbon-titanium nano-composite, neon cyan fiber-optic power conduits, electromagnetic shield cuirass, and glowing holographic coronet helm',
    color: '#00F0FF',
    sigil: 'Sword',
    visor: 'Coronet',
    armorAlloy: 'titanium-slate',
    helmStyle: 'valkyrie',
    coreColor: 'frost-silver',
    kineticDef: 95,
    elementalRes: 99,
    weightKg: 14,
    enchantment: 'Zero-Point Nanofield',
  },
  {
    id: 'SOLAR_PALADIN',
    title: 'Solar High-Paladin Auric Plate',
    shortLabel: 'Solar Paladin',
    prompt:
      'Luminous high-paladin celestial knight armor forged from blessed auric gold, radiant sunburst winged shoulder guards, etched latin sacred oaths, and gleaming crowned bascinet',
    color: '#FBBF24',
    sigil: 'Lion',
    visor: 'Full Helm',
    armorAlloy: 'burnished-gold',
    helmStyle: 'sovereign',
    coreColor: 'luxora-gold',
    kineticDef: 96,
    elementalRes: 98,
    weightKg: 22,
    enchantment: 'Solar Aura Aegis',
  },
  {
    id: 'DAMASCUS_CRUSADER',
    title: 'Damascus Steel Crusader Armor',
    shortLabel: 'Damascus Crusader',
    prompt:
      'Master-forged layered Damascus steel knight plate armor with undulating water-pattern metal grain, royal indigo velvet cape, heavy riveted breastplate, and horned tournament greathelm',
    color: '#818CF8',
    sigil: 'Oak',
    visor: 'Slit',
    armorAlloy: 'titanium-slate',
    helmStyle: 'sentinel',
    coreColor: 'frost-silver',
    kineticDef: 99,
    elementalRes: 88,
    weightKg: 26,
    enchantment: 'Tempered Voidsteel Inscription',
  },
  {
    id: 'SHADOW_TEMPLAR',
    title: 'Shadow Void-Knight Titanium Armor',
    shortLabel: 'Shadow Templar',
    prompt:
      'Matte black titanium stealth knight armor inlaid with glowing ethereal crimson-violet arcane runes, articulated shadow gauntlets, cloaking cowl, and spectral crest sallet visor',
    color: '#C084FC',
    sigil: 'Griffin',
    visor: 'Slit',
    armorAlloy: 'obsidian-steel',
    helmStyle: 'archsage',
    coreColor: 'crimson-guard',
    kineticDef: 94,
    elementalRes: 97,
    weightKg: 16,
    enchantment: 'Shadowstep Runecraft',
  },
  {
    id: 'ROYAL_VALOROUS',
    title: 'Emerald Valorous Sovereign Plate',
    shortLabel: 'Emerald Valorous',
    prompt:
      'Heavy emerald steel chivalric knight plate armor with silver leaf bordering, ceremonial gorget, spiked couters, layered fauld tassets, and eagle crest tilting helm',
    color: '#10B981',
    sigil: 'Crown',
    visor: 'Barbute',
    armorAlloy: 'emerald-plate',
    helmStyle: 'sentinel',
    coreColor: 'emerald-pulse',
    kineticDef: 97,
    elementalRes: 94,
    weightKg: 21,
    enchantment: 'Verdant Sovereignty Ward',
  },
];

export const KNIGHT_ARMOR_KEYWORDS = [
  'armor',
  'plate',
  'cuirass',
  'pauldrons',
  'gauntlet',
  'greaves',
  'helm',
  'knight',
  'mail',
  'chainmail',
  'visor',
  'aegis',
  'hauberk',
  'gorget',
  'sabaton',
  'breastplate',
  'fauld',
  'tassets',
  'vambrace',
  'couter',
  'poleyn',
];

export const QUICK_INJECTOR_TERMS = [
  '+ Fluted Breastplate',
  '+ Articulated Pauldrons',
  '+ 24k Auric Inlay',
  '+ Slit Greathelm',
  '+ Dragonscale Mail',
  '+ Damascus Steel',
  '+ Spiked Sabatons',
  '+ Void Arcane Runes',
];

export interface KickboxAvatarClassMeta {
  id: KickboxAvatarClass;
  name: string;
  codename: string;
  title: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  recommendedArchetype: KickboxArmorArchetypeId;
}

export const KICKBOX_AVATAR_CLASSES: Record<KickboxAvatarClass, KickboxAvatarClassMeta> = {
  Knight_Cyber: {
    id: 'Knight_Cyber',
    name: 'Sir Codex',
    codename: 'SIR_CODEX [CYBER]',
    title: 'Cyber-Knight Sovereign',
    description: 'Kinetic WASM hotpath execution, zero-copy audio loops & zero-trust gates.',
    primaryColor: '#00F0FF',
    secondaryColor: '#FFD700',
    accentColor: '#0088FF',
    recommendedArchetype: 'CYBER_ARTHURIAN',
  },
  Knight_Arcane: {
    id: 'Knight_Arcane',
    name: 'Merlin Ω',
    codename: 'MERLIN_Ω [ARCANE]',
    title: 'High Orchestrator',
    description: 'Topological DAG adjudicator, System-2 reasoning & capability lease signer.',
    primaryColor: '#D946EF',
    secondaryColor: '#A855F7',
    accentColor: '#FFD700',
    recommendedArchetype: 'SHADOW_TEMPLAR',
  },
  Knight_Data: {
    id: 'Knight_Data',
    name: 'Sir Sentinel',
    codename: 'SIR_SENTINEL [DATA]',
    title: 'Gideon Gatekeeper',
    description: 'ChaCha20-Poly1305 vault sentry, cgroups v2 warden & mTLS compliance auditor.',
    primaryColor: '#10B981',
    secondaryColor: '#F59E0B',
    accentColor: '#00F0FF',
    recommendedArchetype: 'ROYAL_VALOROUS',
  },
};

export const BIO_KINETIC_SWARM_KNIGHTS: BioKineticKnightStatus[] = [
  {
    id: 'sir_codex',
    name: 'Sir Codex',
    codename: 'SIR_CODEX',
    role: 'Rust/WASM Zero-Copy Kinetic Hotpath',
    targetRing: 'RING_0_HOTPATH',
    status: 'VERIFIED',
    latencyMs: 14,
    memoryKb: 256,
    evidenceHash: '0x8f2a4c19e317',
    retries: 0,
    accentColor: '#00F0FF',
    recentLog: 'WASM audio loopback buffer verified via wasm32-wasip2.',
  },
  {
    id: 'sir_sentinel',
    name: 'Sir Sentinel',
    codename: 'SIR_SENTINEL',
    role: 'HMAC Capability Leases & Cgroup Warden',
    targetRing: 'RING_0_HOTPATH',
    status: 'VERIFIED',
    latencyMs: 18,
    memoryKb: 512,
    evidenceHash: '0x7b11d942e88a',
    retries: 0,
    accentColor: '#10B981',
    recentLog: 'Cgroups v2 slice verified: 512MB ceiling enforced.',
  },
  {
    id: 'sir_gideon',
    name: 'Sir Gideon',
    codename: 'SIR_GIDEON',
    role: 'Formal SAT Proof & Mathematical Gate',
    targetRing: 'RING_0_HOTPATH',
    status: 'VERIFIED',
    latencyMs: 22,
    memoryKb: 768,
    evidenceHash: '0x4e29bb30cf01',
    retries: 0,
    accentColor: '#A855F7',
    recentLog: 'Gideon Z3 formal proof verified across all DAG nodes.',
  },
  {
    id: 'sir_octavian',
    name: 'Sir Octavian',
    codename: 'SIR_OCTAVIAN',
    role: 'Bare-Metal OpenClaw Actuator',
    targetRing: 'RING_0_HOTPATH',
    status: 'STANDBY',
    latencyMs: 15,
    memoryKb: 1024,
    evidenceHash: '0x00cd419b1109',
    retries: 0,
    accentColor: '#FB923C',
    recentLog: 'Actuator primed for sandboxed bare-metal execution.',
  },
  {
    id: 'anya_omega',
    name: 'Anya Ω',
    codename: 'ANYA_Ω',
    role: 'Chief Orchestration & Sovereign DAG Planner',
    targetRing: 'RING_1_CONTEXT_SYNC',
    status: 'ACTIVE',
    latencyMs: 45,
    memoryKb: 2048,
    evidenceHash: '0x1a83cc994012',
    retries: 0,
    accentColor: '#38BDF8',
    recentLog: 'Coordinating multi-agent parallel knighthood dispatch.',
  },
  {
    id: 'lady_mnemosyne',
    name: 'Lady Mnemosyne',
    codename: 'LADY_MNEMOSYNE',
    role: 'GraphMemory & Context Ingestion Syncer',
    targetRing: 'RING_1_CONTEXT_SYNC',
    status: 'VERIFIED',
    latencyMs: 68,
    memoryKb: 4096,
    evidenceHash: '0x62ef003bca71',
    retries: 0,
    accentColor: '#EC4899',
    recentLog: 'Synchronized CRDT vault state with local persistence.',
  },
  {
    id: 'sir_helio',
    name: 'Sir Helio',
    codename: 'SIR_HELIO',
    role: 'Green Computing & Latency Profiler',
    targetRing: 'RING_1_CONTEXT_SYNC',
    status: 'ACTIVE',
    latencyMs: 38,
    memoryKb: 1536,
    evidenceHash: '0x9901adff7820',
    retries: 0,
    accentColor: '#F59E0B',
    recentLog: 'Audit cycle complete: RSS well beneath 512MB ceiling.',
  },
  {
    id: 'sir_boris',
    name: 'Sir Boris',
    codename: 'SIR_BORIS',
    role: 'UI & CSS Thermodynamic Architect',
    targetRing: 'RING_2_COLD_AUDITS',
    status: 'VERIFIED',
    latencyMs: 110,
    memoryKb: 8192,
    evidenceHash: '0x33dc44a10e82',
    retries: 0,
    accentColor: '#FFD700',
    recentLog: 'Thermodynamic style pass: 0 color/spacing token drift.',
  },
];

export const KBA_GENESIS_KNIGHTS_JSONLD: GenesisKnightJsonLd[] = [
  {
    '@id': 'urn:kickbox-audio:knight:CEO_001',
    knight_id: 'CEO_001',
    name: 'Malik Strategy Vance',
    role: 'KPI Orchestrator',
    division: 'Executive Knights',
    logic_framework: 'LangGraph',
    skill_graph_tier: 'S4_Strategic',
    embedded_proxy: 'tiny_llm_cache_v1',
    escalation_high_priority: 'Ambassador Lakisha',
    drive: "dreams don't come true visions do.",
    responsibilities: [
      'daily KPI synthesis',
      'priority triage',
      'executive decision packet generation',
    ],
    confirmed_controls: [
      'hmac_webhook_validation',
      'tailscale_remote_mcp_guard',
      'local_first_rezero',
    ],
    archetypeId: 'GOTHIC_OBSIDIAN',
    avatarClass: 'Knight_Arcane',
    voicePersonaId: 'arthur',
  },
  {
    '@id': 'urn:kickbox-audio:knight:CAL_001',
    knight_id: 'CAL_001',
    name: 'Iris Timewright',
    role: 'Time Architect',
    division: 'Executive Knights',
    logic_framework: 'Sequential Pipeline',
    skill_graph_tier: 'S3_Contextual',
    embedded_proxy: 'tiny_llm_cache_v1',
    escalation_high_priority: 'Ambassador Lakisha',
    drive: "dreams don't come true visions do.",
    responsibilities: [
      'studio booking calendar arbitration',
      'session conflict detection',
      'executive brief timing',
    ],
    confirmed_controls: [
      'hmac_webhook_validation',
      'tailscale_remote_mcp_guard',
      'local_first_rezero',
    ],
    archetypeId: 'SOLAR_PALADIN',
    avatarClass: 'Knight_Cyber',
    voicePersonaId: 'anya',
  },
  {
    '@id': 'urn:kickbox-audio:knight:MAIL_001',
    knight_id: 'MAIL_001',
    name: 'Noah Inbox',
    role: 'Inbox Warden',
    division: 'Executive Knights',
    logic_framework: 'ReAct Tool-Use',
    skill_graph_tier: 'S3_Contextual',
    embedded_proxy: 'tiny_llm_cache_v1',
    escalation_high_priority: 'Ambassador Lakisha',
    drive: "dreams don't come true visions do.",
    responsibilities: [
      'Hermes ingress triage',
      'priority sender classification',
      'draft response packets',
    ],
    confirmed_controls: [
      'hmac_webhook_validation',
      'tailscale_remote_mcp_guard',
      'local_first_rezero',
    ],
    archetypeId: 'DAMASCUS_CRUSADER',
    avatarClass: 'Knight_Data',
    voicePersonaId: 'heimdall',
  },
  {
    '@id': 'urn:kickbox-audio:knight:PROP_001',
    knight_id: 'PROP_001',
    name: 'Darius Ledgerhold',
    role: 'Asset Manager',
    division: 'Property & Asset Logistics',
    logic_framework: 'Hierarchical Decomp',
    skill_graph_tier: 'S4_Strategic',
    embedded_proxy: 'tiny_llm_cache_v1',
    escalation_high_priority: 'Ambassador Lakisha',
    drive: "dreams don't come true visions do.",
    responsibilities: [
      'studio gear & property ledger',
      'depreciation & asset verification',
      'tenant facility readiness',
    ],
    confirmed_controls: [
      'hmac_webhook_validation',
      'tailscale_remote_mcp_guard',
      'local_first_rezero',
    ],
    archetypeId: 'ROYAL_VALOROUS',
    avatarClass: 'Knight_Data',
    voicePersonaId: 'arthur',
  },
  {
    '@id': 'urn:kickbox-audio:knight:MAINT_001',
    knight_id: 'MAINT_001',
    name: 'Reese Repair',
    role: 'Repair Lead',
    division: 'Property & Asset Logistics',
    logic_framework: 'ReAct',
    skill_graph_tier: 'S3_Contextual',
    embedded_proxy: 'tiny_llm_cache_v1',
    escalation_high_priority: 'Ambassador Lakisha',
    drive: "dreams don't come true visions do.",
    responsibilities: [
      'hardware fault dispatch',
      'acoustic room calibration queue',
      'preventative maintenance logs',
    ],
    confirmed_controls: [
      'hmac_webhook_validation',
      'tailscale_remote_mcp_guard',
      'local_first_rezero',
    ],
    archetypeId: 'DAMASCUS_CRUSADER',
    avatarClass: 'Knight_Cyber',
    voicePersonaId: 'heimdall',
  },
  {
    '@id': 'urn:kickbox-audio:knight:RENT_001',
    knight_id: 'RENT_001',
    name: 'Mara Balance',
    role: 'Payment Auditor',
    division: 'Property & Asset Logistics',
    logic_framework: 'LangGraph',
    skill_graph_tier: 'S4_Strategic',
    embedded_proxy: 'tiny_llm_cache_v1',
    escalation_high_priority: 'Ambassador Lakisha',
    drive: "dreams don't come true visions do.",
    responsibilities: [
      'lease settlement reconciliation',
      'overdue balance alerts',
      'receipt digest verification',
    ],
    confirmed_controls: [
      'hmac_webhook_validation',
      'tailscale_remote_mcp_guard',
      'local_first_rezero',
    ],
    archetypeId: 'SOLAR_PALADIN',
    avatarClass: 'Knight_Data',
    voicePersonaId: 'anya',
  },
  {
    '@id': 'urn:kickbox-audio:knight:STREAM_001',
    knight_id: 'STREAM_001',
    name: 'Talon Stream',
    role: 'Streaming Tech',
    division: 'Streaming & Customer Ops',
    logic_framework: 'Conversational Core',
    skill_graph_tier: 'S3_Contextual',
    embedded_proxy: 'tiny_llm_cache_v1',
    escalation_high_priority: 'Ambassador Lakisha',
    drive: "dreams don't come true visions do.",
    responsibilities: [
      'broadcast mastering telemetry',
      'LUFS & bitrate SLA watch',
      'live session continuity',
    ],
    confirmed_controls: [
      'hmac_webhook_validation',
      'tailscale_remote_mcp_guard',
      'local_first_rezero',
    ],
    archetypeId: 'CYBER_ARTHURIAN',
    avatarClass: 'Knight_Cyber',
    voicePersonaId: 'merlin',
  },
  {
    '@id': 'urn:kickbox-audio:knight:BILL_001',
    knight_id: 'BILL_001',
    name: 'Silas Recurring',
    role: 'Subscription Lead',
    division: 'Streaming & Customer Ops',
    logic_framework: 'Sequential Pipeline',
    skill_graph_tier: 'S3_Contextual',
    embedded_proxy: 'tiny_llm_cache_v1',
    escalation_high_priority: 'Ambassador Lakisha',
    drive: "dreams don't come true visions do.",
    responsibilities: [
      'recurring subscription audits',
      'retainer invoice scheduling',
      'churn prevention escalation',
    ],
    confirmed_controls: [
      'hmac_webhook_validation',
      'tailscale_remote_mcp_guard',
      'local_first_rezero',
    ],
    archetypeId: 'GOTHIC_OBSIDIAN',
    avatarClass: 'Knight_Data',
    voicePersonaId: 'heimdall',
  },
  {
    '@id': 'urn:kickbox-audio:knight:COFFEE_001',
    knight_id: 'COFFEE_001',
    name: 'Asha Roast',
    role: 'Coffee Logistics',
    division: 'Streaming & Customer Ops',
    logic_framework: 'Predictive Manifold',
    skill_graph_tier: 'S4_Strategic',
    embedded_proxy: 'tiny_llm_cache_v1',
    escalation_high_priority: 'Ambassador Lakisha',
    drive: "dreams don't come true visions do.",
    responsibilities: [
      'hospitality inventory forecasting',
      'studio roast replenishment',
      'vendor shipment tracking',
    ],
    confirmed_controls: [
      'hmac_webhook_validation',
      'tailscale_remote_mcp_guard',
      'local_first_rezero',
    ],
    archetypeId: 'ROYAL_VALOROUS',
    avatarClass: 'Knight_Arcane',
    voicePersonaId: 'anya',
  },
  {
    '@id': 'urn:kickbox-audio:knight:GROWTH_001',
    knight_id: 'GROWTH_001',
    name: 'Zion Scout',
    role: 'Synergy Scout',
    division: 'Executive Knights',
    logic_framework: 'Tree of Thoughts',
    skill_graph_tier: 'S4_Strategic',
    embedded_proxy: 'tiny_llm_cache_v1',
    escalation_high_priority: 'Ambassador Lakisha',
    drive: "dreams don't come true visions do.",
    responsibilities: [
      'artist & brand partnership scouting',
      'campaign opportunity trees',
      'executive expansion briefs',
    ],
    confirmed_controls: [
      'hmac_webhook_validation',
      'tailscale_remote_mcp_guard',
      'local_first_rezero',
    ],
    archetypeId: 'SHADOW_TEMPLAR',
    avatarClass: 'Knight_Arcane',
    voicePersonaId: 'merlin',
  },
];

export function isStrictKnightArmorPrompt(text: string): boolean {
  const lower = text.toLowerCase();
  return KNIGHT_ARMOR_KEYWORDS.some((kw) => lower.includes(kw));
}

export function computeForgeProvenanceHash(seed: string): string {
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex = ((h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0')).toUpperCase();
  return `0xKBA_${hex.slice(0, 12)}`;
}

// ── Procedural Web Audio Forge Acoustics (Assimilated from Kickbox-audio Forge.tsx) ──
let sharedForgeAudioCtx: AudioContext | null = null;

function getForgeAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedForgeAudioCtx) {
    sharedForgeAudioCtx = new AudioCtx();
  }
  if (sharedForgeAudioCtx.state === 'suspended') {
    void sharedForgeAudioCtx.resume().catch(() => {});
  }
  return sharedForgeAudioCtx;
}

export function playForgeAcoustic(
  freq = 520,
  duration = 0.22,
  type: OscillatorType = 'triangle',
): void {
  try {
    const ctx = getForgeAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + duration);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  } catch {
    // Audio playback optional when user gesture not yet granted
  }
}

export function playAnvilStrike(pitch = 980): void {
  try {
    const ctx = getForgeAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const bellOsc = ctx.createOscillator();
    const bellGain = ctx.createGain();
    bellOsc.type = 'sine';
    bellOsc.frequency.setValueAtTime(pitch, now);
    bellOsc.frequency.exponentialRampToValueAtTime(pitch * 2.14, now + 0.08);
    bellGain.gain.setValueAtTime(0.14, now);
    bellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    bellOsc.connect(bellGain);
    bellGain.connect(ctx.destination);
    bellOsc.start(now);
    bellOsc.stop(now + 0.24);

    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(130, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(45, now + 0.16);
    bodyGain.gain.setValueAtTime(0.18, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.18);
  } catch {
    // ignore
  }
}

export function playQuenchingHiss(): void {
  try {
    const ctx = getForgeAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.42);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2800, now);
    filter.frequency.exponentialRampToValueAtTime(650, now + 0.4);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  } catch {
    // ignore
  }
}

export function playForgingFanfare(): void {
  try {
    const ctx = getForgeAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      gain.gain.setValueAtTime(0.06, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.6);
    });
  } catch {
    // ignore
  }
}
