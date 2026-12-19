export type MissionState =
  | 'Draft'
  | 'Classified'
  | 'Preflight'
  | 'LeaseIssued'
  | 'Running'
  | 'Verifying'
  | 'Completed'
  | 'Denied'
  | 'Revoked';

export type ExperienceTruthState =
  | 'simulated'
  | 'proposal'
  | 'pending_approval'
  | 'leased_running'
  | 'verification_pending'
  | 'receipted_completion'
  | 'denied_revoked';

export type RiskTier = 'L0' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5';

export type BifrostRealmStatus = 'live' | 'simulated' | 'unprobed' | 'degraded' | 'quarantined';

export type PriorityLane = 'P0' | 'P1' | 'P2' | 'P3' | 'P4';

export type KnightDivision =
  | 'Authority Chain'
  | 'Executive Knights'
  | 'Streaming & Customer Ops'
  | 'Property & Asset Logistics'
  | 'Core Engineering Vanguard';

export interface SwarmKnight {
  id: string;
  name: string;
  role: string;
  division: KnightDivision;
  layer: string;
  model: string;
  status: 'Active' | 'Standby' | 'Verifying' | 'Simulated';
  description: string;
  capabilities: string[];
  coords: { x: number; y: number; ring: number };
}

export interface MissionProposal {
  id: string;
  title: string;
  intent: string;
  tenant: string;
  workspace: string;
  cartridge: string;
  targetKnight: string;
  riskTier: RiskTier;
  state: MissionState;
  truthState: ExperienceTruthState;
  manifestDigest: string;
  leaseId: string | null;
  leaseExpiresAt: string | null;
  vfsPath: string;
  vfsPreflight: 'Pending' | 'Passed' | 'Denied';
  gideonVerdict: 'Pending' | 'Verified' | 'Rejected';
  receiptHash: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BifrostRealm {
  id: string;
  name: string;
  owner: 'Sir Hermes' | 'Sir Heimdall';
  endpoint: string;
  role: string;
  status: BifrostRealmStatus;
  transport: string;
  lastCheckedAt: string | null;
  quarantined: boolean;
  lane: PriorityLane;
  note: string;
}

export interface BifrostRoute {
  id: string;
  source: string;
  gate: string;
  destination: string;
  lane: PriorityLane;
  enabled: boolean;
  requiresApproval: boolean;
  lastEventId: string;
}

export interface KbaAudioEnvelope {
  id: string;
  tenant: string;
  clientLabel: string;
  streamType:
    | 'Inbound Mastering'
    | 'Broadcast Mix'
    | 'Live Session'
    | 'Voice Synthesis'
    | 'Voice Transcript';
  assignedKnight: string;
  envelopeDigest: string;
  verificationState: 'Simulated' | 'Pending Approval' | 'Verified' | 'Quarantined';
  durationLabel: string;
  receivedAt: string;
  hitlStage?: 'PENDING_BENCHMARK' | 'AWAITING_EXCALIBUR' | 'APPROVED_SEALED';
  benchmarkLufs?: string;
  transcript?: string | null;
}

export interface MemoryNode {
  id: string;
  namespace: string;
  title: string;
  content: string;
  tags: string[];
  timestamp: string;
}

export interface NotebookEntry {
  id: string;
  name: string;
  description: string;
  sourcesCount: number;
  updatedAt: string;
}

export interface ReceiptLedgerEntry {
  id: string;
  sequence: number;
  timestamp: string;
  tenant: string;
  actor: string;
  action: string;
  path: string;
  status: 'SUCCESS' | 'FAILURE';
  durationMs: number;
  summary: string;
  prevHash: string;
  payloadHash: string;
  receiptHash: string;
}

export interface ContextPacket {
  id: string;
  sourceMind: 'NotebookLM' | 'Open-Notebooks';
  trustClass: 'external_provider_evidence' | 'sovereign_local';
  authority: boolean;
  epoch: number;
  title: string;
  summary: string;
  notebookRef: string;
  syncState: 'Synced' | 'Pending Fencing' | 'Promoted' | 'Fenced / Rejected';
  digest: string;
  updatedAt: string;
}

export type SearchScope = 'all' | 'canonical' | 'cloudbrain' | 'memcastle';

export interface TwinBrainState {
  authorityEpoch: number;
  canonicalSourceUrl: string;
  canonicalVersion: string;
  conformedBaseline: string;
  canonicalArchitecture: string;
  lastReconciledAt: string;
  mind1NotebookLM: {
    name: string;
    provider: string;
    version: string;
    cloudbrainUuid: string;
    trustClass: 'external_provider_evidence';
    authority: false;
    status: 'Simulated' | 'Synced';
  };
  mind2OpenNotebooks: {
    name: string;
    storageEngine: string;
    trustClass: 'sovereign_local';
    authority: 'Sentinel-Gated';
    notebookCount: number;
    capsuleCount: number;
  };
  htmxCheckpoints: {
    ariaLivePolite: boolean;
    zeroClientStateBloat: boolean;
    semanticHtmlFragments: boolean;
    tokenPaletteAligned: boolean;
    webMcpManifestExposed: boolean;
    wgslComputeShaderReady: boolean;
  };
}

export interface CanonicalDocSummary {
  slug: string;
  docId: string;
  title: string;
  strand: string;
  reference: string;
  vclHash: string;
}

export type NodeStatus = 'ACTIVE' | 'online' | 'syncing' | 'isolated' | 'offline';

export interface NodeRecord {
  id: string;
  name: string;
  role: string;
  status: NodeStatus;
  ip: string;
  load: number;
  lastSeen: string;
  coordinates?: { x: number; y: number };
}

export type CartridgeKind = 'pillar' | 'enterprise';

export type WorldTreeLevelId = 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6' | 'L7';

export type CartridgeId =
  | 'pillar-icm'
  | 'pillar-portfolio'
  | 'pillar-knights'
  | 'pillar-excalibur'
  | 'pillar-compute'
  | 'pillar-vault'
  | 'pillar-voice-citadel'
  | 'pillar-empire'
  | 'pillar-knight-carousel'
  | 'pillar-watchtower'
  | 'pillar-google-drive'
  | 'excalibur-ecc'
  | 'ecosystem-pwa'
  | 'cloudbrain-twin'
  | 'kba-executive'
  | 'digital-factory'
  | '1vizion-rcrds'
  | 'agent-video-toolkit'
  | `cart-skill-${string}`;

export interface CartridgeMetadata {
  id: CartridgeId;
  code: string;
  name: string;
  enterprise: string;
  tagline: string;
  category: string;
  kind?: CartridgeKind;
  pillarId?: string;
  slotCode?: string;
  pinned?: boolean;
  views?: WorkspaceSectionId[];
  worldTreeLevel?: WorldTreeLevelId;
  riskTier: RiskTier;
  status: 'LOCKED' | 'UNLOCKED' | 'ACTIVE';
  version: string;
  ramFootprintMb: number;
  description: string;
  capabilities: string[];
  targetView?: WorkspaceSectionId;
}

export interface GuildContract {
  id: string;
  title: string;
  sponsor: string;
  payout: string;
  difficulty: 'Sovereign' | 'Knight-Tier' | 'Arch-Sage';
  timeEstimate: string;
  status: 'OPEN' | 'CLAIMED' | 'SEALED';
  assignedKnight: string;
  dagSteps: string[];
  receiptHash: string | null;
}

export interface SovereignAuthSummary {
  manifestId: string;
  challengePhrase: string;
  activeSessionCount: number;
  stepUpRequiredTiers: RiskTier[];
  ttlSeconds: number;
}

export interface SovereignClientSession {
  leaseId: string;
  operator: string;
  device: string;
  authenticatedAt: number;
  expiresAt: number;
  allowedCartridges: string[];
  biometrics: {
    faceVectorHash: string;
    voiceprintHash: string;
    qrSignature: string;
  };
}

export interface AuthorityEpochCertificate {
  schemaVersion: 'authority-epoch/1';
  certificateId: string;
  epoch: number;
  activeBrain: 'open-notebook' | 'notebooklm';
  previousBrain: 'open-notebook' | 'notebooklm' | null;
  promotionMode: 'BOOTSTRAP' | 'PLANNED' | 'FAILOVER';
  promotedAt: string;
  reason: string;
  receiptHeadSequence: number;
  stateDigest: string;
  signerPublicKey: string;
  signature: string;
}

export interface ShadowEffect {
  id: string;
  kind: 'vfs_diff' | 'wasm_pill' | 'policy_probe' | 'net_egress';
  summary: string;
  riskTier: RiskTier;
  status: 'PENDING' | 'APPROVED' | 'DENIED';
  manifestDigest: string;
  decidedBy: string | null;
  decidedAt: string | null;
}

export interface ShadowSession {
  id: string;
  title: string;
  tenant: string;
  sandboxEngine: 'Firecracker MicroVM (Simulated)' | 'Wasmtime WASI Pill';
  allowR6: false;
  status: 'ACTIVE' | 'SEALED';
  createdAt: string;
  sealedAt: string | null;
  effects: ShadowEffect[];
}

export interface VpsHubAspect {
  id: string;
  name: string;
  subsystem: string;
  enabled: boolean;
  ports: number[];
  healthEndpoint: string;
  systemdUnit: string;
  description: string;
  status: 'HEALTHY' | 'STANDBY' | 'SIMULATED';
}

export interface IntegrationCrystalEntry {
  id: string;
  repository: string;
  sourceRole: string;
  hubDisposition: string;
  authority: 'none';
  requirements: string[];
}

export type InferenceRouterId =
  | 'omni-router'
  | '9router'
  | 'bit-router'
  | 'atlas-inference';

export type InferenceRouterStrategy =
  | 'priority'
  | 'round-robin'
  | 'context-optimized'
  | 'p2c'
  | 'context-relay';

export type InferenceRouterStatus = 'unprobed' | 'live' | 'unreachable' | 'quarantined';

export interface InferenceRouterNode {
  id: InferenceRouterId;
  name: string;
  role: string;
  protocol: string;
  endpoint: string;
  healthPath: string;
  status: InferenceRouterStatus;
  enabled: boolean;
  quarantined: boolean;
  priority: number;
  latencyMs: number | null;
  lastCheckedAt: string | null;
  lastError: string | null;
  capabilities: string[];
  assignedKnight: string;
}

export interface InferenceDispatchAttempt {
  routerId: InferenceRouterId;
  endpoint: string;
  outcome: 'live_ok' | 'unreachable' | 'quarantined' | 'disabled' | 'http_error';
  latencyMs: number;
  detail: string;
}

export interface InferenceDispatchResult {
  id: string;
  timestamp: string;
  strategy: InferenceRouterStrategy;
  promptPreview: string;
  attemptedRouters: InferenceDispatchAttempt[];
  selectedRouterId: InferenceRouterId | null;
  mode: 'live_upstream' | 'governed_fallback';
  envelopeLane: string;
  envelopeSignature: string;
  receiptHash: string;
  responseSummary: string;
}

export interface InferenceRoutingState {
  strategy: InferenceRouterStrategy;
  zeroDowntimeFailover: boolean;
  cooldownSeconds: number;
  routers: InferenceRouterNode[];
  recentDispatches: InferenceDispatchResult[];
}

export type VoicePersonaId = 'merlin' | 'arthur' | 'anya' | 'heimdall';

export interface VoicePersonaProfile {
  id: VoicePersonaId;
  name: string;
  title: string;
  division: string;
  voiceName: 'Fenrir' | 'Charon' | 'Kore' | 'Puck';
  styleDirection: string;
  tagline: string;
  capabilities: string[];
}

export interface MerlinDagNode {
  id: string;
  title: string;
  description: string;
  assignedKnight: string;
  riskTier: RiskTier;
  dependsOn: string[];
  status: 'COMPILED' | 'PROMOTED';
  promotedMissionId: string | null;
}

export interface MerlinDagRun {
  id: string;
  intent: string;
  summary: string;
  model: string;
  createdAt: string;
  nodes: MerlinDagNode[];
  receiptHash: string;
}

export interface VoiceSynthesisLog {
  id: string;
  mode: 'single' | 'dialogue';
  speakers: string[];
  model: string;
  scriptPreview: string;
  createdAt: string;
  receiptHash: string;
}

export interface ContractHarnessCheck {
  id: string;
  name: string;
  contractRef: string;
  status: 'PASS' | 'FAIL';
  durationMs: number;
  evidence: string;
}

export interface ContractHarnessReport {
  runId: string;
  ranAt: string;
  baseline: string;
  passed: number;
  total: number;
  checks: ContractHarnessCheck[];
}

export interface SovereignCliEntry {
  id: string;
  command: string;
  actor: string;
  timestamp: string;
  ok: boolean;
  output: string;
  receiptHash: string;
}

export interface HypervisorMetrics {
  rssMb: number;
  heapUsedMb: number;
  heapTotalMb: number;
  ramCeilingMb: number;
  uptimeSec: number;
  ouroborosMode: string;
  bitnetState: string;
  activeMicroVmSessions: number;
}

export interface KbaNanobotTask {
  id: string;
  tenant: string;
  agent: string;
  objective: string;
  riskTier: RiskTier;
  status: 'QUEUED' | 'VERIFIED' | 'SEALED';
  envelopeId: string | null;
  receiptHash: string | null;
  updatedAt: string;
}

export type WorkspaceSectionId =
  | 'icm'
  | 'empire'
  | 'knights'
  | 'watchtower'
  | 'drive'
  | 'portfolio'
  | 'forge'
  | 'media'
  | 'agent-video'
  | 'citadel3d'
  | 'shell'
  | 'worldtree'
  | 'voice'
  | 'excalibur'
  | 'bifrost'
  | 'vps'
  | 'vault'
  | 'kba'
  | 'cloudbrain'
  | 'intelligence';

export type ArmorAlloyId =
  | 'obsidian-steel'
  | 'burnished-gold'
  | 'titanium-slate'
  | 'emerald-plate';

export type HelmStyleId = 'sovereign' | 'sentinel' | 'archsage' | 'valkyrie';

export type CoreColorId = 'luxora-gold' | 'emerald-pulse' | 'crimson-guard' | 'frost-silver';

export type HardwarePresetId =
  | 'sovereign-desktop'
  | 's26-ultra-mobile'
  | 'bare-metal-edge'
  | 'kickbox-studio';

export type AccentThemeId = 'obsidian-gold' | 'spire-emerald' | 'basalt-platinum';

export type KickboxAvatarClass = 'Knight_Cyber' | 'Knight_Arcane' | 'Knight_Data';

export type KickboxAvatarState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type KickboxArmorArchetypeId =
  | 'GOTHIC_OBSIDIAN'
  | 'CYBER_ARTHURIAN'
  | 'SOLAR_PALADIN'
  | 'DAMASCUS_CRUSADER'
  | 'SHADOW_TEMPLAR'
  | 'ROYAL_VALOROUS';

export type KickboxForgePhase =
  | 'IDLE'
  | 'CRUCIBLE_IGNITION'
  | 'HAMMER_TEMPERING'
  | 'RUNIC_QUENCHING'
  | 'CRYSTALLIZATION';

export interface ForgedKnightArmor {
  id: string;
  archetypeId: KickboxArmorArchetypeId;
  title: string;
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
  hash: string;
  createdAt: string;
}

export type BioKineticRing =
  | 'RING_0_HOTPATH'
  | 'RING_1_CONTEXT_SYNC'
  | 'RING_2_COLD_AUDITS';

export interface BioKineticKnightStatus {
  id: string;
  name: string;
  codename: string;
  role: string;
  targetRing: BioKineticRing;
  status: 'VERIFIED' | 'ACTIVE' | 'LOOP_PROMPTING' | 'IDLE' | 'STANDBY';
  latencyMs: number;
  memoryKb: number;
  evidenceHash: string;
  retries: number;
  accentColor: string;
  recentLog: string;
}

export interface GenesisKnightJsonLd {
  '@id': string;
  knight_id: string;
  name: string;
  role: string;
  division: KnightDivision;
  logic_framework: string;
  skill_graph_tier: string;
  embedded_proxy: string;
  escalation_high_priority: string;
  drive: string;
  responsibilities: string[];
  confirmed_controls: string[];
  archetypeId: KickboxArmorArchetypeId;
  avatarClass: KickboxAvatarClass;
  voicePersonaId: VoicePersonaId;
}

export interface AvatarKnightSpec {
  name: string;
  callsign: string;
  division: KnightDivision;
  voicePersonaId: VoicePersonaId;
  armorAlloy: ArmorAlloyId;
  helmStyle: HelmStyleId;
  coreColor: CoreColorId;
  auraIntensity: number;
  emblemCode: string;
  /** Optional Kickbox Audio Avatar Knight extensions */
  archetypeId?: KickboxArmorArchetypeId;
  avatarClass?: KickboxAvatarClass;
  sigil?: string;
  visor?: string;
  kineticDef?: number;
  elementalRes?: number;
  weightKg?: number;
  enchantment?: string;
  provenanceHash?: string;
}

export interface NodeShellConfig {
  profileId: string;
  ownerName: string;
  nodeLabel: string;
  hardwarePreset: HardwarePresetId;
  accentTheme: AccentThemeId;
  enabledSections: WorkspaceSectionId[];
  compactHud: boolean;
  avatar: AvatarKnightSpec;
  updatedAt: string;
}

export interface HardwarePresetDefinition {
  id: HardwarePresetId;
  name: string;
  targetHardware: string;
  ramBudgetMb: number;
  compactHud: boolean;
  summary: string;
  recommendedSections: WorkspaceSectionId[];
}

export interface SignedNodePassport {
  schemaVersion: 'node-passport/1';
  passportId: string;
  issuedAt: string;
  authorityEpoch: number;
  targetHardwareHint: string;
  shellConfig: NodeShellConfig;
  payloadHash: string;
  signerPublicKey: string;
  signature: string;
  qrSvg: string;
  deepLinkPath: string;
  claimedDevices: string[];
}

export interface HardwareScanReport {
  scanId: string;
  scannedAt: string;
  deviceLabel: string;
  client: {
    cpuCores: number;
    deviceMemoryGb: number | null;
    platform: string;
    viewportClass: 'Desktop' | 'Tablet' | 'Mobile';
    pwaStandalone: boolean;
    online: boolean;
    webglRenderer: string;
    softwareWebgl: boolean;
  };
  server: {
    hubName: string;
    rssMb: number;
    ramCeilingMb: number;
    ouroborosMode: string;
    harnessPassed: number;
    harnessTotal: number;
    connectedNodes: number;
  };
  recommendedPreset: HardwarePresetId;
  receiptHash: string;
}

export type CognitoAgentRole =
  | 'Strategos'
  | 'Lexica'
  | 'Visio'
  | 'Optimus'
  | 'Connecta'
  | 'Crawler'
  | 'Fixer'
  | 'Insight'
  | 'Converse'
  | 'Sentinel'
  | 'NexusLink';

export interface ForgeAgentRecord {
  id: string;
  name: string;
  role: CognitoAgentRole;
  description: string;
  status: 'Active' | 'Draft' | 'Inactive';
  model: string;
  autonomyLevel: 'Supervised' | 'Bounded' | 'Autonomous-HITL';
  hitlReviewPoints: string[];
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  createdAt: string;
  lastTestedAt: string | null;
  lastTestSummary: string | null;
}

export interface ForgeContentItem {
  id: string;
  title: string;
  contentType: 'Blog Post' | 'Email' | 'Social Post' | 'Campaign Brief';
  status: 'Draft' | 'Review' | 'Approved' | 'Rejected';
  assignedAgent: CognitoAgentRole;
  brief: string;
  body: string;
  updatedAt: string;
  receiptHash: string | null;
}

export interface ForgeSynapseNode {
  id: string;
  kind: 'agent' | 'symbolect';
  label: string;
  subtitle: string;
  x: number;
  y: number;
}

export interface ForgeSynapseEdge {
  id: string;
  from: string;
  to: string;
  condition?: string;
}

export interface ForgeDataSource {
  id: string;
  name: string;
  provider: string;
  accountId: string;
  status: 'Connected' | 'Disconnected';
  lastSyncedAt: string | null;
  recordsSynced: number;
}

export interface ForgeOculusReview {
  id: string;
  title: string;
  agentRole: CognitoAgentRole;
  priority: 'High' | 'Medium' | 'Low';
  summary: string;
  draftExcerpt: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Escalated';
  createdAt: string;
  promotedMissionId: string | null;
  receiptHash: string | null;
}

export interface MerlinForgeState {
  globalAutonomy: 'Supervised' | 'Bounded' | 'Autonomous-HITL';
  agents: ForgeAgentRecord[];
  contentItems: ForgeContentItem[];
  synapseNodes: ForgeSynapseNode[];
  synapseEdges: ForgeSynapseEdge[];
  dataSources: ForgeDataSource[];
  oculusReviews: ForgeOculusReview[];
}

export type PortfolioProjectStatus = 'Active' | 'Draft' | 'Archived';

export interface PortfolioProject {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  description: string;
  imageUrl: string;
  galleryImages: string[];
  tags: string[];
  status: PortfolioProjectStatus;
  client: string;
  metrics: string;
  liveUrl: string;
  featured: boolean;
  updatedAt: string;
}

export interface PortfolioSkill {
  id: string;
  name: string;
  category: 'Architecture' | 'Frontend & 3D' | 'AI & Governance' | 'Design & Brand';
  proficiency: number;
  detail: string;
}

export interface PortfolioExperience {
  id: string;
  period: string;
  role: string;
  organization: string;
  location: string;
  summary: string;
  highlights: string[];
}

export interface PortfolioEducation {
  id: string;
  period: string;
  degree: string;
  institution: string;
  detail: string;
}

export interface PortfolioCertification {
  id: string;
  year: string;
  title: string;
  issuer: string;
  credentialId: string;
}

export interface PortfolioJourneyMilestone {
  id: string;
  year: string;
  label: string;
  caption: string;
}

export interface PortfolioSocialLink {
  id: string;
  platform: 'LinkedIn' | 'GitHub' | 'X / Twitter' | 'Instagram' | 'Dribbble' | 'YouTube' | 'Website';
  handle: string;
  url: string;
  visible: boolean;
}

export type PortfolioPaymentProvider = 'Stripe' | 'PayPal';
export type PortfolioPaymentStatus = 'Success' | 'Pending' | 'Failed';

export interface PortfolioPayment {
  id: string;
  invoiceCode: string;
  clientName: string;
  clientEmail: string;
  projectTitle: string;
  provider: PortfolioPaymentProvider;
  amountUsd: number;
  status: PortfolioPaymentStatus;
  createdAt: string;
  settledAt: string | null;
  receiptHash: string | null;
}

export type PortfolioLeadStatus = 'New' | 'Qualified' | 'Contacted' | 'Converted';

export interface PortfolioLead {
  id: string;
  name: string;
  email: string;
  company: string;
  budget: string;
  serviceFocus: string;
  message: string;
  status: PortfolioLeadStatus;
  source: 'Public Contact Form' | 'Enterprise Referral' | 'SSI Widget';
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioAnalyticsPoint {
  month: string;
  visitors: number;
  revenueUsd: number;
  leads: number;
}

export interface PortfolioActivityItem {
  id: string;
  category: 'Project' | 'Payment' | 'Lead' | 'SSI' | 'Profile';
  title: string;
  detail: string;
  timestamp: string;
  actor: string;
}

export type HeroVisualMode = 'crystal-cube' | 'sovereign-knight';

export interface PortfolioProfile {
  brandName: string;
  architectName: string;
  roleTitle: string;
  tagline: string;
  storyHeadline: string;
  bio: string;
  location: string;
  availabilityLabel: string;
  contactEmail: string;
  contactPhone: string;
  portraitUrl: string;
  heroVisualMode: HeroVisualMode;
  metrics: Array<{ label: string; value: string; note: string }>;
  journeyMilestones: PortfolioJourneyMilestone[];
}

export interface PortfolioCmsState {
  profile: PortfolioProfile;
  categories: string[];
  skills: PortfolioSkill[];
  experience: PortfolioExperience[];
  education: PortfolioEducation[];
  certifications: PortfolioCertification[];
  socialLinks: PortfolioSocialLink[];
  projects: PortfolioProject[];
  payments: PortfolioPayment[];
  leads: PortfolioLead[];
  analytics: PortfolioAnalyticsPoint[];
  recentActivity: PortfolioActivityItem[];
  syncedTenantProfile?: {
    tenantId: string;
    tenantName: string;
    organization: string;
    tailnetDomain: string;
    eeProfile: ExpressionEngineTenantProfile;
    syncedAt: string;
  } | null;
}

export type ColabGpuTierId = 't4' | 'l4' | 'a100' | 'h100';
export type ColabPlanTierId = 'ai-pro' | 'ai-ultra' | 'payg' | 'gcp-credits';
export type ColabAgentClientId =
  | 'gemini-cli'
  | 'antigravity'
  | 'claude-code'
  | 'codex'
  | 'cursor'
  | 'windsurf'
  | 'camelot-harness';
export type ColabWorkloadKind = 'monte-carlo' | 'ollama' | 'comfyui' | 'blender-mcp';

export interface ColabGpuSpec {
  id: ColabGpuTierId;
  name: string;
  vramGb: number;
  architecture: string;
  computeUnitsPerHour: number;
  runpodHourlyUsd: number;
  colabEffectiveUsdPerHr: number;
  recommendedFor: string;
  cudaVersion: string;
}

export interface ColabPlanSpec {
  id: ColabPlanTierId;
  name: string;
  monthlyUsd: number;
  includedComputeUnits: number;
  bonusNote: string;
}

export interface ColabSessionState {
  status: 'CONNECTED' | 'IDLE_PAUSED' | 'DISCONNECTED';
  sessionId: string;
  gpuTier: ColabGpuTierId;
  vramUsedGb: number;
  vramTotalGb: number;
  gpuUtilizationPct: number;
  temperatureC: number;
  tunnelUrl: string;
  mcpProtocol: 'notifications/tools/list_changed';
  connectedClient: ColabAgentClientId;
  autoDisconnectIdleMin: number;
  autoDisconnectEnabled: boolean;
  startedAt: string;
  lastProbeAt: string;
  ollamaEndpointActive: boolean;
  ollamaActiveModel: string | null;
  ollamaRegisteredInBifrost: boolean;
}

export interface ColabWorkloadRun {
  id: string;
  kind: ColabWorkloadKind;
  title: string;
  gpuTier: ColabGpuTierId;
  status: 'COMPLETED' | 'RUNNING';
  startedAt: string;
  durationSec: number;
  computeUnitsSpent: number;
  estimatedLocalCpuTime: string;
  speedupLabel: string;
  summary: string;
  metrics: Array<{ label: string; value: string }>;
  receiptHash: string | null;
}

export interface ColabMcpState {
  sourceVideo: {
    id: string;
    url: string;
    title: string;
    author: string;
    repoUrl: string;
  };
  activePlan: ColabPlanTierId;
  computeUnitsRemaining: number;
  computeUnitsMonthlyAllowance: number;
  computeUnitsSpentSession: number;
  gcpCreditsRemainingUsd: number;
  localHostSpec: string;
  gpuSpecs: ColabGpuSpec[];
  planSpecs: ColabPlanSpec[];
  session: ColabSessionState;
  workloadHistory: ColabWorkloadRun[];
}

export type IcmRole = 'catalog' | 'contract' | 'factory' | 'product' | 'dead';
export type IcmPrimitive = 'catalog' | 'sequence' | 'shelf' | 'template' | 'tool';
export type IcmFormId =
  | 'pipeline'
  | 'record-library'
  | 'knowledge-bundle'
  | 'context-map'
  | 'system-map';
export type IcmCheckStatus = 'pending' | 'pass' | 'fail';
export type IcmCheckType = 'human' | 'excalibur-bio-auth' | 'script';

export interface IcmFileNode {
  path: string;
  title: string;
  folder: string;
  role: IcmRole;
  primitive: IcmPrimitive;
  content: string;
  lineCount: number;
  tokenEstimate: number;
  linkedPaths: string[];
  updatedAt: string;
}

export interface IcmStageRecord {
  id: string;
  order: number;
  slug: string;
  title: string;
  oneJob: string;
  folderPath: string;
  contractPath: string;
  outputPath: string;
  checkPath: string;
  checkType: IcmCheckType;
  excaliburRequired: boolean;
  checkStatus: IcmCheckStatus;
  checkReason: string;
  checkedBy: string | null;
  checkedAt: string | null;
  tokenBudgetEstimate: number;
}

export interface IcmRestructureItem {
  id: string;
  legacyArea: string;
  targetPillar: string;
  targetPath: string;
  role: IcmRole;
  referrers: string[];
  note: string;
  status: 'proposed' | 'approved' | 'archived';
}

export interface IcmWalkTestCheck {
  id: string;
  invariantNumber: number;
  name: string;
  status: 'pass' | 'fail' | 'warn';
  detail: string;
  targetPath: string | null;
}

export interface IcmWalkTestReport {
  runId: string;
  ranAt: string;
  passed: number;
  total: number;
  allPassed: boolean;
  brokenLinks: Array<{ sourcePath: string; targetRef: string }>;
  maxStageTokens: number;
  checks: IcmWalkTestCheck[];
  graphNodes: Array<{ id: string; label: string; primitive: IcmPrimitive; role: IcmRole }>;
  graphEdges: Array<{ from: string; to: string }>;
}

export interface IcmWorkspaceState {
  workspaceName: string;
  form: IcmFormId;
  sourceMethod: {
    repoUrl: string;
    paperRef: string;
    videoUrl: string;
  };
  files: IcmFileNode[];
  stages: IcmStageRecord[];
  restructureAudit: IcmRestructureItem[];
  latestWalkTest: IcmWalkTestReport | null;
  syncedBrandVoiceAt: string;
}

export type ArtexAssetKind = 'root_domain' | 'subdomain' | 'service' | 'endpoint';
export type ArtexExplorationKind = 'goal' | 'intent' | 'fact' | 'finding';
export type ArtexSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type ArtexPoeLevel = 'POE-0' | 'POE-1' | 'POE-2' | 'POE-3';
export type ArtexFindingStatus = 'unverified' | 'verified' | 'retesting' | 'fixed' | 'false_positive';
export type ArtexRetestOutcome = 'Still reproducible' | 'Fixed' | 'Cannot confirm';
export type ArtexRuleKind = 'argv_prefix' | 'regex' | 'string';
export type ArtexDecisionBy = 'human' | 'rule' | 'model' | 'system' | 'turbo';

export interface ArtexAssetNode {
  id: string;
  kind: ArtexAssetKind;
  label: string;
  parentId: string | null;
  inScope: boolean;
  tested: boolean;
  protocol?: string;
  port?: number;
  notes: string;
  discoveredAt: string;
}

export interface ArtexExplorationNode {
  id: string;
  taskId: string;
  kind: ArtexExplorationKind;
  label: string;
  parentId: string | null;
  edgeLabel: 'spawns' | 'yields' | 'derived_from' | 'proves' | 'root';
  anchoredAssetIds: string[];
  status: 'queued' | 'running' | 'done' | 'blocked';
  workerName: string | null;
  detail: string;
  updatedAt: string;
}

export interface ArtexTrafficExchange {
  id: string;
  taskId: string;
  assetId: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'OPTIONS';
  url: string;
  statusCode: number;
  latencyMs: number;
  source: 'mitm_proxy' | 'browser_extension' | 'worker_replay';
  requestHeaders: string;
  requestBody: string;
  responseHeaders: string;
  responseBody: string;
  promptInjectionFramed: boolean;
  replayedCount: number;
  capturedAt: string;
}

export interface ArtexFinding {
  id: string;
  taskId: string;
  title: string;
  severity: ArtexSeverity;
  poeLevel: ArtexPoeLevel;
  status: ArtexFindingStatus;
  assetId: string;
  trafficId: string;
  evidenceQuote: string;
  remediation: string;
  retestHistory: Array<{
    id: string;
    outcome: ArtexRetestOutcome;
    note: string;
    testedAt: string;
    actor: string;
  }>;
  discoveredAt: string;
}

export interface ArtexInterceptionRule {
  id: string;
  kind: ArtexRuleKind;
  pattern: string;
  action: 'require_approval' | 'deny' | 'allow';
  description: string;
  enabled: boolean;
}

export interface ArtexInterceptionApproval {
  id: string;
  taskId: string;
  workerName: string;
  toolName: string;
  commandPreview: string;
  argv: string[];
  matchedRuleId: string | null;
  targetHost: string;
  riskTier: RiskTier;
  status: 'pending' | 'approved' | 'denied';
  decidedBy: ArtexDecisionBy | null;
  decidedAt: string | null;
  excaliburRequired: boolean;
  createdAt: string;
}

export interface ArtexTask {
  id: string;
  title: string;
  goal: string;
  targetScope: string;
  status: 'active' | 'paused' | 'proven' | 'halted';
  round: number;
  turnsUsed: number;
  turnBudget: number;
  tokensUsed: number;
  tokenBudget: number;
  noiseLevelRps: number;
  noiseCapRps: number;
  targetGateEnabled: boolean;
  todolist: Array<{ id: string; step: string; done: boolean }>;
  createdAt: string;
  updatedAt: string;
}

export interface ArtexState {
  engineMeta: {
    repository: string;
    license: string;
    proxyPort: number;
    sandboxMode: string;
    gpuiAssimilationNote: string;
  };
  scopeGateEnabled: boolean;
  promptInjectionShield: boolean;
  allowedScopes: string[];
  deniedScopes: string[];
  tasks: ArtexTask[];
  assetGraph: ArtexAssetNode[];
  explorationGraph: ArtexExplorationNode[];
  trafficStore: ArtexTrafficExchange[];
  findings: ArtexFinding[];
  interceptionRules: ArtexInterceptionRule[];
  pendingApprovals: ArtexInterceptionApproval[];
  activityLog: Array<{
    id: string;
    timestamp: string;
    actor: string;
    event: string;
    detail: string;
  }>;
}

export interface FindSkillsSkillSummary {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  source?: string;
  authType?: string;
  qualityScore?: number | null;
  qualityTier?: string | null;
  safetyScore?: number | null;
  safetyLabel?: string | null;
  stars?: number | null;
  url?: string | null;
  author?: string | null;
  updatedAt?: string | null;
}

export interface FindSkillsSkillDetail extends FindSkillsSkillSummary {
  skillMd: string | null;
  hasSkillMd: boolean;
  freshnessDays: number | null;
  promptInjectionFlags: string[];
  promptInjectionFramed: boolean;
}

export interface FindSkillsStats {
  totalSkills: number;
  lastUpdated: string | null;
  categories: Record<string, number>;
  sources: Record<string, number>;
  fetchedAt: string;
  upstreamOnline: boolean;
}

export interface FindSkillsPromotedRecord {
  id: string;
  skillId: string;
  skillName: string;
  category: string;
  safetyLabel: string;
  target: 'cartridge' | 'icm_shelf';
  targetRef: string;
  promotedBy: string;
  promotedAt: string;
}

export interface FindSkillsState {
  repository: string;
  apiBase: string;
  apiKeyConfigured: boolean;
  defaultMinSafety: number;
  cacheTtlSeconds: number;
  cachedEntries: number;
  stats: FindSkillsStats | null;
  promoted: FindSkillsPromotedRecord[];
}

export type WorldTreeIsolationPolicy = 'HYBRID_NOTEBOOKLM' | 'STRICT_LOCAL' | 'AIR_GAPPED';
export type WorldTreeNodeHostStatus = 'HOSTING' | 'STANDBY' | 'AIR_GAPPED';
export type WorldTreeNodeSyncMode = 'LIVE_MESH' | 'EPOCH_PULL' | 'AIR_GAPPED_LOCAL';
export type WorldTreeLevelLockState = 'OPEN' | 'FENCED' | 'EXCALIBUR_SEALED';
export type WorldTreeRepoOrigin = 'open-notebook' | 'notebooklm' | 'github' | 'local-icm';

export interface WorldTreeRepoFile {
  id: string;
  path: string;
  title: string;
  kind: 'markdown' | 'source' | 'notebook' | 'manifest' | 'receipt';
  language: string;
  sizeBytes: number;
  updatedAt: string;
  content: string;
  sourceUrl?: string;
  sourceType?: 'text' | 'url' | 'document' | 'synthesis';
}

export interface WorldTreeRepository {
  id: string;
  slug: string;
  name: string;
  description: string;
  origin: WorldTreeRepoOrigin;
  branch: string;
  branches: string[];
  commitHash: string;
  syncState: 'SYNCED' | 'LOCAL_ONLY' | 'FENCED' | 'PENDING_PROMOTION';
  notebookRef: string;
  sourceUrl?: string;
  updatedAt: string;
  files: WorldTreeRepoFile[];
}

export interface WorldTreeLevelEvent {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  summary: string;
  nodeId: string;
}

export interface WorldTreeLevelNode {
  levelId: WorldTreeLevelId;
  tierOrder: number;
  name: string;
  subtitle: string;
  stratum: 'Roots' | 'Trunk' | 'Canopy' | 'Crown';
  mind: 'Open-Notebooks' | 'Twin-Bridge' | 'NotebookLM' | 'Excalibur';
  guardianKnight: string;
  lockState: WorldTreeLevelLockState;
  requiresExcaliburLease: boolean;
  boundCartridgeIds: CartridgeId[];
  repositories: WorldTreeRepository[];
  recentEvents: WorldTreeLevelEvent[];
}

export interface WorldTreeTenantSummary {
  id: string;
  name: string;
  slug: string;
  organization: string;
  isolationPolicy: WorldTreeIsolationPolicy;
  primaryNodeId: string;
  ramQuotaMb: number;
  activeBrain: 'open-notebook' | 'notebooklm';
  authorityEpoch: number;
  entitledCartridgeIds: CartridgeId[];
  repoCount: number;
  sourceCount: number;
  sealedLevelsCount: number;
  createdAt: string;
}

export interface WorldTreeTenant extends WorldTreeTenantSummary {
  levels: WorldTreeLevelNode[];
}

export interface WorldTreeNodeHost {
  nodeId: string;
  nodeName: string;
  nodeRole: string;
  nodeIp: string;
  hostStatus: WorldTreeNodeHostStatus;
  localPort: number;
  localEndpoint: string;
  syncMode: WorldTreeNodeSyncMode;
  hostedTenantIds: string[];
  replicatedEpochs: Record<string, number>;
  storageUsedMb: number;
  ramBudgetMb: number;
  lastReplicatedAt: string;
}

export interface WorldTreeCloudBrainPayload {
  activeTenant: WorldTreeTenant;
  tenants: WorldTreeTenantSummary[];
  activeNodeHost: WorldTreeNodeHost;
  nodeHosts: WorldTreeNodeHost[];
  effectiveAirGapped: boolean;
  serverTime: string;
}

export type VoiceMoodId =
  | 'sovereign'
  | 'tactical'
  | 'whimsy'
  | 'stoic'
  | 'scholarly'
  | 'feral'
  | 'whispered'
  | 'triumphant';

export interface VoiceMoodPreset {
  id: VoiceMoodId;
  label: string;
  tone: string;
  accentHex: string;
  prosody: {
    pitch: 'low' | 'neutral' | 'elevated';
    tempo: 'slow' | 'measured' | 'brisk';
    cadence: 'commanding' | 'staccato' | 'flowing' | 'lyrical';
    energy: 'subdued' | 'calm' | 'intense' | 'feverish';
    inflection: 'commanding' | 'analytical' | 'playful' | 'poetic' | 'cynical' | 'inquisitive';
  };
  prosodyDirective: string;
}

export interface ZonosEmotionVector {
  calm: number;
  command: number;
  urgency: number;
  skepticism: number;
  empathy: number;
  whisper: number;
}

export interface ZonosVoiceConfig {
  enabled: boolean;
  modelVariant: 'zonos3-mini-100m-moe' | 'zonos3-mini-webgpu' | 'kokoro-onnx-local';
  speakingRate: number;
  pitchVariance: number;
  language: string;
  sampleRateHz: 24000 | 44100;
  targetTtfaMs: number;
  emotionVector: ZonosEmotionVector;
  pinnedClipName: string | null;
  localWorkerUrl: string;
}

export type VoiceCostTier = 'cache' | 'local_free' | 'remote_free' | 'paid' | 'transcript_only';

export type VoiceRouterLlmTarget =
  | 'gemini-4-hydrogen'
  | 'local-edge-router'
  | 'zonos-hybrid-router';

export type VoiceSynthEngineId =
  | 'gemini_live'
  | 'zonos_3_mini'
  | 'kokoro_onnx'
  | 'mistral_voxtral'
  | 'browser_speech';

export interface KnightKnowledgeSource {
  id: string;
  name: string;
  kind: 'spec' | 'script' | 'url';
  summary: string;
}

export interface KnightVoiceProfile {
  id: string;
  name: string;
  callsign: string;
  role: string;
  division: string;
  description: string;
  signatureQuote: string;
  systemInstruction: string;
  voiceName: 'Charon' | 'Fenrir' | 'Zephyr' | 'Kore' | 'Puck';
  voicePersonaId: VoicePersonaId;
  moodId: VoiceMoodId;
  preferredEngine: VoiceSynthEngineId;
  llmTarget: VoiceRouterLlmTarget;
  riskTier: RiskTier;
  accentHex: string;
  traits: string[];
  sources: KnightKnowledgeSource[];
  zonos: ZonosVoiceConfig;
  armor: {
    armorAlloy: ArmorAlloyId;
    helmStyle: HelmStyleId;
    coreColor: CoreColorId;
    auraIntensity: number;
  };
  isCustom?: boolean;
  updatedAt: string;
}

export interface OmniVoiceBudgetPolicy {
  preferLocal: boolean;
  allowPaid: boolean;
  maxEstimatedCostUsd: number;
  requireApprovalForPaid: boolean;
  fallbackChain: string[];
}

export type OutspeedTransportProfileId =
  | 'gemini_ws'
  | 'outspeed_webrtc'
  | 'local_lan_relay'
  | 'browser_offline';

export interface PipecatStageRecord {
  id: 'transport' | 'vad' | 'stt' | 'llm_router' | 'sentence_agg' | 'tts';
  label: string;
  engine: string;
  enabled: boolean;
  estimatedLatencyMs: number;
}

export interface PipecatPipelineConfig {
  transportProfile: OutspeedTransportProfileId;
  outspeedRegion: string;
  bargeInEnabled: boolean;
  bargeInSensitivity: number;
  vadSilenceMs: number;
  sentenceAggregation: 'punctuation' | 'clause' | 'streaming';
  stages: PipecatStageRecord[];
}

export interface JarvisAutomationRule {
  id: string;
  phrase: string;
  targetKnightId: string;
  actionSummary: string;
  riskTier: RiskTier;
  requiresBioAuth: boolean;
  enabled: boolean;
}

export interface JarvisDispatchConfig {
  enabled: boolean;
  wakePhrase: string;
  continuousListening: boolean;
  targetDevice: string;
  rules: JarvisAutomationRule[];
}

export interface VoiceGovernanceContract {
  code: string;
  title: string;
  status: 'VERIFIED' | 'ACTIVE' | 'GATED';
  summary: string;
}

export interface VoiceRouterReceipt {
  id: string;
  timestamp: string;
  prompt: string;
  source: 'router_bar' | 'jarvis_wake' | 'audition' | 'council';
  selectedKnightId: string;
  selectedKnightName: string;
  llmModel: string;
  selectedTier: VoiceCostTier;
  selectedEngine: string;
  estimatedCostUsd: number;
  requiresApproval: boolean;
  approvalStatus: 'APPROVED' | 'AWAITING_EXCALIBUR' | 'AUTO_ALLOWED';
  confidence: number;
  reason: string;
  replyText: string;
  receiptHash: string;
}

export interface VoiceCitadelState {
  knights: KnightVoiceProfile[];
  moods: VoiceMoodPreset[];
  omniPolicy: OmniVoiceBudgetPolicy;
  pipeline: PipecatPipelineConfig;
  jarvis: JarvisDispatchConfig;
  contracts: VoiceGovernanceContract[];
  receipts: VoiceRouterReceipt[];
  updatedAt: string;
}

export interface EcosystemSnapshot {
  sequence: number;
  hub: {
    name: string;
    baseline: string;
    version: string;
    mode: string;
    uptimeSec: number;
    ramCeilingMb: number;
    activeWorkingSetMb: number;
    authorityEpoch: number;
  };
  authSummary: SovereignAuthSummary;
  authorityCertificate: AuthorityEpochCertificate;
  twinBrain: TwinBrainState;
  contextPackets: ContextPacket[];
  canonicalDocs: CanonicalDocSummary[];
  knights: SwarmKnight[];
  missions: MissionProposal[];
  realms: BifrostRealm[];
  routes: BifrostRoute[];
  inferenceRouting: InferenceRoutingState;
  voicePersonas: VoicePersonaProfile[];
  voiceLogs: VoiceSynthesisLog[];
  merlinDags: MerlinDagRun[];
  merlinForge: MerlinForgeState;
  portfolioCms: PortfolioCmsState;
  colabMcp: ColabMcpState;
  icmWorkspace: IcmWorkspaceState;
  artex: ArtexState;
  findSkills: FindSkillsState;
  harnessReport: ContractHarnessReport | null;
  cliHistory: SovereignCliEntry[];
  hypervisor: HypervisorMetrics;
  nodeShell: NodeShellConfig;
  nodePassports: SignedNodePassport[];
  latestHardwareScan: HardwareScanReport | null;
  nodes: NodeRecord[];
  cartridges: CartridgeMetadata[];
  guildContracts: GuildContract[];
  shadowSessions: ShadowSession[];
  vpsAspects: VpsHubAspect[];
  integrationCrystal: IntegrationCrystalEntry[];
  kbaEnvelopes: KbaAudioEnvelope[];
  kbaNanobots: KbaNanobotTask[];
  memories: MemoryNode[];
  notebooks: NotebookEntry[];
  ledger: ReceiptLedgerEntry[];
}

export type EmpireHypervisorMode =
  | 'bare-metal'
  | 'proxmox-kvm'
  | 'nixos-microvm'
  | 'docker-cgroup';

export type EmpireNodeRole =
  | 'local-node'
  | 'authority-gate'
  | 'bifrost-bridge'
  | 'edge-command';

export interface EmpireNodeEndpoint {
  id: string;
  role: EmpireNodeRole;
  roleTag: string;
  tierLabel: string;
  name: string;
  tailscaleIp: string;
  fqdn: string;
  endpointUrl?: string;
  routeMode: string;
  hardware: string;
  hypervisorMode: EmpireHypervisorMode;
  status: 'ONLINE' | 'SYNCING' | 'SEALED';
  latencyMs: number;
  loadPct: number;
  localPort: number;
  summary: string;
  accentHex: string;
  primaryAction: { label: string; view: WorkspaceSectionId };
  secondaryAction: { label: string; view: WorkspaceSectionId };
}

export interface EmpireDiagnosticCheck {
  id: string;
  label: string;
  plane: 'server' | 'browser' | 'acl';
  status: 'PASS' | 'WARN' | 'FAIL';
  latencyMs: number | null;
  detail: string;
}

export interface EmpireNodeDiagnosticSweep {
  sweepId: string;
  nodeId: string;
  nodeName: string;
  endpointUrl: string | null;
  host: string;
  port: number;
  ranAt: string;
  overallStatus: 'HEALTHY' | 'DEGRADED' | 'OFF_TAILNET';
  resolvedIp: string | null;
  dnsLatencyMs: number | null;
  tcpTlsLatencyMs: number | null;
  tlsProtocol: string | null;
  tlsCertSubject: string | null;
  httpStatus: number | null;
  httpTtfbMs: number | null;
  checks: EmpireDiagnosticCheck[];
}

export interface EmpireNodeTelemetryPoint {
  nodeId: string;
  nodeName: string;
  role: EmpireNodeEndpoint['role'];
  cpuLoadPct: number;
  systemLoadAvg1m: number;
  eventLoopLagMs: number;
  probeLatencyMs: number;
  packetLossPct: number;
  reachable: boolean;
  source: 'os-host' | 'authority-hsm' | 'tailnet-edge' | 'bifrost-relay';
}

export interface EmpireTelemetrySampleResponse {
  tenantId: string;
  sampledAt: string;
  hostCpuCores: number;
  hostMemUsedPct: number;
  nodes: EmpireNodeTelemetryPoint[];
}

export interface WatchtowerAlert {
  id: string;
  severity: 'INFO' | 'GUARD' | 'CRITICAL';
  rule: string;
  sourceNode: string;
  detail: string;
  timestamp: string;
  mitigated: boolean;
}

export interface EmpireWatchtowerState {
  cartridgeId: 'pillar-excalibur';
  status: 'ARMED' | 'ELEVATED' | 'LOCKDOWN';
  tailscaleAclPolicy: string;
  blockedProbes24h: number;
  zeroTrustMeshVerified: boolean;
  lastSweepAt: string;
  alerts: WatchtowerAlert[];
}

export type CamelotPillarId =
  | '01_KERNEL'
  | '02_FORGE'
  | '03_VAULT'
  | '04_KINETIC'
  | '05_INFRASTRUCTURE';

export type KnightVisualStyle = 'realistic' | 'hyper-realistic' | 'anime';

export type KnightOrderName =
  | 'Order I: Architects'
  | 'Order II: Compilers'
  | 'Order III: Builders'
  | 'Order IV: Foragers';

export type OmniVoiceEngineChoice =
  | 'browser_local'
  | 'gemini_tts'
  | 'kokoro_onnx'
  | 'hitl_premium';

export interface KnightOmniVoiceConfig {
  speakerId: string;
  preferredEngine: OmniVoiceEngineChoice;
  voiceName: 'Charon' | 'Fenrir' | 'Zephyr' | 'Kore' | 'Puck';
  lane: 0 | 1 | 2 | 3;
  mood: 'sovereign' | 'tactical' | 'arcane' | 'sentinel' | 'warm';
  pitch: number;
  rate: number;
  hitlRequired: boolean;
  stylePrompt: string;
  signatureQuote: string;
}

export interface EmpireTenantKnightCard {
  id: string;
  name: string;
  callsign: string;
  archetype: string;
  alloy: ArmorAlloyId;
  helm: HelmStyleId;
  coreColor: CoreColorId;
  role: string;
  voicePersonaId: VoicePersonaId;
  accentHex: string;
  romanRank?: string;
  order?: KnightOrderName;
  layer?: string;
  engineBinding?: string;
  toolBoundary?: 'read_only' | 'guarded_write' | 'execution' | 'research' | 'memory';
  memoryPolicy?: 'read' | 'write' | 'read_write' | 'ledger_only';
  primeDirective?: string;
  portraits?: Partial<Record<KnightVisualStyle, string>>;
  voiceConfig?: KnightOmniVoiceConfig;
}

export type TenantCmsChannelSlug =
  | 'bare-metal-sovereign'
  | 'cloud-relay'
  | 'edge-field';

export type TenantCmsTemplateMode =
  | 'cinematic-reel'
  | 'telemetry-split'
  | 'compact-matrix';

export interface TenantCmsCustomField {
  key: string;
  label: string;
  value: string;
}

export interface TenantCmsChannel {
  channelSlug: TenantCmsChannelSlug;
  channelTitle: string;
  templateMode: TenantCmsTemplateMode;
  publishStatus: 'OPEN' | 'FEATURED' | 'MAINTENANCE';
  heroTagline: string;
  customFields: TenantCmsCustomField[];
  updatedAt: string;
}

export interface LibertyRuntimeSnapshot {
  sampledAt: string;
  serverLabel: string;
  heapUsedMb: number;
  heapMaxMb: number;
  heapPct: number;
  threadPoolActive: number;
  threadPoolMax: number;
  requestsPerSec: number;
  circuitState: 'CLOSED' | 'HALF_OPEN' | 'OPEN';
  shieldIntegrityPct: number;
  uptimeSec: number;
}

export interface EmpireTenantProfile {
  tenantId: string;
  slug: string;
  name: string;
  organization: string;
  tailnetDomain: string;
  worldTreeTenantId: string;
  hypervisorRuntime: {
    mode: EmpireHypervisorMode;
    osImage: string;
    ramCeilingMb: number;
    pwaMirrorPort: number;
    isolatedWorldTreePath: string;
  };
  notebookLmBrain: {
    mode: 'open-notebook' | 'notebooklm';
    localNotebookCount: number;
    cloudSyncedSources: number;
    isolationLabel: string;
  };
  nodes: EmpireNodeEndpoint[];
  allowedCartridgeIds: CartridgeId[];
  knights: EmpireTenantKnightCard[];
  activeKnightId: string;
  watchtower: EmpireWatchtowerState;
  cmsChannel?: TenantCmsChannel;
  expressionEngine?: ExpressionEngineTenantProfile;
  createdAt: string;
}

export interface EmpireTenantDirectoryItem {
  tenantId: string;
  slug: string;
  name: string;
  organization: string;
  tailnetDomain: string;
  localNodeName: string;
  authorityNodeName?: string;
  edgeNodeName: string;
  bridgeNodeName: string;
  clusterNodesSummary?: string[];
  hypervisorMode: EmpireHypervisorMode;
  allowedCartridgeCount: number;
  watchtowerStatus: EmpireWatchtowerState['status'];
  cmsChannel?: TenantCmsChannel;
  expressionEngine?: ExpressionEngineTenantProfile;
}

export interface EmpireTenantSession {
  sessionToken: string;
  tenantId: string;
  operatorHandle: string;
  tailscalePeerIp: string;
  bifrostCertSig: string;
  issuedAt: string;
  expiresAt: string;
  gateSecretRequired: boolean;
  tenant: EmpireTenantProfile;
}

export type AgentVideoTransition =
  | 'blur-fade'
  | 'glitch'
  | 'light-leak'
  | 'slide-up'
  | 'zoom'
  | 'checkerboard';

export type AgentVideoSceneType = 'title' | 'demo' | 'stats' | 'outro';

export type AgentVideoBrandTheme =
  | 'sovereign-gold'
  | 'excalibur-cyan'
  | 'openliberty-emerald';

export type AgentVideoVoiceName = 'Charon' | 'Fenrir' | 'Zephyr' | 'Kore' | 'Puck';

export interface AgentVideoMetricItem {
  label: string;
  value: string;
}

export interface AgentVideoScene {
  id: string;
  type: AgentVideoSceneType;
  kicker: string;
  headline: string;
  body: string;
  durationSec: number;
  transition: AgentVideoTransition;
  voiceoverLine: string;
  metrics?: AgentVideoMetricItem[];
}

export interface AgentVideoProject {
  id: string;
  title: string;
  brief: string;
  fps: 30;
  brandTheme: AgentVideoBrandTheme;
  showLogoWatermark: boolean;
  showVignette: boolean;
  showCaptions: boolean;
  duckMusicOnVoice: boolean;
  backdropMode: 'programmatic' | 'custom-video';
  customVideoUrl?: string;
  voiceName: AgentVideoVoiceName;
  voiceoverAudioDataUrl?: string;
  soundtrackAudioDataUrl?: string;
  soundtrackVolume: number;
  scenes: AgentVideoScene[];
  updatedAt: string;
}

export type Auth2ProviderKind =
  | 'auth2-password'
  | 'google-firebase'
  | 'edge-qr-facial'
  | 'webauthn-passkey';

export interface Auth2OperatorSession {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  expiresAt: string;
  scope: string[];
  provider: Auth2ProviderKind;
  operator: {
    id: string;
    handle: string;
    displayName: string;
    email?: string;
    avatarUrl?: string;
    memberGroup: string;
  };
  edgeDeviceLabel?: string;
  faceDigestPrefix?: string;
  issuedAt: string;
}

export type QrEdgeAuthChallengeStatus = 'pending' | 'scanned' | 'verified' | 'expired';

export interface QrEdgeAuthChallengeSummary {
  challengeId: string;
  nonce: string;
  status: QrEdgeAuthChallengeStatus;
  verifyUrl: string;
  qrDataUrl: string;
  createdAt: string;
  expiresAt: string;
  deviceLabel?: string;
  faceDigestPrefix?: string;
  session?: Auth2OperatorSession;
}

export type ExpressionEngineFieldType = 'text' | 'url' | 'metric' | 'status';

export interface ExpressionEngineCustomField {
  id: string;
  key: string;
  label: string;
  fieldType: ExpressionEngineFieldType;
  value: string;
  group: string;
}

export interface ExpressionEngineMemberGroup {
  id: string;
  name: string;
  roleLevel: 'super-admin' | 'architect' | 'operator' | 'viewer';
  description: string;
  permissions: string[];
  members: string[];
}

export interface ExpressionEnginePortfolioSync {
  enabled: boolean;
  lastSyncedAt: string | null;
  showCustomFieldsOnPublic: boolean;
  showMemberGroupsOnPublic: boolean;
}

export interface ExpressionEngineTenantProfile {
  entryId: string;
  channelSlug: TenantCmsChannelSlug;
  channelTitle: string;
  publishStatus: 'OPEN' | 'FEATURED' | 'DRAFT' | 'MAINTENANCE';
  templateMode: TenantCmsTemplateMode;
  siteName: string;
  heroTagline: string;
  bioSummary: string;
  templateMarkup: string;
  templateVariables: Record<string, string>;
  customFields: ExpressionEngineCustomField[];
  memberGroups: ExpressionEngineMemberGroup[];
  portfolioSync: ExpressionEnginePortfolioSync;
  updatedAt: string;
}
