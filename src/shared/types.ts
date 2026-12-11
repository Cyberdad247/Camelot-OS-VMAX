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
  twinBrain: TwinBrainState;
  contextPackets: ContextPacket[];
  canonicalDocs: CanonicalDocSummary[];
  knights: SwarmKnight[];
  missions: MissionProposal[];
  realms: BifrostRealm[];
  routes: BifrostRoute[];
  kbaEnvelopes: KbaAudioEnvelope[];
  memories: MemoryNode[];
  notebooks: NotebookEntry[];
  ledger: ReceiptLedgerEntry[];
}
