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
  streamType: 'Inbound Mastering' | 'Broadcast Mix' | 'Live Session' | 'Voice Synthesis';
  assignedKnight: string;
  envelopeDigest: string;
  verificationState: 'Simulated' | 'Pending Approval' | 'Verified' | 'Quarantined';
  durationLabel: string;
  receivedAt: string;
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

export type CartridgeId =
  | 'excalibur-ecc'
  | 'ecosystem-pwa'
  | 'cloudbrain-twin'
  | 'kba-executive'
  | 'digital-factory'
  | '1vizion-rcrds';

export interface CartridgeMetadata {
  id: CartridgeId;
  code: string;
  name: string;
  enterprise: string;
  tagline: string;
  category: string;
  riskTier: RiskTier;
  status: 'LOCKED' | 'UNLOCKED' | 'ACTIVE';
  version: string;
  ramFootprintMb: number;
  description: string;
  capabilities: string[];
  targetView?: 'worldtree' | 'excalibur' | 'bifrost' | 'kba' | 'cloudbrain' | 'vault';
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
  nodes: NodeRecord[];
  cartridges: CartridgeMetadata[];
  guildContracts: GuildContract[];
  shadowSessions: ShadowSession[];
  vpsAspects: VpsHubAspect[];
  integrationCrystal: IntegrationCrystalEntry[];
  kbaEnvelopes: KbaAudioEnvelope[];
  memories: MemoryNode[];
  notebooks: NotebookEntry[];
  ledger: ReceiptLedgerEntry[];
}
