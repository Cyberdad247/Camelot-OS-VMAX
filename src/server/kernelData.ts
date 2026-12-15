import crypto from 'node:crypto';
import type {
  ArtexState,
  BifrostRealm,
  BifrostRoute,
  CanonicalDocSummary,
  CartridgeMetadata,
  ColabMcpState,
  ContextPacket,
  GuildContract,
  HardwarePresetDefinition,
  IcmWorkspaceState,
  InferenceRouterNode,
  IntegrationCrystalEntry,
  KbaAudioEnvelope,
  KbaNanobotTask,
  MemoryNode,
  MerlinDagRun,
  MerlinForgeState,
  MissionProposal,
  NodeRecord,
  NodeShellConfig,
  NotebookEntry,
  PortfolioCmsState,
  ShadowSession,
  SwarmKnight,
  VoicePersonaProfile,
  VpsHubAspect,
  WorkspaceSectionId,
} from '../shared/types.ts';

export function sha256Short(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

export const SYSTEM_MANIFEST = {
  SYSTEM_META: {
    ID: 'CAMELOT_APEX_Omega',
    BASELINE: 'CAMELOT-OS-SADD-LLDD-vMAX-20260912',
    VERSION: 'v2.0.0',
    KERNEL_VERSION: 'v1000.54',
    MODE: 'SIMULATION',
    HUB_NODE: 'Cybertronia (8 GB Primary VPS Hub)',
  },
  AUTHORITY_CHAIN: {
    proposal: 'Anya',
    policy_and_leases: 'Sentinel',
    human_approval: 'Excalibur',
    independent_verification: 'Gideon',
    final_resolution: 'Arthur',
    immutable_evidence: 'Ledger',
  },
  PRIME_DIRECTIVE:
    'Model selects. Camelot resolves. Camelot authorizes. Camelot renders.',
};

export const SWARM_KNIGHTS: SwarmKnight[] = [
  // Ring 1: Sovereign Authority Chain
  {
    id: 'anya',
    name: 'Anya',
    role: 'Intent Proposal Compiler',
    division: 'Authority Chain',
    layer: 'L7 Ethereal',
    model: 'Proposal Plane',
    status: 'Active',
    description: 'Compiles operator intent into typed task proposals and effect manifests without granting authority.',
    capabilities: ['Intent Parsing', 'Typed Task Plans', 'Manifest Drafting'],
    coords: { x: 50, y: 18, ring: 1 },
  },
  {
    id: 'sentinel',
    name: 'Sentinel',
    role: 'Policy & Lease Authority',
    division: 'Authority Chain',
    layer: 'L6 Governance',
    model: 'Policy Engine',
    status: 'Active',
    description: 'Sole issuer and revoker of manifest-bound capability leases and risk tier evaluations (L0-L5).',
    capabilities: ['Policy Evaluation', 'Lease Issuance', 'Instant Revocation'],
    coords: { x: 76, y: 34, ring: 1 },
  },
  {
    id: 'excalibur',
    name: 'Excalibur',
    role: 'Human Approval Gate',
    division: 'Authority Chain',
    layer: 'L6 Governance',
    model: 'Bio-Auth / Passkey Gate',
    status: 'Active',
    description: 'Binds explicit human approval to the exact immutable effect-manifest digest for consequential actions.',
    capabilities: ['Digest Binding', 'Step-Up Verification', 'Approval Hold'],
    coords: { x: 76, y: 66, ring: 1 },
  },
  {
    id: 'gideon',
    name: 'Gideon',
    role: 'Independent Verifier',
    division: 'Authority Chain',
    layer: 'L5 Verification',
    model: 'Contract Verifier',
    status: 'Verifying',
    description: 'Independently audits VFS preflight compliance, schema contracts, and execution evidence envelopes.',
    capabilities: ['Evidence Audit', 'Contract Validation', 'Adversarial Checks'],
    coords: { x: 50, y: 82, ring: 1 },
  },
  {
    id: 'arthur',
    name: 'Arthur',
    role: 'Final Resolution Authority',
    division: 'Authority Chain',
    layer: 'L6 Sovereign',
    model: 'Resolution Engine',
    status: 'Active',
    description: 'Resolves final mission completion or promotion only after Sentinel, Excalibur, and Gideon gates pass.',
    capabilities: ['Final Resolution', 'Promotion Gate', 'Epoch Enforcement'],
    coords: { x: 24, y: 66, ring: 1 },
  },
  {
    id: 'ledger',
    name: 'Scribe Ledger',
    role: 'Immutable Receipt Issuer',
    division: 'Authority Chain',
    layer: 'L4 Evidence',
    model: 'Hash-Chained Log',
    status: 'Active',
    description: 'Appends tenant-scoped, SHA-256 hash-chained receipts linking previous hash, payload, and metadata.',
    capabilities: ['Hash Chaining', 'Receipt Projection', 'Tamper Detection'],
    coords: { x: 24, y: 34, ring: 1 },
  },

  // Ring 2: Executive Knights (KBA Enterprise)
  {
    id: 'malik',
    name: 'Malik',
    role: 'Strategy Commander',
    division: 'Executive Knights',
    layer: 'KBA Executive',
    model: 'Enterprise Cartridge',
    status: 'Active',
    description: 'Executive planning, strategic briefs, and cross-division coordination for Kickbox Audio.',
    capabilities: ['Executive Briefs', 'Priority Triage', 'Workflow Synthesis'],
    coords: { x: 14, y: 16, ring: 2 },
  },
  {
    id: 'aaliyah',
    name: 'Aaliyah',
    role: 'Communications Synthesizer',
    division: 'Executive Knights',
    layer: 'KBA Executive',
    model: 'Enterprise Cartridge',
    status: 'Active',
    description: 'Drafts inbound/outbound partner communications behind Excalibur approval and consent gates.',
    capabilities: ['Client Comms', 'Thread Digest', 'Approval-Gated Send'],
    coords: { x: 32, y: 10, ring: 2 },
  },
  {
    id: 'jalen',
    name: 'Jalen',
    role: 'Calendar DAG Optimizer',
    division: 'Executive Knights',
    layer: 'KBA Executive',
    model: 'Enterprise Cartridge',
    status: 'Standby',
    description: 'Schedules studio bookings, executive blocks, and dependency-aware calendar DAGs.',
    capabilities: ['Studio Scheduling', 'Conflict Resolution', 'Time Blocks'],
    coords: { x: 68, y: 10, ring: 2 },
  },

  // Ring 2: Streaming & Customer Ops
  {
    id: 'isaiah',
    name: 'Isaiah',
    role: 'Live Support & Triage',
    division: 'Streaming & Customer Ops',
    layer: 'KBA Ops',
    model: 'Enterprise Cartridge',
    status: 'Active',
    description: 'Handles live studio support tickets, routing escalation, and SLA-bound triage.',
    capabilities: ['Ticket Triage', 'Escalation Routing', 'Response Drafting'],
    coords: { x: 88, y: 20, ring: 2 },
  },
  {
    id: 'chloe',
    name: 'Chloe',
    role: 'Billing & Subscriptions Officer',
    division: 'Streaming & Customer Ops',
    layer: 'KBA Ops',
    model: 'Enterprise Cartridge',
    status: 'Standby',
    description: 'Prepares invoice reconciliations and subscription adjustments under L4 human approval.',
    capabilities: ['Invoice Audit', 'Subscription Sync', 'Ledger Reconciliation'],
    coords: { x: 92, y: 46, ring: 2 },
  },

  // Ring 2: Property & Asset Logistics
  {
    id: 'marcus',
    name: 'Marcus',
    role: 'Property & Tenant Relations',
    division: 'Property & Asset Logistics',
    layer: 'KBA Logistics',
    model: 'Enterprise Cartridge',
    status: 'Standby',
    description: 'Tracks physical studio suites, lease documentation, and tenant communications.',
    capabilities: ['Facility Registry', 'Lease Tracking', 'Tenant Notices'],
    coords: { x: 90, y: 74, ring: 2 },
  },
  {
    id: 'tyrell',
    name: 'Tyrell',
    role: 'Maintenance & Asset Dispatch',
    division: 'Property & Asset Logistics',
    layer: 'KBA Logistics',
    model: 'Enterprise Cartridge',
    status: 'Active',
    description: 'Coordinates audio hardware maintenance windows, calibration logs, and equipment dispatch.',
    capabilities: ['Hardware Inventory', 'Maintenance Tickets', 'Calibration Logs'],
    coords: { x: 74, y: 90, ring: 2 },
  },

  // Ring 2: Core Engineering Vanguard & Bridge Owners
  {
    id: 'hermes',
    name: 'Sir Hermes',
    role: 'Bifrost Route Orchestrator',
    division: 'Core Engineering Vanguard',
    layer: 'L4 Transport',
    model: 'Bifrost Plane',
    status: 'Active',
    description: 'Manages Bifrost routing, service discovery, message transformation, and tool handoffs.',
    capabilities: ['Route Dispatch', 'Service Discovery', 'Deep-Link Handoff'],
    coords: { x: 10, y: 48, ring: 2 },
  },
  {
    id: 'heimdall',
    name: 'Sir Heimdall',
    role: 'Bifrost Trust Gatekeeper',
    division: 'Core Engineering Vanguard',
    layer: 'L4 Security',
    model: 'mTLS Gatekeeper',
    status: 'Active',
    description: 'Enforces Bifrost identity, integrity, payload bounds (<8 KiB), quarantine, and audit admission.',
    capabilities: ['Identity Gate', 'Quarantine Control', 'Envelope Integrity'],
    coords: { x: 10, y: 74, ring: 2 },
  },
  {
    id: 'codex',
    name: 'Sir Codex',
    role: 'AST Refactoring Smith',
    division: 'Core Engineering Vanguard',
    layer: 'L2 Kinetic',
    model: 'Compiler Cartridge',
    status: 'Active',
    description: 'Executes bounded AST refactoring and code generation within lease-scoped VFS worktrees.',
    capabilities: ['AST Refactoring', 'Worktree Diffs', 'Type Verification'],
    coords: { x: 28, y: 90, ring: 2 },
  },
  {
    id: 'mnemosyne',
    name: 'Lady Mnemosyne',
    role: 'WorldTree Arch-Librarian',
    division: 'Core Engineering Vanguard',
    layer: 'L4 CloudBrain',
    model: 'CRDT Memory Vault',
    status: 'Active',
    description: 'Maintains tenant-scoped semantic memory capsules and bidirectional CRDT delta sync.',
    capabilities: ['Semantic Index', 'CRDT Reconciliation', 'Provenance Retrieval'],
    coords: { x: 50, y: 95, ring: 2 },
  },
  {
    id: 'boris',
    name: 'Sir Boris',
    role: 'Chaos & Resilience Lead',
    division: 'Core Engineering Vanguard',
    layer: 'L5 Foundry',
    model: 'Adversarial Harness',
    status: 'Standby',
    description: 'Runs adversarial security fixtures, chaos tests, and Twin-Brain promotion drills.',
    capabilities: ['Chaos Drills', 'Adversarial Fixtures', 'Load Shedding'],
    coords: { x: 50, y: 50, ring: 0 },
  },
];

export const INITIAL_MISSIONS: MissionProposal[] = [
  {
    id: 'msn_001',
    title: 'Sync KBA Mastering Envelope Metadata',
    intent: 'Verify SHA-256 audio evidence digests for Kickbox Audio Studio B mastering batch and emit receipt.',
    tenant: 'info@kickboxaudio.com',
    workspace: 'kba-executive',
    cartridge: 'kba-audio-vault',
    targetKnight: 'Malik',
    riskTier: 'L4',
    state: 'Preflight',
    truthState: 'pending_approval',
    manifestDigest: sha256Short('msn_001:kba-audio-vault:verify-digest'),
    leaseId: null,
    leaseExpiresAt: null,
    vfsPath: '/runtime/camelot/tasks/msn_001/worktree/',
    vfsPreflight: 'Passed',
    gideonVerdict: 'Pending',
    receiptHash: null,
    createdAt: '2026-12-11T08:12:00.000Z',
    updatedAt: '2026-12-11T08:14:22.000Z',
  },
  {
    id: 'msn_002',
    title: 'Bifrost Multivoice Discovery Refresh',
    intent: 'Refresh authenticated Tailscale device inventory through Sir Hermes with Heimdall boundary inspection.',
    tenant: 'camelot-core',
    workspace: 'bifrost-command',
    cartridge: 'bifrost-bridge',
    targetKnight: 'Sir Hermes',
    riskTier: 'L2',
    state: 'LeaseIssued',
    truthState: 'leased_running',
    manifestDigest: sha256Short('msn_002:bifrost:tailscale-discovery'),
    leaseId: 'lease_sentinel_94a2',
    leaseExpiresAt: new Date(Date.now() + 1000 * 60 * 15).toISOString(),
    vfsPath: '/runtime/camelot/tasks/msn_002/worktree/',
    vfsPreflight: 'Passed',
    gideonVerdict: 'Pending',
    receiptHash: null,
    createdAt: '2026-12-11T08:20:10.000Z',
    updatedAt: '2026-12-11T08:21:04.000Z',
  },
  {
    id: 'msn_003',
    title: 'WorldTree CRDT Capsule Compaction',
    intent: 'Compact semantic memory nodes in namespace kernel and verify zero cross-tenant leakage.',
    tenant: 'camelot-core',
    workspace: 'worldtree-vault',
    cartridge: 'cloudbrain-vss',
    targetKnight: 'Lady Mnemosyne',
    riskTier: 'L1',
    state: 'Completed',
    truthState: 'receipted_completion',
    manifestDigest: sha256Short('msn_003:cloudbrain:compact'),
    leaseId: 'lease_sentinel_77c1',
    leaseExpiresAt: '2026-12-11T08:05:00.000Z',
    vfsPath: '/runtime/camelot/tasks/msn_003/worktree/',
    vfsPreflight: 'Passed',
    gideonVerdict: 'Verified',
    receiptHash: sha256Short('receipt:msn_003:verified'),
    createdAt: '2026-12-11T07:50:00.000Z',
    updatedAt: '2026-12-11T07:54:18.000Z',
  },
];

export const INITIAL_REALMS: BifrostRealm[] = [
  {
    id: 'camelot-vps',
    name: 'Camelot-VPS (Cybertronia)',
    owner: 'Sir Heimdall',
    endpoint: '/system/health',
    role: 'Sovereign host, Sentinel policy authority, and Ledger receipt plane',
    status: 'live',
    transport: 'Local Runtime / SSE Projection',
    lastCheckedAt: new Date().toISOString(),
    quarantined: false,
    lane: 'P0',
    note: 'Active local authority simulation serving verified snapshot + SSE replay.',
  },
  {
    id: 'multivoice-router',
    name: 'Multivoice-router',
    owner: 'Sir Hermes',
    endpoint: '/api/bridge/query · /api/tailscale/devices',
    role: 'Persona voice routing, Bridge Proxy, and Tailscale device discovery',
    status: 'simulated',
    transport: 'Kyber-768 mTLS (Simulated)',
    lastCheckedAt: null,
    quarantined: false,
    lane: 'P1',
    note: 'Remote Tailscale node not connected in sandbox; operator probe returns explicit simulated state.',
  },
  {
    id: 'gods-eye-view',
    name: "God's Eye View",
    owner: 'Sir Hermes',
    endpoint: 'External Spatial Handoff Target',
    role: 'Geospatial intelligence surface, tracked entities, and shareable view state',
    status: 'unprobed',
    transport: 'Deep-Link Handoff (Bounded)',
    lastCheckedAt: null,
    quarantined: false,
    lane: 'P2',
    note: 'Treated as separately deployed spatial UI handoff target per Bifrost mission contract.',
  },
  {
    id: 'worldmonitor-mcp',
    name: 'WorldMonitor MCP',
    owner: 'Sir Heimdall',
    endpoint: 'https://worldmonitor.app/mcp',
    role: 'Global intelligence and OSINT via published MCP/OpenAPI surface',
    status: 'unprobed',
    transport: 'Read-Only MCP Surface',
    lastCheckedAt: null,
    quarantined: false,
    lane: 'P3',
    note: 'License-bounded MCP integration; requires explicit operator action to probe or admit.',
  },
];

export const INITIAL_ROUTES: BifrostRoute[] = [
  {
    id: 'rt_01',
    source: 'PWA Experience (R4)',
    gate: 'Sir Heimdall (Identity + Envelope < 8 KiB)',
    destination: 'Camelot-VPS Authority Plane',
    lane: 'P0',
    enabled: true,
    requiresApproval: false,
    lastEventId: 'evt_boot_001',
  },
  {
    id: 'rt_02',
    source: 'Sir Hermes (Voice Handoff)',
    gate: 'Sir Heimdall (mTLS + Tenant Scope)',
    destination: 'Multivoice-router (/api/bridge/query)',
    lane: 'P1',
    enabled: true,
    requiresApproval: true,
    lastEventId: 'evt_sim_014',
  },
  {
    id: 'rt_03',
    source: 'KBA Cartridge (info@kickboxaudio.com)',
    gate: 'Sir Heimdall (Evidence Digest Check)',
    destination: 'Excalibur Approval Gate',
    lane: 'P1',
    enabled: true,
    requiresApproval: true,
    lastEventId: 'evt_kba_009',
  },
  {
    id: 'rt_04',
    source: 'Sir Hermes (OSINT Query)',
    gate: 'Sir Heimdall (Named Route Allowlist)',
    destination: 'WorldMonitor MCP',
    lane: 'P3',
    enabled: false,
    requiresApproval: true,
    lastEventId: 'evt_unprobed',
  },
  {
    id: 'rt_05',
    source: 'Bifrost Inference Mesh (OmniRoute)',
    gate: 'Sir Heimdall (Ed25519 bifrost/1 + Failover)',
    destination: 'Omni-router → 9router → bit-router → Atlas Inference',
    lane: 'P1',
    enabled: true,
    requiresApproval: false,
    lastEventId: 'evt_inf_init',
  },
];

export const INITIAL_KBA_ENVELOPES: KbaAudioEnvelope[] = [
  {
    id: 'env_kba_401',
    tenant: 'info@kickboxaudio.com',
    clientLabel: 'Studio B — Session Master 24-bit WAV',
    streamType: 'Inbound Mastering',
    assignedKnight: 'Malik',
    envelopeDigest: sha256Short('env_kba_401:mastering-wav'),
    verificationState: 'Verified',
    durationLabel: '04:18',
    receivedAt: '2026-12-11T07:45:00.000Z',
    hitlStage: 'APPROVED_SEALED',
    benchmarkLufs: '-14.0 LUFS · True Peak -1.1 dBTP',
    transcript: null,
  },
  {
    id: 'env_kba_402',
    tenant: 'info@kickboxaudio.com',
    clientLabel: 'Podcast Episode 42 — Multi-Track Stem',
    streamType: 'Broadcast Mix',
    assignedKnight: 'Isaiah',
    envelopeDigest: sha256Short('env_kba_402:broadcast-stem'),
    verificationState: 'Pending Approval',
    durationLabel: '38:12',
    receivedAt: '2026-12-11T08:08:00.000Z',
    hitlStage: 'AWAITING_EXCALIBUR',
    benchmarkLufs: '-16.2 LUFS · True Peak -1.4 dBTP',
    transcript: null,
  },
  {
    id: 'env_kba_403',
    tenant: 'info@kickboxaudio.com',
    clientLabel: 'Acoustic Calibration Sweep — Room 2',
    streamType: 'Live Session',
    assignedKnight: 'Tyrell',
    envelopeDigest: sha256Short('env_kba_403:calibration'),
    verificationState: 'Simulated',
    durationLabel: '01:05',
    receivedAt: '2026-12-11T08:30:00.000Z',
    hitlStage: 'PENDING_BENCHMARK',
    benchmarkLufs: 'Pending benchmark sweep',
    transcript: null,
  },
];

export const INITIAL_MEMORY_NODES: MemoryNode[] = [
  {
    id: 'mem_001',
    namespace: 'governance',
    title: 'VPS Hub Authority Chain',
    content:
      'Intent -> typed plan (Anya) -> Sentinel policy & lease -> Excalibur human approval -> VFS preflight -> bounded execution -> Gideon verification -> Arthur resolution -> Ledger receipt.',
    tags: ['authority', 'sentinel', 'excalibur', 'gideon', 'arthur'],
    timestamp: '2026-12-11T06:00:00.000Z',
  },
  {
    id: 'mem_002',
    namespace: 'bifrost',
    title: 'Bifrost Trust Boundary',
    content:
      'Bifrost admission proves transport and message integrity but never grants execution authority. Envelopes remain below 8 KiB across priority lanes P0-P4.',
    tags: ['bifrost', 'hermes', 'heimdall', 'mtls'],
    timestamp: '2026-12-11T06:30:00.000Z',
  },
  {
    id: 'mem_003',
    namespace: 'kba',
    title: 'Kickbox Audio Enterprise Cartridge',
    content:
      'Tenant info@kickboxaudio.com operates with encrypted audio evidence envelopes, Excalibur-gated partner communications, and 25-Knight operational divisions.',
    tags: ['kba', 'kickbox', 'cartridge', 'tenant'],
    timestamp: '2026-12-11T07:00:00.000Z',
  },
  {
    id: 'mem_004',
    namespace: 'worldtree',
    title: 'WorldTree CRDT Memory Vault',
    content:
      'Lady Mnemosyne maintains bidirectional CRDT delta synchronization with strict tenant scoping and offline draft preservation.',
    tags: ['worldtree', 'mnemosyne', 'crdt', 'cloudbrain'],
    timestamp: '2026-12-11T07:15:00.000Z',
  },
];

export const INITIAL_NOTEBOOKS: NotebookEntry[] = [
  {
    id: 'nb_01',
    name: 'Cybertronia VPS Hub Baseline v2.0',
    description: 'Living governance architecture, Sentinel lease contracts, and VFS preflight rules.',
    sourcesCount: 6,
    updatedAt: '2026-12-11T07:30:00.000Z',
  },
  {
    id: 'nb_02',
    name: 'KBA Enterprise Operations',
    description: 'Kickbox Audio tenant workflows, mastering envelope verification, and client comms.',
    sourcesCount: 4,
    updatedAt: '2026-12-11T08:00:00.000Z',
  },
  {
    id: 'nb_03',
    name: 'Canonical 2-Strand HTMX Hypermedia',
    description: 'Hypermedia-Driven Application (HDA) fragment patterns aligned with htmx-docs.vercel.app.',
    sourcesCount: 5,
    updatedAt: '2026-12-11T08:40:00.000Z',
  },
];

export const INITIAL_CONTEXT_PACKETS: ContextPacket[] = [
  {
    id: 'pkt_nlm_001',
    sourceMind: 'NotebookLM',
    trustClass: 'external_provider_evidence',
    authority: false,
    epoch: 14,
    title: 'WorldTree Architecture Distillation (NotebookLM)',
    summary:
      'External provider synthesis of Cybertronia 4 GB edge ceiling, 2-Strand HTMX endpoints, and CRDT capsule compaction.',
    notebookRef: 'ab8aa359-2b3b-4bc1-b41f-34979cdc184e',
    syncState: 'Pending Fencing',
    digest: sha256Short('pkt_nlm_001:worldtree:epoch14'),
    updatedAt: '2026-12-11T08:35:00.000Z',
  },
  {
    id: 'pkt_nlm_002',
    sourceMind: 'NotebookLM',
    trustClass: 'external_provider_evidence',
    authority: false,
    epoch: 13,
    title: 'Legacy Graphiti Adapter Migration Notes',
    summary:
      'Stale epoch-13 external packet referencing legacy Qdrant/Neo4j sync paths; requires Twin-Brain epoch fence review before promotion.',
    notebookRef: 'ab8aa359-2b3b-4bc1-b41f-34979cdc184e',
    syncState: 'Pending Fencing',
    digest: sha256Short('pkt_nlm_002:legacy-graphiti:epoch13'),
    updatedAt: '2026-12-11T07:10:00.000Z',
  },
  {
    id: 'pkt_onb_001',
    sourceMind: 'Open-Notebooks',
    trustClass: 'sovereign_local',
    authority: true,
    epoch: 14,
    title: 'Canonical HTMX 2-Strand Endpoint Specification',
    summary:
      'Sovereign local specification binding /api/cloudbrain/search, /docs/:doc, and /api/mcp to semantic HTML fragment responses with aria-live="polite".',
    notebookRef: 'nb_03',
    syncState: 'Promoted',
    digest: sha256Short('pkt_onb_001:htmx-2-strand:epoch14'),
    updatedAt: '2026-12-11T08:42:00.000Z',
  },
  {
    id: 'pkt_onb_002',
    sourceMind: 'Open-Notebooks',
    trustClass: 'sovereign_local',
    authority: true,
    epoch: 14,
    title: 'Sentinel Lease & Receipt Chain Invariants',
    summary:
      'Verified Open-Notebooks truth packet enforcing exact-manifest digest binding and SHA-256 hash-chained receipts.',
    notebookRef: 'nb_01',
    syncState: 'Synced',
    digest: sha256Short('pkt_onb_002:sentinel-receipts:epoch14'),
    updatedAt: '2026-12-11T08:48:00.000Z',
  },
];

export const WEBMCP_MANIFEST = {
  mcpServers: {
    'camelot-worldtree-docs': {
      description: 'Living Canonical Documents & Agent-Native Surface (Aligned with htmx-docs.vercel.app)',
      version: '1.0.0',
      canonicalSource: 'https://htmx-docs.vercel.app/',
      tools: [
        {
          name: 'search_docs',
          description: 'Semantic and keyword search over the Camelot ecosystem documents',
          parameters: {
            type: 'object',
            properties: {
              query: { type: 'string', description: 'The search query' },
            },
            required: ['query'],
          },
        },
        {
          name: 'get_doc',
          description: 'Retrieve the full structured JSON/HTML content of a specific document node',
          parameters: {
            type: 'object',
            properties: {
              slug: { type: 'string', description: 'The document slug to retrieve' },
            },
            required: ['slug'],
          },
        },
        {
          name: 'verify_doc_hash',
          description: "Verify a document's VCL signature against the ledger",
          parameters: {
            type: 'object',
            properties: {
              slug: { type: 'string', description: 'The document slug to verify' },
            },
            required: ['slug'],
          },
        },
        {
          name: 'search_cloudbrain',
          description:
            'Unified semantic search over Camelot Canonical Docs, MemCastle KNN vectors, and Twin-Brain (NotebookLM + Open-Notebooks)',
          parameters: {
            type: 'object',
            properties: {
              knight: {
                type: 'string',
                description: 'Target Knight Persona (e.g., ANYA_OMEGA, SIR_BORIS)',
              },
              query: {
                type: 'string',
                description: 'Search query or natural language prompt',
              },
              scope: {
                type: 'string',
                enum: ['all', 'canonical', 'cloudbrain', 'memcastle'],
                description: 'Search scope filter',
              },
            },
            required: ['query'],
          },
        },
        {
          name: 'cloudbrain_status',
          description: 'Retrieve live telemetry for connected 2-Mind CloudBrain and MemCastle engines',
          parameters: {
            type: 'object',
            properties: {},
          },
        },
      ],
    },
  },
};

export interface CanonicalDocRecord {
  docId: string;
  date: string;
  title: string;
  strand: string;
  reference: string;
  summary: string;
  invariants: string[];
  htmxSnippet: string;
  vclHash: string;
}

const RAW_CANONICAL_DOCS: Record<string, Omit<CanonicalDocRecord, 'vclHash'>> = {
  'brand-integration': {
    docId: 'BRAND-001',
    date: '2026-10-04',
    title: 'Brand Architecture: Invisioned → Agentic Systems → Camelot-OS',
    strand: 'Canonical Triad (htmx-docs.vercel.app)',
    reference: 'https://htmx-docs.vercel.app/docs/brand-integration',
    summary:
      'Three-tier sovereign lineage: Invisioned Marketing Inc. (enterprise anchor & IP governance) → Agentic Systems (cognitive software methodology) → Camelot-OS (concrete sovereign operating system & execution plane).',
    invariants: [
      'Invisioned // Agentic Systems anchors brand governance, Obsidian Void (#050505), Cinzel engraved headings, and Luxora Gold (#D4AF37).',
      'Local + Cloud capability indicator surfaces runtime posture transparently across edge and VPS Hub planes.',
      'All UI projections derive exclusively from authoritative server state and cryptographic receipts.',
    ],
    htmxSnippet: `<a href="#"
  hx-get="/docs/brand-integration"
  hx-target="#content"
  hx-push-url="true"
>Brand Architecture</a>`,
  },
  'getting-started': {
    docId: 'DOC-001',
    date: '2026-10-04',
    title: 'Getting Started — HTMX Docs Engine (N011 & N012)',
    strand: 'Strand 1 Hypermedia (htmx-docs.vercel.app)',
    reference: 'https://htmx-docs.vercel.app/docs/getting-started',
    summary:
      'Validates YAML front matter, enforces Wave 0 Interface Freeze (docId + Title required), converts content into escaped HTML fragments, and swaps them into aria-live="polite" targets without client state bloat.',
    invariants: [
      'Declarative hx-get / hx-post / hx-trigger / hx-target / hx-swap hypermedia controls.',
      'Dynamic containers (#search-results, #content, #mcp-hud) declare aria-live="polite".',
      'Unified search supports scopes: all, canonical (Docs), cloudbrain (Brain), and memcastle (Vector).',
      'WebMCP manifest served at /.well-known/mcp.json (N210/N211) alongside WebGPU WGSL tensor offload (N220/N222).',
    ],
    htmxSnippet: `<input type="search"
  id="search-query"
  name="q"
  hx-post="/api/cloudbrain/search"
  hx-include="[name='scope']:checked"
  hx-trigger="keyup changed delay:400ms"
  hx-target="#search-results"
/>`,
  },
  architecture: {
    docId: 'DOC-002',
    date: '2026-10-04',
    title: 'Conform: Full-Stack Architecture & Implementation Specification',
    strand: 'L2 SAD/TDD/LLDD Continuum (3.1.0-PROD-CONFORMED)',
    reference: 'https://htmx-docs.vercel.app/docs/architecture',
    summary:
      'CAMELOT-OS-MASTER-SUITE-vMAX-20261004 (Baseline SHA-256: 9cc4de4e / 7b00fffa). Bridges autonomous agent planning with mathematically verified, auditable execution through the 11-stage convergence invariant.',
    invariants: [
      'Business Intent -> Product Requirement -> Typed Proposal (Anya) -> Policy Decision (Sentinel) -> Immutable Effect Manifest -> Human Approval (Excalibur).',
      'Capability Lease -> Bounded Native/WASM Execution (Moon) -> Independent Verification (Gideon) -> Cryptographic Hash Chain (Ledger) -> Verified UI Projection (World Tree / HTMX).',
      'WebMCP & Agent-Native Surface (DOC-002 Conformance) binds /.well-known/mcp.json, /api/mcp, and /api/cloudbrain/search.',
      'Strand 2 offloads 64-dim cosine similarity via COSINE_SIMILARITY_WGSL (@workgroup_size(64)) across Capability Profiles A/B/C.',
    ],
    htmxSnippet: `<input type="text"
  name="cmd"
  placeholder="Execute Runic Symbolect (e.g., //OPTIMIZE)..."
  hx-post="/api/mcp"
  hx-target="#mcp-stream"
  hx-swap="innerHTML"
/>`,
  },
  'wave-0': {
    docId: 'WAVE-0',
    date: '2026-10-04',
    title: 'Wave 0 Interfaces & Interface Freeze',
    strand: 'Canonical Interface Contract',
    reference: 'https://htmx-docs.vercel.app/docs/wave-0',
    summary:
      'Defines the frozen boundary contracts required before downstream execution: frontmatter docId + title validation, immutable manifest digests, and typed WebMCP tool schemas.',
    invariants: [
      'Every canonical document carries an immutable docId and VCL SHA-256 digest verifiable via /api/docs/:doc/verify.',
      'Both form-encoded (application/x-www-form-urlencoded) and JSON requests are accepted on /api/cloudbrain/search and /api/mcp.',
      'HX-Request: true automatically negotiates semantic HTML fragment responses.',
    ],
    htmxSnippet: `<a href="#"
  hx-get="/docs/wave-0"
  hx-target="#content"
  hx-push-url="true"
>Wave 0 Interfaces</a>`,
  },
  'twin-brain': {
    docId: 'TWIN-001',
    date: '2026-12-11',
    title: '2-Mind CloudBrain & Twin-Brain Authority Fencing',
    strand: 'NotebookLM Evidence <-> Open-Notebooks Sovereign',
    reference: '.github/workflows/twin-brain-fencing.yml · https://htmx-docs.vercel.app/',
    summary:
      'Separates cognition across two fenced minds: Mind 1 (NotebookLM via notebooklm-mcp-cli v0.11.2, trust class external_provider_evidence, authority=false) and Mind 2 (Open-Notebooks sovereign local research brain).',
    invariants: [
      'Mind 1 (NotebookLM) produces external provider evidence packets and can NEVER self-promote into authority.',
      'Mind 2 (Open-Notebooks) stores tenant-scoped notebooks, sources, and promoted sovereign capsules.',
      'Every promotion checks the active Authority Epoch; stale-epoch packets are fenced (HTTP 409) and logged.',
      'Every CRDT sync and promotion emits an immutable SHA-256 receipt in the Provenance Ledger.',
    ],
    htmxSnippet: `<button
  hx-post="/api/mcp"
  hx-vals='{"cmd":"//CLOUDBRAIN_SYNC"}'
  hx-target="#mcp-stream"
  hx-swap="innerHTML"
>Reconcile Twin-Brain CRDT</button>`,
  },
  verification: {
    docId: 'VERIFY-003',
    date: '2026-12-11',
    title: 'Checkpoint 3: Canonical HTMX 2-Strand Semantic & A11y Gate',
    strand: 'Evidence Before Assertions',
    reference: '.agent/verification.md · https://htmx-docs.vercel.app/',
    summary:
      'Every hypermedia endpoint must pass semantic DOM validation, accessible aria-live="polite" output, safe HTML escaping, WebMCP manifest presence, and zero-drift provenance logging.',
    invariants: [
      'All dynamic fragment targets specify aria-live="polite".',
      'No Redux/Zustand/MobX client state duplication of server authority.',
      'Server-rendered fragments escape all untrusted fields before emitting HTML.',
      'GET /api/htmx/status and GET /.well-known/mcp.json verify Checkpoint 3 and N210/N211 live.',
    ],
    htmxSnippet: `<section
  hx-get="/api/htmx/status"
  hx-trigger="load"
  aria-live="polite"
></section>`,
  },
  'design-blueprint': {
    docId: 'DESIGN-004',
    date: '2026-12-12',
    title: 'DESIGN.md — Dual-Mode Public Portfolio & Admin PWA Ecosystem Shell',
    strand: 'Obsidian Spire × Purple/Cyan Glassmorphism · SSI Architecture',
    reference: 'design.md · Invisioned Marketing · Camelot-OS',
    summary:
      'Complete UI/UX audit and developer blueprint uniting the Public Portfolio showcase (3D hero, skills matrix, filterable case studies, timeline, validated contact intake) with the Admin Dashboard CMS (SVG analytics charts, Stripe/PayPal payments, project CRUD, lead inbox, and live SSI JSON/HTML slot endpoints).',
    invariants: [
      'Dual-mode App Shell switches seamlessly between Public Portfolio and Admin Shell while enforcing Excalibur Bio-Auth for sensitive deletes and payment settlements.',
      'Fuses Obsidian Spire Sovereign Gold (#d4af37) with Neon Purple (#8b5cf6) and Cyan (#06b6d4) glassmorphism tokens (--glass-bg, --glass-blur, --border-highlight).',
      'All workspace headers render WorkspaceHeaderBanner and all modals use BrandedModalFrame with official Invisioned Marketing logo, citadel backdrop, and crown crest.',
      'SSI endpoints (/api/ssi/slots/:slotName) return typed JSON schemas alongside safely escaped semantic HTML fragments with aria-live="polite".',
    ],
    htmxSnippet: `<section
  hx-get="/api/ssi/slots/project-cards"
  hx-trigger="load"
  aria-live="polite"
></section>`,
  },
};

export const CANONICAL_DOC_CONTENT: Record<string, CanonicalDocRecord> = Object.fromEntries(
  Object.entries(RAW_CANONICAL_DOCS).map(([slug, doc]) => [
    slug,
    {
      ...doc,
      vclHash: sha256Short(`${slug}:${doc.docId}:${doc.title}:${doc.summary}`),
    },
  ]),
);

export const CANONICAL_DOCS: CanonicalDocSummary[] = Object.entries(CANONICAL_DOC_CONTENT).map(
  ([slug, doc]) => ({
    slug,
    docId: doc.docId,
    title: doc.title,
    strand: doc.strand,
    reference: doc.reference,
    vclHash: doc.vclHash,
  }),
);

export const EXCALIBUR_AUTH_MANIFEST = {
  id: 'excalibur-auth',
  name: 'Excalibur Sovereign Authenticity Gate',
  riskTier: 'L5' as const,
  encryption: 'AES-256-GCM + Ed25519 + Salted SHA-256',
  challengePhrase: "Dreams don't come true, visions do",
  targetDevice: 'Samsung Galaxy S26 Sovereign Terminal',
  headerKey: 'X-Camelot-Lease-ID',
  ttlSeconds: 86400,
  stepUpRequiredTiers: ['L4', 'L5'] as ('L4' | 'L5')[],
};

export const INITIAL_NODES: NodeRecord[] = [
  {
    id: 'vps-hub-cybertronia',
    name: 'VPS Hub #001 (Cybertronia)',
    role: 'Primary Control Plane & Sentinel Authority',
    status: 'ACTIVE',
    ip: '10.0.0.1',
    load: 14.2,
    lastSeen: new Date().toISOString(),
    coordinates: { x: 0, y: 0 },
  },
  {
    id: 'edge-rust-dsp',
    name: 'Audio DSP Node (Kickbox Edge)',
    role: '24-bit Audio Physics & Mastering Verifier',
    status: 'online',
    ip: '10.0.0.2',
    load: 6.8,
    lastSeen: new Date().toISOString(),
  },
  {
    id: 'auth-go-gateway',
    name: 'Camelot Registry & Bifrost Gateway',
    role: 'mTLS Transport & Nonce Attestation Bridge',
    status: 'syncing',
    ip: '10.0.0.3',
    load: 38.4,
    lastSeen: new Date().toISOString(),
  },
];

export const INITIAL_CARTRIDGES: CartridgeMetadata[] = [
  {
    id: 'pillar-icm',
    code: 'SLOT-01',
    slotCode: 'SLOT-01',
    pillarId: 'pillar_icm',
    kind: 'pillar',
    pinned: true,
    views: ['icm'],
    worldTreeLevel: 'L1',
    name: 'ICM File Hub',
    enterprise: 'Camelot-OS Core',
    tagline: 'Pure File-Sharing ICM · AGENTS.md · Shelves',
    category: 'Core Kernel Pillar',
    riskTier: 'L1',
    status: 'ACTIVE',
    version: '4.2.0',
    ramFootprintMb: 40,
    description:
      'Pinned pure file-sharing ICM backbone hosting AGENTS.md, Markdown context folders, shared shelves, and cold-agent walk tests.',
    capabilities: ['ICM File Sharing', 'AGENTS.md Routing', 'Walk Test Gate'],
    targetView: 'icm',
  },
  {
    id: 'pillar-empire',
    code: 'SLOT-08',
    slotCode: 'SLOT-08',
    pillarId: 'pillar_empire',
    kind: 'pillar',
    pinned: false,
    views: ['empire'],
    worldTreeLevel: 'L4',
    name: 'Tailscale Empire',
    enterprise: 'Arch-Sovereign Mesh',
    tagline: 'Local OS Node · Bifrost Bridge · Edge Command',
    category: 'Empire Mesh Cartridge',
    riskTier: 'L2',
    status: 'ACTIVE',
    version: '1.0.0',
    ramFootprintMb: 38,
    description:
      '2D + 3D perspective Tailscale Local Empire node selector binding Local OS Node hypervisor, Bifrost Bridge, and Edge Command Center.',
    capabilities: ['Tailscale Triad', '3D Node Selector', 'Bifrost Tenant Gate'],
    targetView: 'empire',
  },
  {
    id: 'pillar-knight-carousel',
    code: 'SLOT-09',
    slotCode: 'SLOT-09',
    pillarId: 'pillar_knight_carousel',
    kind: 'pillar',
    pinned: false,
    views: ['knights'],
    worldTreeLevel: 'L2',
    name: 'Knight Carousel',
    enterprise: 'Camelot-OS Forge',
    tagline: 'Avatar Knight Creation & Selection Carousel',
    category: 'Avatar Roster Cartridge',
    riskTier: 'L1',
    status: 'ACTIVE',
    version: '1.0.0',
    ramFootprintMb: 42,
    description:
      'Dedicated tenant Avatar Knight roster cartridge with horizontal 3D selection carousel and quick Knight forging.',
    capabilities: ['Knight Carousel', 'Quick Knight Forge', 'Tenant Roster'],
    targetView: 'knights',
  },
  {
    id: 'pillar-watchtower',
    code: 'SLOT-10',
    slotCode: 'SLOT-10',
    pillarId: 'pillar_watchtower',
    kind: 'pillar',
    pinned: true,
    views: ['watchtower'],
    worldTreeLevel: 'L5',
    name: 'Defense Watchtower',
    enterprise: 'Excalibur Perimeter',
    tagline: 'Zero-Trust Tailscale ACL · Sweeps · Lockdown',
    category: 'Security Perimeter Cartridge',
    riskTier: 'L3',
    status: 'ACTIVE',
    version: '1.0.0',
    ramFootprintMb: 46,
    description:
      'Dedicated Defense Watchtower Cartridge monitoring Tailscale WireGuard ACLs, probe mitigation, and tenant perimeter lockdown.',
    capabilities: ['Zero-Trust Sweeps', 'Perimeter Lockdown', 'Tailscale ACL Audit'],
    targetView: 'watchtower',
  },
  {
    id: 'pillar-google-drive',
    code: 'SLOT-11',
    slotCode: 'SLOT-11',
    pillarId: 'pillar_google_drive',
    kind: 'pillar',
    pinned: false,
    views: ['drive'],
    worldTreeLevel: 'L1',
    name: 'Google Drive',
    enterprise: 'Google Workspace Bridge',
    tagline: 'Drive Explorer · Upload · ICM Markdown Sync',
    category: 'Cloud Storage Cartridge',
    riskTier: 'L2',
    status: 'ACTIVE',
    version: '1.0.0',
    ramFootprintMb: 36,
    description:
      'Client-side Google Drive cartridge for browsing, searching, previewing, uploading, and syncing Markdown files bidirectionally with the ICM File-Sharing Hub.',
    capabilities: ['Google Drive Explorer', 'ICM File Sync', 'Explicit Mutation Gates'],
    targetView: 'drive',
  },
  {
    id: 'pillar-portfolio',
    code: 'SLOT-02',
    slotCode: 'SLOT-02',
    pillarId: 'pillar_portfolio',
    kind: 'pillar',
    pinned: false,
    views: ['portfolio'],
    worldTreeLevel: 'L2',
    name: 'Portfolio & Brand',
    enterprise: 'Invisioned Marketing Inc.',
    tagline: 'Showcase · Leads · Payments',
    category: 'Brand Pillar Cartridge',
    riskTier: 'L3',
    status: 'ACTIVE',
    version: '3.6.0',
    ramFootprintMb: 52,
    description:
      'Hot-swappable public brand showcase, Admin CMS, payment links, and Sovereign Identity studio.',
    capabilities: ['Public Showcase', 'Lead Pipeline', 'SSI Credentials'],
    targetView: 'portfolio',
  },
  {
    id: 'pillar-knights',
    code: 'SLOT-03',
    slotCode: 'SLOT-03',
    pillarId: 'pillar_knights',
    kind: 'pillar',
    pinned: false,
    views: ['worldtree', 'forge', 'media', 'citadel3d'],
    worldTreeLevel: 'L7',
    name: 'Knights & 3D Studio',
    enterprise: 'Camelot-OS Core',
    tagline: 'Tree · 3D Forge · Media · Worlds',
    category: 'Spatial & Media Pillar',
    riskTier: 'L2',
    status: 'ACTIVE',
    version: '4.1.0',
    ramFootprintMb: 128,
    description:
      'Hot-swappable 18-Knight registry, 3D Avatar Knight Forge, Creative Media & Genie 4 Worlds, and Three.js Citadel Game.',
    capabilities: ['18-Knight Cards', '3D Knight Forge', 'Creative Media & Worlds'],
    targetView: 'worldtree',
  },
  {
    id: 'pillar-excalibur',
    code: 'SLOT-04',
    slotCode: 'SLOT-04',
    pillarId: 'pillar_excalibur',
    kind: 'pillar',
    pinned: true,
    views: ['excalibur'],
    worldTreeLevel: 'L6',
    name: 'Excalibur Command',
    enterprise: 'Invisioned Marketing Inc.',
    tagline: 'Defense · ARTEX · World Tree · Gate',
    category: 'Core Authority Pillar',
    riskTier: 'L5',
    status: 'ACTIVE',
    version: '4.2.0',
    ramFootprintMb: 64,
    description:
      'Pinned sovereign command pillar uniting Defense Grid, ARTEX Engine, 7-Level World Tree Cloud-Brain, Tri-Modal Bio-Auth Gate, and Merlin Forge.',
    capabilities: ['Tri-Modal Bio-Auth', 'World Tree Command', 'Defense & ARTEX'],
    targetView: 'excalibur',
  },
  {
    id: 'pillar-compute',
    code: 'SLOT-05',
    slotCode: 'SLOT-05',
    pillarId: 'pillar_compute',
    kind: 'pillar',
    pinned: false,
    views: ['vps', 'bifrost', 'shell'],
    worldTreeLevel: 'L4',
    name: 'Compute & Mesh',
    enterprise: 'Camelot-OS Core',
    tagline: 'Colab GPU · Bifrost · Node Shell',
    category: 'Infrastructure Pillar',
    riskTier: 'L4',
    status: 'ACTIVE',
    version: '3.9.0',
    ramFootprintMb: 76,
    description:
      'Hot-swappable VPS & Colab MCP GPU control plane, Bifrost 4-Router Bridge, and Local Node Shell & Hardware Passports.',
    capabilities: ['Colab MCP GPU', 'Bifrost Mesh', 'Per-Node Local Host'],
    targetView: 'vps',
  },
  {
    id: 'pillar-vault',
    code: 'SLOT-06',
    slotCode: 'SLOT-06',
    pillarId: 'pillar_vault',
    kind: 'pillar',
    pinned: false,
    views: ['intelligence', 'vault', 'kba', 'cloudbrain'],
    worldTreeLevel: 'L5',
    name: 'Vault & Memory',
    enterprise: 'Invisioned // Agentic Systems',
    tagline: 'Gemini Hub · Vault · KBA · CloudBrain',
    category: 'Cognitive Pillar',
    riskTier: 'L3',
    status: 'ACTIVE',
    version: '4.0.1',
    ramFootprintMb: 88,
    description:
      'Hot-swappable cognitive memory pillar hosting Gemini Intelligence Hub, Cartridge Vault, KBA Executive, and 2-Mind CloudBrain.',
    capabilities: ['2-Mind CloudBrain', 'Cartridge Vault', 'Gemini Intelligence'],
    targetView: 'cloudbrain',
  },
  {
    id: 'pillar-voice-citadel',
    code: 'SLOT-07',
    slotCode: 'SLOT-07',
    pillarId: 'pillar_voice_citadel',
    kind: 'pillar',
    pinned: false,
    views: ['voice'],
    worldTreeLevel: 'L7',
    name: 'Voice Citadel & Router',
    enterprise: 'Camelot-OS // Anya_Ω',
    tagline: 'Knights · Zonos · Pipecat · Live',
    category: 'Voice & LLM Router Pillar',
    riskTier: 'L3',
    status: 'ACTIVE',
    version: '4.3.0',
    ramFootprintMb: 148,
    description:
      'Hot-swappable Knight Armor Voice Citadel and Multivoice Router unifying per-Knight voice & 3D armor customization, Zonos 3-Mini emotion cloning, Pipecat & Outspeed pipelines, Jarvis continuous dispatch, and Gemini Live audio.',
    capabilities: ['Multivoice LLM Router', 'Zonos 3-Mini Emotion', 'Pipecat · Outspeed · Jarvis'],
    targetView: 'voice',
  },
  {
    id: 'excalibur-ecc',
    code: 'CART-EXCAL-01',
    kind: 'enterprise',
    worldTreeLevel: 'L6',
    name: 'Excalibur Command & Bio-Auth Gate',
    enterprise: 'Invisioned Marketing Inc.',
    tagline: 'Tri-Modal Sovereign Step-Up & Immutable Manifest Approval',
    category: 'Security & Governance',
    riskTier: 'L5',
    status: 'ACTIVE',
    version: '3.4.1',
    ramFootprintMb: 42,
    description:
      'Enforces Face Vector + Voiceprint + S26 Nonce Device Binding and issues Sentinel capability leases bound to exact effect-manifest digests.',
    capabilities: ['Tri-Modal Bio-Auth', 'Digest Binding', 'Sentinel Lease Issuance'],
    targetView: 'excalibur',
  },
  {
    id: 'ecosystem-pwa',
    code: 'CART-TREE-02',
    kind: 'enterprise',
    worldTreeLevel: 'L4',
    name: 'World Tree & Bifrost Ecosystem',
    enterprise: 'Camelot-OS Core',
    tagline: '18-Knight Swarm Topology & Hermes/Heimdall Bridge Realms',
    category: 'Control Plane',
    riskTier: 'L1',
    status: 'ACTIVE',
    version: '2.0.0',
    ramFootprintMb: 36,
    description:
      'Real-time SSE projection of the Sovereign Authority Chain, Bifrost realms (P0–P4), and edge node inventory under the 4096 MB RAM ceiling.',
    capabilities: ['World Tree HUD', 'Bifrost Realms', 'Offline Workbox Cache'],
    targetView: 'worldtree',
  },
  {
    id: 'cloudbrain-twin',
    code: 'CART-BRAIN-03',
    kind: 'enterprise',
    worldTreeLevel: 'L5',
    name: '2-Mind CloudBrain & Canonical HTMX',
    enterprise: 'Invisioned // Agentic Systems',
    tagline: 'NotebookLM Evidence + Open-Notebooks + htmx-docs.vercel.app',
    category: 'Cognitive Fabric',
    riskTier: 'L2',
    status: 'ACTIVE',
    version: '3.4.1',
    ramFootprintMb: 54,
    description:
      'Twin-Brain Epoch Fencing between NotebookLM and Open-Notebooks, /.well-known/mcp.json WebMCP tools, scoped search, and WGSL cosine offload.',
    capabilities: ['Epoch Fencing', 'WebMCP 5-Tool Surface', 'WGSL Compute Offload'],
    targetView: 'cloudbrain',
  },
  {
    id: 'kba-executive',
    code: 'CART-KBA-04',
    kind: 'enterprise',
    worldTreeLevel: 'L2',
    name: 'KBA Executive Suite',
    enterprise: 'Kickbox Audio',
    tagline: 'Tenant-Scoped Mastering Envelopes & Executive Operations',
    category: 'Enterprise Operations',
    riskTier: 'L4',
    status: 'UNLOCKED',
    version: '2.4.0',
    ramFootprintMb: 48,
    description:
      'Manages encrypted audio evidence envelopes for info@kickboxaudio.com with Gideon digest verification and 25-Knight operational divisions.',
    capabilities: ['Audio Evidence Digests', 'Gideon Verification', 'Tenant Isolation'],
    targetView: 'kba',
  },
  {
    id: 'digital-factory',
    code: 'CART-MIDAS-05',
    kind: 'enterprise',
    worldTreeLevel: 'L3',
    name: 'Digital Factory & Midas Loop',
    enterprise: 'Invisioned Marketing Inc.',
    tagline: 'Autonomous Lead Qualification, Pitch Forge & Client Pipeline',
    category: 'Revenue Engine',
    riskTier: 'L3',
    status: 'UNLOCKED',
    version: '1.9.0',
    ramFootprintMb: 38,
    description:
      'Executes structured B2B client audits, inbound lead scoring, and Excalibur-gated outbound proposals for Invisioned Marketing Inc.',
    capabilities: ['Midas Lead Triage', 'Proposal DAGs', 'Head Artworks Catalog Sync'],
    targetView: 'vault',
  },
  {
    id: '1vizion-rcrds',
    code: 'CART-VIZION-06',
    kind: 'enterprise',
    worldTreeLevel: 'L1',
    name: '1VIZION RCRDS Distribution',
    enterprise: '1VIZION RCRDS',
    tagline: 'UPC/ISRC Binding, 3000×3000 Artwork Verification & Sealing',
    category: 'Audio & Distribution',
    riskTier: 'L3',
    status: 'LOCKED',
    version: '1.6.2',
    ramFootprintMb: 44,
    description:
      'Automates audio mastering specs, ISRC/UPC metadata registration, 3000×3000px artwork compliance, and Records Unchained 71228 sealing.',
    capabilities: ['UPC/ISRC Binding', '3000×3000 Art Audit', 'Release Ledger Seal'],
    targetView: 'vault',
  },
  {
    id: 'agent-video-toolkit',
    code: 'CART-VIDEO-07',
    kind: 'enterprise',
    worldTreeLevel: 'L4',
    name: 'Agent Video Toolkit',
    enterprise: 'Digital Samba · Camelot Media',
    tagline: 'Remotion-Style Multi-Scene Composer, TTS & WebM Export',
    category: 'Programmatic Video Engine',
    riskTier: 'L4',
    status: 'LOCKED',
    version: '1.2.0',
    ramFootprintMb: 112,
    description:
      'Vault-guarded programmatic video production studio compiling multi-scene storyboards, brand overlays, transitions, Gemini TTS narration with soundtrack ducking, and WebM exports.',
    capabilities: ['Storyboard Compiler', 'Brand & Transition Layers', 'Voice Ducking & WebM'],
    targetView: 'agent-video',
  },
];

export const INITIAL_GUILD_CONTRACTS: GuildContract[] = [
  {
    id: 'gld_001',
    title: 'Midas Loop Inbound Lead Qualification Pipeline',
    sponsor: 'Invisioned Marketing Inc.',
    payout: '$2,400 · Sovereign Credit',
    difficulty: 'Sovereign',
    timeEstimate: '4h',
    status: 'OPEN',
    assignedKnight: 'Malik',
    dagSteps: [
      'Ingest inbound Cleveland SMB prospects into Open-Notebooks',
      'Compile proposal manifest via Anya for L3 review',
      'Seal outbound pitch packet with SHA-256 receipt',
    ],
    receiptHash: null,
  },
  {
    id: 'gld_002',
    title: '1VIZION RCRDS — Release 71228 UPC/ISRC Seal',
    sponsor: '1VIZION RCRDS',
    payout: '$1,850 · Master Royalty',
    difficulty: 'Knight-Tier',
    timeEstimate: '2h',
    status: 'CLAIMED',
    assignedKnight: 'Gideon',
    dagSteps: [
      'Verify 24-bit WAV mastering loudness & digest',
      'Validate 3000×3000px cover art dimensions & color space',
      'Emit final Records Unchained 71228 provenance receipt',
    ],
    receiptHash: null,
  },
  {
    id: 'gld_003',
    title: 'Cybertronia 4 GB Edge Cgroup & Twin-Brain Audit',
    sponsor: 'Camelot-OS Core',
    payout: '$3,100 · Arch-Sage Bounty',
    difficulty: 'Arch-Sage',
    timeEstimate: '6h',
    status: 'OPEN',
    assignedKnight: 'Sir Boris',
    dagSteps: [
      'Confirm RSS working set stays below 480 MB floor',
      'Verify stale NotebookLM epoch packets fence with HTTP 409',
      'Validate /.well-known/mcp.json & Checkpoint 3 HTML gates',
    ],
    receiptHash: null,
  },
  {
    id: 'gld_004',
    title: 'Head Artworks LLC — Artisan Inventory Sync',
    sponsor: 'Head Artworks LLC',
    payout: '$1,200 · Commerce Sprint',
    difficulty: 'Knight-Tier',
    timeEstimate: '3h',
    status: 'SEALED',
    assignedKnight: 'Sir Codex',
    dagSteps: [
      'Normalize physical product SKU schema',
      'Generate signed listing manifests',
      'Reconcile order ledger hashes',
    ],
    receiptHash: sha256Short('gld_004:head-artworks:sealed'),
  },
];

export const INITIAL_VPS_ASPECTS: VpsHubAspect[] = [
  {
    id: 'aspect_multivoice',
    name: 'Multivoice Router & Gemini Live Aoede S2S',
    subsystem: 'audio_telemetry',
    enabled: true,
    ports: [7680, 7682],
    healthEndpoint: '/api/health',
    systemdUnit: 'multivoice-router.service',
    description: 'Duplex real-time audio routing with LMCache KV cache acceleration.',
    status: 'SIMULATED',
  },
  {
    id: 'aspect_honcho',
    name: 'Honcho Self-Hosted Metamemory Store',
    subsystem: 'metamemory_l4',
    enabled: true,
    ports: [8000],
    healthEndpoint: '/v1/health',
    systemdUnit: 'honcho-hermes.service',
    description: 'Hermes Prime autonomous dialectic L4 memory and session persistence.',
    status: 'SIMULATED',
  },
  {
    id: 'aspect_bifrost_mobile',
    name: 'Bifrost Gateway & Mobile Mesh Bridge',
    subsystem: 'mesh_transport',
    enabled: true,
    ports: [3001, 8095],
    healthEndpoint: '/health',
    systemdUnit: 'bifrost-gateway.service',
    description: 'Governed transport plane and Excalibur S26 Ultra telemetry SSE.',
    status: 'HEALTHY',
  },
  {
    id: 'aspect_task_dag',
    name: 'Task DAG & Ouroboros Scheduling Engine',
    subsystem: 'task_scheduler',
    enabled: true,
    ports: [9000],
    healthEndpoint: '/api/dag/health',
    systemdUnit: 'task-scheduler.service',
    description: 'Mission execution DAG conforming to task-dag.schema.json.',
    status: 'HEALTHY',
  },
  {
    id: 'aspect_heimdall',
    name: 'Sir Heimdall Zero-Trust Perimeter Lock',
    subsystem: 'security_mtls',
    enabled: true,
    ports: [3001, 8095, 7680],
    healthEndpoint: '/api/heimdall/lock',
    systemdUnit: 'heimdall-perimeter.service',
    description: 'Tailscale0 strict mTLS and Ed25519 capability lease enforcement.',
    status: 'HEALTHY',
  },
  {
    id: 'aspect_colab_mcp',
    name: 'Google Colab MCP Cloud GPU Bridge',
    subsystem: 'gpu_compute_mcp',
    enabled: true,
    ports: [11434, 8188],
    healthEndpoint: '/api/colab-mcp/state',
    systemdUnit: 'camelot-colab-mcp.service',
    description:
      'Bridges local AI agents (Gemini CLI, Antigravity, Claude Code, Codex, Cursor) to NVIDIA T4/L4/A100/H100 Colab GPUs via uvx colab-mcp.',
    status: 'HEALTHY',
  },
];

export const INTEGRATION_CRYSTAL: IntegrationCrystalEntry[] = [
  {
    id: 'QtScrcpy',
    repository: 'https://github.com/Cyberdad247/QtScrcpy',
    sourceRole: 'Android display mirroring and UI input control',
    hubDisposition: 'device-action-cartridge',
    authority: 'none',
    requirements: ['device-identity', 'device-action-lease', 'exact-manifest', 'current-authority-epoch'],
  },
  {
    id: 't3code',
    repository: 'https://github.com/Cyberdad247/t3code',
    sourceRole: 'Full-stack compiler and IDE scaffolding',
    hubDisposition: 'compiler-cartridge',
    authority: 'none',
    requirements: ['lease-scoped-worktree'],
  },
  {
    id: 'jcode',
    repository: 'https://github.com/Cyberdad247/jcode',
    sourceRole: 'AST parsing and code analysis/execution',
    hubDisposition: 'ast-analysis-cartridge',
    authority: 'none',
    requirements: ['Wasmtime trusted Pill', 'Firecracker untrusted evaluation'],
  },
  {
    id: 'skillscript',
    repository: 'https://github.com/Cyberdad247/skillscript',
    sourceRole: 'Executable skill definitions and scripting',
    hubDisposition: 'signed-versioned-skill-candidate',
    authority: 'none',
    requirements: ['may_self_promote: false', 'may_mutate_binding_truth: false'],
  },
  {
    id: 'fonoster',
    repository: 'https://github.com/Cyberdad247/fonoster',
    sourceRole: 'Programmable telephony and voice routing',
    hubDisposition: 'communications-cartridge',
    authority: 'none',
    requirements: ['consent-policy', 'suppression-policy', 'provider-verification', 'receipt'],
  },
  {
    id: 'Multivoice-router',
    repository: 'https://github.com/Cyberdad247/Multivoice-router',
    sourceRole: 'Multi-persona duplex voice routing',
    hubDisposition: 'governed-bifrost-handoff',
    authority: 'none',
    requirements: ['bifrost/1 envelope', 'Heimdall admission'],
  },
  {
    id: 'Graphiti',
    repository: 'https://github.com/Cyberdad247/Camelot-VPS',
    sourceRole: 'Optional adapter / migration source',
    hubDisposition: 'optional-adapter-or-migration-source',
    authority: 'none',
    requirements: ['p0_authority_memory: false', 'binding_p0_replacement: SQLite-VSS'],
  },
  {
    id: 'googlecolab/colab-mcp',
    repository: 'https://github.com/googlecolab/colab-mcp',
    sourceRole: 'Official MCP bridge to Google Colab NVIDIA cloud GPU runtimes',
    hubDisposition: 'cloud-gpu-compute-cartridge',
    authority: 'none',
    requirements: [
      'notifications/tools/list_changed',
      'uvx git+https://github.com/googlecolab/colab-mcp',
      'idle-cu-disconnect-guard',
      'receipt-logged-dispatch',
    ],
  },
  {
    id: 'RinDig/icm-architect',
    repository: 'https://github.com/RinDig/icm-architect',
    sourceRole: 'Interpretable Context Methodology — folder structure as agent architecture',
    hubDisposition: 'sovereign-workspace-spine',
    authority: 'none',
    requirements: [
      'AGENTS.md <= 60 lines',
      'stage-CONTEXT.md contracts',
      'check.md human/excalibur gates',
      'cold-agent-walk-test',
    ],
  },
  {
    id: 'BaaRai/ARTEX',
    repository: 'https://github.com/BaaRai/ARTEX',
    sourceRole: 'Autonomous multi-agent penetration testing engine with dual asset/exploration graphs & MITM traffic receipts',
    hubDisposition: 'excalibur-offensive-defense-engine',
    authority: 'none',
    requirements: [
      'dual-graph-exploration-anchors',
      'mitm-http-evidence-poe',
      'argv-prefix-interception-gate',
      'excalibur-bio-auth-override-guard',
    ],
  },
  {
    id: 'zed-industries/gpui',
    repository: 'https://github.com/zed-industries/gpui',
    sourceRole: 'Rust GPU-accelerated hybrid retained/immediate UI framework (120 FPS / 8.33ms budget)',
    hubDisposition: 'native-desktop-node-shell-blueprint',
    authority: 'none',
    requirements: [
      'retained-entity-notify-pattern',
      'compositor-only-web-transitions',
      'future-native-rust-node-client',
    ],
  },
  {
    id: 'shintemy/findskills-cli',
    repository: 'https://github.com/shintemy/findskills-cli',
    sourceRole: 'FindSkills discovery CLI & MCP API client indexing 118,000+ community AI agent skills',
    hubDisposition: 'cartridge-vault-skill-discovery-proxy',
    authority: 'none',
    requirements: [
      'ttl-cached-express-proxy',
      'abort-timeout-resilience',
      'artex-prompt-injection-scan',
      'excalibur-bio-auth-promotion-gate',
    ],
  },
];

export const INITIAL_SHADOW_SESSIONS: ShadowSession[] = [
  {
    id: 'shd_001',
    title: 'Shadow Subspace — WASI Pill AST Dry-Run',
    tenant: 'camelot-core',
    sandboxEngine: 'Wasmtime WASI Pill',
    allowR6: false,
    status: 'ACTIVE',
    createdAt: '2026-12-11T11:20:00.000Z',
    sealedAt: null,
    effects: [
      {
        id: 'eff_001',
        kind: 'vfs_diff',
        summary: 'Propose zero-copy VFS preflight manifest patch in isolated shadow worktree',
        riskTier: 'L3',
        status: 'PENDING',
        manifestDigest: sha256Short('shd_001:eff_001:vfs_diff'),
        decidedBy: null,
        decidedAt: null,
      },
      {
        id: 'eff_002',
        kind: 'policy_probe',
        summary: 'Verify CAMELOT_SHADOW_ALLOW_R6=0 blocks untrusted host escalation',
        riskTier: 'L1',
        status: 'APPROVED',
        manifestDigest: sha256Short('shd_001:eff_002:policy_probe'),
        decidedBy: 'Sentinel',
        decidedAt: '2026-12-11T11:22:00.000Z',
      },
    ],
  },
  {
    id: 'shd_002',
    title: 'Firecracker Untrusted Skill Evaluation (skillscript)',
    tenant: 'camelot-core',
    sandboxEngine: 'Firecracker MicroVM (Simulated)',
    allowR6: false,
    status: 'ACTIVE',
    createdAt: '2026-12-11T11:45:00.000Z',
    sealedAt: null,
    effects: [
      {
        id: 'eff_003',
        kind: 'wasm_pill',
        summary: 'Evaluate candidate skillscript bundle with zero binding-truth mutation rights',
        riskTier: 'L4',
        status: 'PENDING',
        manifestDigest: sha256Short('shd_002:eff_003:wasm_pill'),
        decidedBy: null,
        decidedAt: null,
      },
    ],
  },
];

function resolveSafeRouterUrl(envValue: string | undefined, fallback: string): string {
  const candidate = (envValue || '').trim();
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    // fall back to default
  }
  return fallback;
}

export function buildInitialInferenceRouters(): InferenceRouterNode[] {
  return [
    {
      id: 'omni-router',
      name: 'OmniRoute Gateway (Omni-router)',
      role: 'Primary multi-provider matrix & Saltare semantic router ($0 capital ceiling)',
      protocol: 'OpenAI-Compatible (/v1)',
      endpoint: resolveSafeRouterUrl(process.env.OMNIROUTER_URL, 'http://127.0.0.1:20128/v1'),
      healthPath: '/models',
      status: 'unprobed',
      enabled: true,
      quarantined: false,
      priority: 1,
      latencyMs: null,
      lastCheckedAt: null,
      lastError: null,
      capabilities: ['Priority / P2C / Relay', 'omniroute-mcp (25 tools)', 'Kiro · Groq · Cerebras'],
      assignedKnight: 'Sir Hermes',
    },
    {
      id: '9router',
      name: '9Router RTK Scheduler',
      role: 'Token-budgeted subscription pooling, semantic caching, and zero-downtime fallback',
      protocol: 'OpenAI-Compatible (/v1)',
      endpoint: resolveSafeRouterUrl(process.env.NINEROUTER_URL, 'http://127.0.0.1:8079/v1'),
      healthPath: '/models',
      status: 'unprobed',
      enabled: true,
      quarantined: false,
      priority: 2,
      latencyMs: null,
      lastCheckedAt: null,
      lastError: null,
      capabilities: ['RTK Scheduler', 'Prompt Cache', 'Quota Pool Failover'],
      assignedKnight: 'Sir Hermes',
    },
    {
      id: 'bit-router',
      name: 'BitRouter 1.58b SSM Core',
      role: 'Ultra-low-memory 1.58-bit ternary / SSM inference fallback under 4 GB edge ceiling',
      protocol: 'Custom SSM (/api/infer)',
      endpoint: resolveSafeRouterUrl(process.env.BITROUTER_URL, 'http://127.0.0.1:8077/api/infer'),
      healthPath: '',
      status: 'unprobed',
      enabled: true,
      quarantined: false,
      priority: 3,
      latencyMs: null,
      lastCheckedAt: null,
      lastError: null,
      capabilities: ['1.58-bit Quantized', '4 GB Edge Safe', 'Local Offline Fallback'],
      assignedKnight: 'Sir Codex',
    },
    {
      id: 'atlas-inference',
      name: 'Atlas Inference Engine',
      role: 'High-throughput dedicated inference endpoint for long-context & structured tool runs',
      protocol: 'OpenAI-Compatible (/v1)',
      endpoint: resolveSafeRouterUrl(process.env.ATLAS_INFERENCE_URL, 'http://127.0.0.1:8090/v1'),
      healthPath: '/models',
      status: 'unprobed',
      enabled: true,
      quarantined: false,
      priority: 4,
      latencyMs: null,
      lastCheckedAt: null,
      lastError: null,
      capabilities: ['Long-Context Inference', 'Structured Tool Calls', 'Bifrost Ed25519 Signed'],
      assignedKnight: 'Sir Heimdall',
    },
  ];
}

export const VOICE_PERSONAS: VoicePersonaProfile[] = [
  {
    id: 'merlin',
    name: 'Merlin',
    title: 'Arch-Strategist & DAG Compiler',
    division: 'Merlin Orchestrator Plane',
    voiceName: 'Fenrir',
    styleDirection: 'Calm, resonant, authoritative strategist delivering clear operational guidance',
    tagline: 'Synthesizes operator intent into dependency-checked execution DAGs across the Round Table.',
    capabilities: ['Merlin DAG Compilation', 'Risk Tier Classification', 'Council Synthesis'],
  },
  {
    id: 'arthur',
    name: 'Arthur',
    title: 'Sovereign Resolution Arbiter',
    division: 'Authority Chain',
    voiceName: 'Charon',
    styleDirection: 'Measured, noble, dignified executive voice with poised cadence',
    tagline: 'Issues final mission resolution, Authority Epoch promotions, and binding governance verdicts.',
    capabilities: ['Epoch Promotion', 'Final Resolution', 'Sovereign Seal'],
  },
  {
    id: 'anya',
    name: 'Anya',
    title: 'Intent & CloudBrain Oracle',
    division: 'Authority Chain',
    voiceName: 'Kore',
    styleDirection: 'Crisp, articulate, intelligent narrator with warm technical clarity',
    tagline: 'Translates natural-language commands into immutable manifests and WorldTree memory briefs.',
    capabilities: ['Manifest Drafting', '2-Mind CloudBrain', 'Audio Briefings'],
  },
  {
    id: 'heimdall',
    name: 'Sir Heimdall',
    title: 'Bifrost Perimeter Gatekeeper',
    division: 'Core Engineering Vanguard',
    voiceName: 'Puck',
    styleDirection: 'Alert, crisp, disciplined security officer reporting perimeter integrity',
    tagline: 'Guards Ed25519 bifrost/1 envelopes, inference failover quarantine, and Shadow Subspace bounds.',
    capabilities: ['Ed25519 Envelopes', 'Zero-Trust Quarantine', 'Shadow Subspace Guard'],
  },
];

export const INITIAL_MERLIN_DAGS: MerlinDagRun[] = [
  {
    id: 'dag_boot_001',
    intent: 'Verify Camelot-OS Vmax Hypervisor contract baseline and audit Kickbox Audio HITL queue',
    summary: '3-stage sovereign verification graph linking SADD/LLDD v1.2 harness, Bifrost inference failover, and KBA L4 approval.',
    model: 'Baseline Kernel Plan',
    createdAt: '2026-12-11T12:00:00.000Z',
    receiptHash: sha256Short('dag_boot_001:vmax:baseline'),
    nodes: [
      {
        id: 'n1',
        title: 'Execute CAMELOT_OS v1.2 Contract Harness',
        description: 'Validate Ed25519 epoch signature, ALLOW_R6=0, Crystal authority:none, and SHA-256 ledger integrity.',
        assignedKnight: 'Gideon',
        riskTier: 'L1',
        dependsOn: [],
        status: 'COMPILED',
        promotedMissionId: null,
      },
      {
        id: 'n2',
        title: 'Probe Bifrost 4-Router Inference Mesh',
        description: 'Check live availability and Ed25519 envelope admission across Omni-router, 9router, bit-router, and Atlas.',
        assignedKnight: 'Sir Hermes',
        riskTier: 'L2',
        dependsOn: ['n1'],
        status: 'COMPILED',
        promotedMissionId: null,
      },
      {
        id: 'n3',
        title: 'Seal Kickbox Audio Studio B HITL Handoff',
        description: 'Bind Excalibur step-up approval to verified -16.2 LUFS mastering digest for info@kickboxaudio.com.',
        assignedKnight: 'Malik',
        riskTier: 'L4',
        dependsOn: ['n1', 'n2'],
        status: 'COMPILED',
        promotedMissionId: null,
      },
    ],
  },
];

export const INITIAL_KBA_NANOBOTS: KbaNanobotTask[] = [
  {
    id: 'nbot_001',
    tenant: 'info@kickboxaudio.com',
    agent: 'camelot-nanobot · Loudness Auditor',
    objective: 'Verify EBU R128 / -14 LUFS loudness ceiling and SHA-256 hash on Studio B 24-bit WAV master.',
    riskTier: 'L2',
    status: 'SEALED',
    envelopeId: 'env_kba_401',
    receiptHash: sha256Short('nbot_001:kba:sealed'),
    updatedAt: '2026-12-11T07:50:00.000Z',
  },
  {
    id: 'nbot_002',
    tenant: 'info@kickboxaudio.com',
    agent: 'camelot-nanobot · Stem Integrity Runner',
    objective: 'Prepare Bifrost HITL approval manifest for Podcast Episode 42 multi-track broadcast stem.',
    riskTier: 'L4',
    status: 'QUEUED',
    envelopeId: 'env_kba_402',
    receiptHash: null,
    updatedAt: '2026-12-11T08:15:00.000Z',
  },
];

export const ALL_WORKSPACE_SECTIONS: WorkspaceSectionId[] = [
  'icm',
  'empire',
  'knights',
  'watchtower',
  'drive',
  'portfolio',
  'forge',
  'media',
  'agent-video',
  'citadel3d',
  'shell',
  'worldtree',
  'excalibur',
  'voice',
  'bifrost',
  'vps',
  'vault',
  'kba',
  'cloudbrain',
  'intelligence',
];

export const HARDWARE_PRESETS: HardwarePresetDefinition[] = [
  {
    id: 'sovereign-desktop',
    name: 'Sovereign Desktop',
    targetHardware: 'Workstation · Multi-Core GPU · Full HUD',
    ramBudgetMb: 4096,
    compactHud: false,
    summary: 'Enables the complete Obsidian Spire suite across the pure ICM File Hub and all dedicated cartridges (Tailscale Empire, Knight Carousel, Watchtower, Forge, CloudBrain, Voice, and Portfolio).',
    recommendedSections: [
      'icm',
      'empire',
      'knights',
      'watchtower',
      'drive',
      'portfolio',
      'forge',
      'media',
      'citadel3d',
      'shell',
      'worldtree',
      'excalibur',
      'voice',
      'bifrost',
      'vps',
      'vault',
      'kba',
      'cloudbrain',
      'intelligence',
    ],
  },
  {
    id: 's26-ultra-mobile',
    name: 'S26 Ultra Field Terminal',
    targetHardware: 'Samsung Galaxy S26 Ultra · Mobile PWA',
    ramBudgetMb: 2048,
    compactHud: true,
    summary: 'Thumb-focused ICM File Hub, Tailscale Empire selector, Defense Watchtower, Knight Carousel, Google Drive, Voice Citadel, and Bifrost dispatch.',
    recommendedSections: ['icm', 'empire', 'watchtower', 'knights', 'drive', 'portfolio', 'forge', 'shell', 'excalibur', 'voice', 'bifrost', 'worldtree'],
  },
  {
    id: 'bare-metal-edge',
    name: 'Bare-Metal 4 GB Edge',
    targetHardware: 'Cybertronia VPS · Cgroup 4 GB Ceiling',
    ramBudgetMb: 1024,
    compactHud: true,
    summary: 'Lean operational shell focused on ICM Folder Hub, VPS & Colab GPU, Sovereign CLI, Bifrost failover, and Excalibur.',
    recommendedSections: ['icm', 'shell', 'forge', 'vps', 'bifrost', 'excalibur', 'cloudbrain'],
  },
  {
    id: 'kickbox-studio',
    name: 'Kickbox Studio Console',
    targetHardware: 'KBA Mastering Suite · DSP Edge Rack',
    ramBudgetMb: 3072,
    compactHud: false,
    summary: 'Tailored for Kickbox Audio HITL envelopes, Gemini transcription, Multivoice personas, and Excalibur approvals.',
    recommendedSections: ['forge', 'shell', 'kba', 'voice', 'excalibur', 'vault', 'worldtree'],
  },
];

export const INITIAL_NODE_SHELL: NodeShellConfig = {
  profileId: 'node_spire_001',
  ownerName: 'Sovereign Operator',
  nodeLabel: 'Obsidian Spire Node #01',
  hardwarePreset: 'sovereign-desktop',
  accentTheme: 'obsidian-gold',
  enabledSections: [...ALL_WORKSPACE_SECTIONS],
  compactHud: false,
  avatar: {
    name: 'Sir Sovereign Prime',
    callsign: 'EXCAL-SPIRE-01',
    division: 'Authority Chain',
    voicePersonaId: 'arthur',
    armorAlloy: 'obsidian-steel',
    helmStyle: 'sovereign',
    coreColor: 'luxora-gold',
    auraIntensity: 0.78,
    emblemCode: 'SP-01',
  },
  updatedAt: '2026-12-11T18:00:00.000Z',
};

export const INITIAL_MERLIN_FORGE: MerlinForgeState = {
  globalAutonomy: 'Bounded',
  agents: [
    {
      id: 'fag_support_01',
      name: 'Customer Support Agent',
      role: 'Converse',
      description: 'Handles client inquiries, support triage, and Excalibur-gated escalation responses.',
      status: 'Active',
      model: 'gemini-4-hydrogen',
      autonomyLevel: 'Bounded',
      hitlReviewPoints: ['Client Communications', 'Escalation Handling'],
      systemPrompt:
        'You are Converse, the Excalibur-governed client communication Knight operating inside Merlin Forge.',
      temperature: 0.4,
      maxTokens: 1024,
      createdAt: '2026-12-10T14:20:00.000Z',
      lastTestedAt: null,
      lastTestSummary: null,
    },
    {
      id: 'fag_analytics_02',
      name: 'Data Analysis Agent',
      role: 'Insight',
      description: 'Analyzes Nexus data lake telemetry and compiles verifiable campaign performance briefs.',
      status: 'Draft',
      model: 'gemini-4-hydrogen',
      autonomyLevel: 'Supervised',
      hitlReviewPoints: ['Insight Validation', 'Report Approval'],
      systemPrompt:
        'You are Insight, an analytical agent synthesizing Nexus metrics into structured executive summaries.',
      temperature: 0.25,
      maxTokens: 1536,
      createdAt: '2026-12-10T15:10:00.000Z',
      lastTestedAt: null,
      lastTestSummary: null,
    },
    {
      id: 'fag_writer_03',
      name: 'Content Writer',
      role: 'Lexica',
      description: 'Drafts multi-channel marketing copy, release announcements, and campaign briefs for HITL review.',
      status: 'Inactive',
      model: 'gemini-4-hydrogen',
      autonomyLevel: 'Supervised',
      hitlReviewPoints: ['Content Creation', 'Brand Alignment'],
      systemPrompt:
        'You are Lexica, a precision brand copywriter forging crisp, sovereign campaign drafts.',
      temperature: 0.7,
      maxTokens: 2048,
      createdAt: '2026-12-10T16:00:00.000Z',
      lastTestedAt: null,
      lastTestSummary: null,
    },
  ],
  contentItems: [
    {
      id: 'cnt_001',
      title: '10 Digital Marketing Trends for Sovereign Brands',
      contentType: 'Blog Post',
      status: 'Review',
      assignedAgent: 'Lexica',
      brief: 'Long-form authority piece highlighting agentic workflows, zero-trust brand pipelines, and HITL quality gates.',
      body: 'Digital marketing continues to evolve at a rapid pace. Sovereign teams are pairing multi-agent Synapse pipelines with human-in-the-loop Excalibur approvals to ship faster without sacrificing brand voice.',
      updatedAt: '2026-12-11T16:40:00.000Z',
      receiptHash: null,
    },
    {
      id: 'cnt_002',
      title: 'Product Launch Announcement — Obsidian Spire',
      contentType: 'Email',
      status: 'Draft',
      assignedAgent: 'Strategos',
      brief: 'Launch sequence email introducing the Obsidian Spire Node Shell and 3D Avatar Knight architecture.',
      body: 'Introducing the Obsidian Spire Node Shell: forge your 3D Avatar Knight, tailor your command surface, and cross hardware with Ed25519-signed Node Passports.',
      updatedAt: '2026-12-11T17:15:00.000Z',
      receiptHash: null,
    },
    {
      id: 'cnt_003',
      title: 'Summer Studio Mastering Promotion',
      contentType: 'Social Post',
      status: 'Approved',
      assignedAgent: 'Connecta',
      brief: 'Kickbox Audio Studio B social campaign announcing 24-bit mastering turnaround slots.',
      body: 'Studio B mastering slots are open. Verified -14 LUFS loudness delivery with cryptographic proof envelopes via Kickbox Audio.',
      updatedAt: '2026-12-11T18:05:00.000Z',
      receiptHash: sha256Short('cnt_003:approved'),
    },
  ],
  synapseNodes: [
    { id: 'syn_1', kind: 'agent', label: 'Strategos', subtitle: 'Strategic Planning', x: 8, y: 24 },
    { id: 'syn_2', kind: 'agent', label: 'Lexica', subtitle: 'Content Creation', x: 32, y: 18 },
    { id: 'syn_3', kind: 'symbolect', label: 'Human Review', subtitle: 'Oculus HITL Gate', x: 56, y: 26 },
    { id: 'syn_4', kind: 'agent', label: 'Optimus', subtitle: 'Campaign Optimization', x: 80, y: 18 },
    { id: 'syn_5', kind: 'symbolect', label: 'Approve', subtitle: 'Excalibur Dispatch', x: 80, y: 66 },
  ],
  synapseEdges: [
    { id: 'edge_1', from: 'syn_1', to: 'syn_2', condition: 'Brief Ready' },
    { id: 'edge_2', from: 'syn_2', to: 'syn_3', condition: 'Draft Complete' },
    { id: 'edge_3', from: 'syn_3', to: 'syn_4', condition: 'Approved' },
    { id: 'edge_4', from: 'syn_4', to: 'syn_5', condition: 'ROI Verified' },
  ],
  dataSources: [
    {
      id: 'ds_ga4',
      name: 'Google Analytics',
      provider: 'Google Analytics 4',
      accountId: 'GA-12345',
      status: 'Connected',
      lastSyncedAt: '2026-12-11T17:42:00.000Z',
      recordsSynced: 14820,
    },
    {
      id: 'ds_meta',
      name: 'Meta Ads',
      provider: 'Meta Marketing API',
      accountId: 'META-67890',
      status: 'Disconnected',
      lastSyncedAt: null,
      recordsSynced: 0,
    },
  ],
  oculusReviews: [
    {
      id: 'ocr_001',
      title: 'Blog Post Review',
      agentRole: 'Lexica',
      priority: 'High',
      summary: 'Review blog post about digital marketing trends before external publication.',
      draftExcerpt:
        'Digital marketing continues to evolve at a rapid pace. In this article, we explore sovereign AI workflows paired with human approval gates...',
      status: 'Pending',
      createdAt: '2026-12-12T03:12:32.000Z',
      promotedMissionId: null,
      receiptHash: null,
    },
    {
      id: 'ocr_002',
      title: 'Campaign Launch Approval',
      agentRole: 'Strategos',
      priority: 'Medium',
      summary: 'Approve new email campaign sequence for Obsidian Spire product launch.',
      draftExcerpt:
        'Three-touch executive launch brief targeting creative studios and sovereign infrastructure leads.',
      status: 'Pending',
      createdAt: '2026-12-12T01:42:32.000Z',
      promotedMissionId: null,
      receiptHash: null,
    },
    {
      id: 'ocr_003',
      title: 'Budget Adjustment',
      agentRole: 'Optimus',
      priority: 'Low',
      summary: 'Review proposed budget reallocation across Meta Ads and high-intent search.',
      draftExcerpt:
        'Shift 15% of display allocation toward high-converting studio mastering lead segments.',
      status: 'Pending',
      createdAt: '2026-12-11T22:42:32.000Z',
      promotedMissionId: null,
      receiptHash: null,
    },
  ],
};

export const INITIAL_PORTFOLIO_CMS: PortfolioCmsState = {
  profile: {
    brandName: 'Invisioned Marketing',
    architectName: 'VaShawn O. Head',
    roleTitle: 'Digital Experience & Agentic Systems Architect',
    tagline:
      'Crafting futuristic digital experiences, sovereign AI ecosystems, and spatial web products that feel effortless to use.',
    storyHeadline: 'Passionate about creating meaningful digital experiences',
    bio: 'Founder of Invisioned Marketing — Agentic Systems Consulting and chief architect of Camelot-OS. I help creative founders, agencies, and modern enterprises turn complex ideas into clear, high-impact digital platforms with intuitive interfaces, crisp visual storytelling, and rock-solid engineering.',
    location: 'Cleveland, OH · Global Remote',
    availabilityLabel: 'Available for Select Projects & Advisory',
    contactEmail: 'architect@invisionedmarketing.com',
    contactPhone: '+1 (216) 555-0194',
    portraitUrl: 'preset:brand-logo',
    heroVisualMode: 'crystal-cube',
    metrics: [
      { label: 'Years Experience', value: '8+', note: 'Product, Brand & Systems' },
      { label: 'Projects Delivered', value: '120+', note: 'Web, 3D & AI Platforms' },
      { label: 'Enterprise Clients', value: '38+', note: 'Global Studios & Brands' },
      { label: 'Client Satisfaction', value: '100%', note: 'Verified Delivery Record' },
    ],
    journeyMilestones: [
      { id: 'jm_1', year: '2019', label: 'Brand & UI/UX Studio', caption: 'Visual systems & agency craft' },
      { id: 'jm_2', year: '2021', label: 'Interactive WebGL & Media', caption: '3D product experiences' },
      { id: 'jm_3', year: '2023', label: '1VIZION & Audio Platforms', caption: 'Creator & studio tooling' },
      { id: 'jm_4', year: '2024', label: 'Invisioned Marketing', caption: 'Agentic Systems Consulting' },
      { id: 'jm_5', year: 'Present', label: 'Camelot-OS Ecosystem', caption: 'Dual-Mode Sovereign PWA' },
    ],
  },
  categories: ['Agentic AI', 'Spatial 3D', 'Audio & Media', 'PWA Architecture'],
  skills: [
    {
      id: 'sk_agentic',
      name: 'Agentic AI & Automation',
      category: 'AI & Governance',
      proficiency: 98,
      detail: 'Human-in-the-loop AI workflows, multi-agent strategy, and safe automated operations.',
    },
    {
      id: 'sk_ts_pwa',
      name: 'React, TypeScript & PWAs',
      category: 'Frontend & 3D',
      proficiency: 96,
      detail: 'Fast, mobile-ready web apps that install cleanly on phones and desktops with offline support.',
    },
    {
      id: 'sk_design_sys',
      name: 'UI/UX & Brand Systems',
      category: 'Design & Brand',
      proficiency: 95,
      detail: 'High-contrast dark glassmorphism, effortless navigation, and cohesive visual identity.',
    },
    {
      id: 'sk_hypervisor',
      name: 'Full-Stack & Cloud APIs',
      category: 'Architecture',
      proficiency: 94,
      detail: 'Reliable Node.js backends, real-time live updates, and secure authentication.',
    },
    {
      id: 'sk_mesh',
      name: 'Multi-Model AI Routing',
      category: 'AI & Governance',
      proficiency: 93,
      detail: 'Resilient AI routing across multiple models with automatic zero-downtime failover.',
    },
    {
      id: 'sk_webgl',
      name: 'Three.js & 3D Experiences',
      category: 'Frontend & 3D',
      proficiency: 92,
      detail: 'Interactive 3D models, lighting, and visual showcases optimized for every screen.',
    },
  ],
  experience: [
    {
      id: 'exp_01',
      period: '2024 — Present',
      role: 'Founder & Chief Digital Architect',
      organization: 'Invisioned Marketing — Agentic Systems Consulting',
      location: 'Cleveland, OH',
      summary:
        'Leading strategy, product design, and engineering for Camelot-OS and bespoke client ecosystems that unite sleek public websites with easy-to-manage executive dashboards.',
      highlights: [
        'Designed the dual-mode Public Portfolio & Admin CMS PWA experience for non-technical teams',
        'Built interactive 3D brand showcases and mobile-ready QR identity handoffs',
        'Delivered Kickbox Audio Enterprise studio mastering workflow & client approval suite',
      ],
    },
    {
      id: 'exp_02',
      period: '2022 — 2024',
      role: 'Principal Product & Interactive Engineer',
      organization: '1VIZION RCRDS & Head Artworks LLC',
      location: 'Remote',
      summary:
        'Directed digital product architecture across music release pipelines, artist portfolios, and automated catalog management.',
      highlights: [
        'Launched automated release quality checks and artwork compliance pipelines',
        'Reduced catalog launch turnaround by 64% using reusable visual templates',
      ],
    },
    {
      id: 'exp_03',
      period: '2019 — 2022',
      role: 'Lead Creative Technologist & UI/UX Director',
      organization: 'Independent Digital Agency Collective',
      location: 'Midwest / Remote',
      summary:
        'Created flagship brand identities, interactive client portals, and Stripe/PayPal billing dashboards for creative studios and B2B companies.',
      highlights: [
        'Standardized accessible dark-mode UI systems achieving 95+ Lighthouse scores',
        'Streamlined client onboarding with self-service project status and invoice tracking',
      ],
    },
  ],
  education: [
    {
      id: 'edu_01',
      period: '2015 — 2019',
      degree: 'B.S. in Digital Media & Systems Design',
      institution: 'Cleveland State University',
      detail: 'Focused on Human-Computer Interaction, visual communication, and web software architecture.',
    },
    {
      id: 'edu_02',
      period: '2023',
      degree: 'Executive Certificate in Applied AI Systems',
      institution: 'Agentic Systems Institute',
      detail: 'Specialized in human-in-the-loop governance, reliable multi-agent workflows, and safety design.',
    },
  ],
  certifications: [
    {
      id: 'cert_01',
      year: '2025',
      title: 'Certified Progressive Web App & Performance Architect',
      issuer: 'Open Web Standards Guild',
      credentialId: 'PWA-ARCH-2025-884',
    },
    {
      id: 'cert_02',
      year: '2024',
      title: 'Human-Centered AI & Zero-Trust Product Governance',
      issuer: 'Invisioned Systems Council',
      credentialId: 'HCAI-GOV-2024-419',
    },
    {
      id: 'cert_03',
      year: '2023',
      title: 'Spatial WebGL & Interactive 3D Systems Specialist',
      issuer: 'Creative Technologists Collective',
      credentialId: 'WEBGL-3D-2023-207',
    },
  ],
  socialLinks: [
    {
      id: 'soc_linkedin',
      platform: 'LinkedIn',
      handle: 'in/invisioned-marketing',
      url: 'https://linkedin.com',
      visible: true,
    },
    {
      id: 'soc_github',
      platform: 'GitHub',
      handle: '@invisioned-systems',
      url: 'https://github.com',
      visible: true,
    },
    {
      id: 'soc_x',
      platform: 'X / Twitter',
      handle: '@invisionedmktg',
      url: 'https://x.com',
      visible: true,
    },
    {
      id: 'soc_dribbble',
      platform: 'Dribbble',
      handle: 'dribbble.com/invisioned',
      url: 'https://dribbble.com',
      visible: true,
    },
    {
      id: 'soc_website',
      platform: 'Website',
      handle: 'invisionedmarketing.com',
      url: 'https://camelot-os.invisionedmarketing.com',
      visible: true,
    },
  ],
  projects: [
    {
      id: 'proj_001',
      title: 'Camelot-OS Sovereign Spire',
      subtitle: 'Dual-Mode Agentic OS & SSI PWA Ecosystem Shell',
      category: 'Agentic AI',
      description:
        'Flagship sovereign operating environment uniting an 18-Knight autonomous swarm, Excalibur Defense Grid Console, Merlin Forge orchestration, and an installable offline-resilient PWA App Shell with SHA-256 receipt provenance.',
      imageUrl: 'preset:sovereign-os',
      galleryImages: ['preset:sovereign-os', 'preset:citadel'],
      tags: ['Agentic AI', 'PWA', 'SSR/SSI', 'TypeScript'],
      status: 'Active',
      client: 'Invisioned Marketing Inc.',
      metrics: '4096 MB Edge Ceiling · 100% Receipt Verified',
      liveUrl: 'https://camelot-os.invisionedmarketing.com',
      featured: true,
      updatedAt: '2026-12-12T07:30:00.000Z',
    },
    {
      id: 'proj_002',
      title: 'Excalibur 3D Knight Forge',
      subtitle: 'Procedural WebGL2 Avatar Studio & Ed25519 Passports',
      category: 'Spatial 3D',
      description:
        'Interactive Three.js metallic PBR studio allowing operators to sculpt custom sovereign Knight avatars, inspect live node orbits, and transfer identity across workstations and S26 Ultra mobile terminals via signed QR Passports.',
      imageUrl: 'preset:spatial-forge',
      galleryImages: ['preset:spatial-forge', 'preset:sovereign-os'],
      tags: ['Three.js', 'WebGL2', 'Ed25519', 'UI/UX'],
      status: 'Active',
      client: 'Camelot-OS Core',
      metrics: '60 FPS Shared WebGL Context · 4 Alloy Profiles',
      liveUrl: 'https://forge.camelot-os.dev',
      featured: true,
      updatedAt: '2026-12-11T19:15:00.000Z',
    },
    {
      id: 'proj_003',
      title: 'Kickbox Audio HITL Studio',
      subtitle: 'Cryptographic Mastering Envelopes & Voice Ops',
      category: 'Audio & Media',
      description:
        'Tenant-isolated executive suite for Kickbox Audio featuring -14 LUFS loudness auditing, Gemini audio transcription, multi-persona Arthurian voice synthesis, and Excalibur human approval gates.',
      imageUrl: 'preset:audio-engine',
      galleryImages: ['preset:audio-engine', 'preset:citadel'],
      tags: ['Audio DSP', 'Gemini API', 'HITL', 'Multi-Tenant'],
      status: 'Active',
      client: 'Kickbox Audio',
      metrics: '-14.0 LUFS Verified · 25-Knight Ops Division',
      liveUrl: 'https://kba.invisionedmarketing.com',
      featured: true,
      updatedAt: '2026-12-11T14:40:00.000Z',
    },
    {
      id: 'proj_004',
      title: 'Knights of the Round Citadel Portal',
      subtitle: 'Bifrost 4-Router Omni-Mesh & Hypermedia Docs',
      category: 'PWA Architecture',
      description:
        'Architectural multi-router inference fabric connecting OmniRoute, 9Router, BitRouter 1.58b, and Atlas Inference with 2-Mind CloudBrain epoch fencing and HTMX/SSI hypermedia fragments.',
      imageUrl: 'preset:citadel',
      galleryImages: ['preset:citadel', 'preset:sovereign-os'],
      tags: ['HTMX / SSI', 'WebMCP', 'Bifrost Mesh', 'CloudBrain'],
      status: 'Draft',
      client: 'Cybertronia Infrastructure',
      metrics: '4-Router Failover · 5 WebMCP Tools',
      liveUrl: 'https://htmx-docs.vercel.app',
      featured: false,
      updatedAt: '2026-12-10T22:10:00.000Z',
    },
  ],
  payments: [
    {
      id: 'pay_001',
      invoiceCode: 'INV-2026-409',
      clientName: 'Kickbox Audio LLC',
      clientEmail: 'billing@kickboxaudio.com',
      projectTitle: 'KBA Executive HITL Mastering Cartridge',
      provider: 'Stripe',
      amountUsd: 12500,
      status: 'Success',
      createdAt: '2026-12-08T15:20:00.000Z',
      settledAt: '2026-12-08T15:21:14.000Z',
      receiptHash: sha256Short('pay_001:INV-2026-409:settled'),
    },
    {
      id: 'pay_002',
      invoiceCode: 'INV-2026-412',
      clientName: '1VIZION RCRDS',
      clientEmail: 'royalties@1vizionrcrds.com',
      projectTitle: 'Release 71228 Distribution & UPC Vault',
      provider: 'Stripe',
      amountUsd: 6800,
      status: 'Success',
      createdAt: '2026-12-09T11:05:00.000Z',
      settledAt: '2026-12-09T11:06:02.000Z',
      receiptHash: sha256Short('pay_002:INV-2026-412:settled'),
    },
    {
      id: 'pay_003',
      invoiceCode: 'INV-2026-415',
      clientName: 'Vanguard Spatial Media',
      clientEmail: 'finance@vanguardspatial.io',
      projectTitle: 'WebGL2 Executive Showcase & SSI Portal',
      provider: 'PayPal',
      amountUsd: 9400,
      status: 'Pending',
      createdAt: '2026-12-11T16:45:00.000Z',
      settledAt: null,
      receiptHash: null,
    },
    {
      id: 'pay_004',
      invoiceCode: 'INV-2026-416',
      clientName: 'Head Artworks LLC',
      clientEmail: 'ops@headartworks.com',
      projectTitle: 'Artisan Commerce Catalog & Midas Pipeline',
      provider: 'Stripe',
      amountUsd: 4200,
      status: 'Success',
      createdAt: '2026-12-11T18:10:00.000Z',
      settledAt: '2026-12-11T18:12:00.000Z',
      receiptHash: sha256Short('pay_004:INV-2026-416:settled'),
    },
    {
      id: 'pay_005',
      invoiceCode: 'INV-2026-418',
      clientName: 'Northstar Creative Group',
      clientEmail: 'ap@northstarcreative.co',
      projectTitle: 'Agentic Advisory Retainer — Dec Cycle',
      provider: 'PayPal',
      amountUsd: 3500,
      status: 'Failed',
      createdAt: '2026-12-12T02:15:00.000Z',
      settledAt: null,
      receiptHash: null,
    },
  ],
  leads: [
    {
      id: 'lead_001',
      name: 'Elena Rostova',
      email: 'elena@solarisventures.ai',
      company: 'Solaris Ventures',
      budget: '$25k – $50k',
      serviceFocus: 'Dual-Mode Agentic PWA & Admin Shell',
      message:
        'We want a sovereign client portal with a public portfolio layer and an encrypted executive CMS similar to Camelot-OS.',
      status: 'Qualified',
      source: 'Public Contact Form',
      createdAt: '2026-12-12T04:12:00.000Z',
      updatedAt: '2026-12-12T05:00:00.000Z',
    },
    {
      id: 'lead_002',
      name: 'Marcus Vance',
      email: 'mvance@apexsoundlabs.com',
      company: 'Apex Sound Labs',
      budget: '$15k – $25k',
      serviceFocus: 'Audio HITL & Mastering Dashboard',
      message:
        'Saw the Kickbox Audio showcase. Looking to build an automated stem delivery and client approval hub.',
      status: 'New',
      source: 'Public Contact Form',
      createdAt: '2026-12-12T06:40:00.000Z',
      updatedAt: '2026-12-12T06:40:00.000Z',
    },
    {
      id: 'lead_003',
      name: 'Devon Brooks',
      email: 'devon@foundrycreative.studio',
      company: 'Foundry Creative Studio',
      budget: '$10k – $15k',
      serviceFocus: '3D Interactive Brand Showcase',
      message:
        'Interested in custom Three.js product cards with SSI JSON injection for our agency rebrand.',
      status: 'Contacted',
      source: 'SSI Widget',
      createdAt: '2026-12-11T17:25:00.000Z',
      updatedAt: '2026-12-11T21:10:00.000Z',
    },
    {
      id: 'lead_004',
      name: 'Simone Alvarez',
      email: 'simone@meridianops.io',
      company: 'Meridian Ops',
      budget: '$50k+',
      serviceFocus: 'Enterprise Multi-Agent Control Plane',
      message:
        'Ready to kick off Phase 1 architecture sprint for our internal compliance & approval workspace.',
      status: 'Converted',
      source: 'Enterprise Referral',
      createdAt: '2026-12-09T13:00:00.000Z',
      updatedAt: '2026-12-10T16:30:00.000Z',
    },
  ],
  analytics: [
    { month: 'Jul', visitors: 4120, revenueUsd: 14800, leads: 11 },
    { month: 'Aug', visitors: 5280, revenueUsd: 18400, leads: 14 },
    { month: 'Sep', visitors: 6150, revenueUsd: 21900, leads: 18 },
    { month: 'Oct', visitors: 7490, revenueUsd: 26500, leads: 21 },
    { month: 'Nov', visitors: 8920, revenueUsd: 31200, leads: 26 },
    { month: 'Dec', visitors: 10840, revenueUsd: 36400, leads: 31 },
  ],
  recentActivity: [
    {
      id: 'act_001',
      category: 'Lead',
      title: 'New inquiry from Marcus Vance (Apex Sound Labs)',
      detail: 'Audio HITL & Mastering Dashboard · $15k – $25k',
      timestamp: '2026-12-12T06:40:00.000Z',
      actor: 'Public Contact Form',
    },
    {
      id: 'act_002',
      category: 'Project',
      title: 'Published Camelot-OS Sovereign Spire showcase',
      detail: 'SSI slot project-cards refreshed with updated metrics',
      timestamp: '2026-12-12T07:30:00.000Z',
      actor: 'Admin CMS',
    },
    {
      id: 'act_003',
      category: 'Payment',
      title: 'Stripe settlement confirmed · INV-2026-416',
      detail: 'Head Artworks LLC · $4,200.00 USD',
      timestamp: '2026-12-11T18:12:00.000Z',
      actor: 'Stripe Webhook',
    },
    {
      id: 'act_004',
      category: 'SSI',
      title: 'Server-Side Insert schema validated',
      detail: 'Slots project-cards, skills-matrix, and kpi-overview online',
      timestamp: '2026-12-11T16:00:00.000Z',
      actor: 'Camelot Runtime',
    },
  ],
};

export const INITIAL_COLAB_MCP: ColabMcpState = {
  sourceVideo: {
    id: 'zgUVAMLCWGk',
    url: 'https://youtu.be/zgUVAMLCWGk?si=RqHGBiADPSAjC1Hc',
    title: 'The Most Underrated Feature of Your Gemini Plan',
    author: 'Travis Automates',
    repoUrl: 'https://github.com/googlecolab/colab-mcp',
  },
  activePlan: 'ai-pro',
  computeUnitsRemaining: 94.6,
  computeUnitsMonthlyAllowance: 100,
  computeUnitsSpentSession: 1.42,
  gcpCreditsRemainingUsd: 300,
  localHostSpec: '8 GB Edge Host · Offloading Heavy GPU Compute via Colab MCP',
  gpuSpecs: [
    {
      id: 't4',
      name: 'NVIDIA Tesla T4',
      vramGb: 16,
      architecture: 'Turing',
      computeUnitsPerHour: 1.96,
      runpodHourlyUsd: 0.34,
      colabEffectiveUsdPerHr: 0.19,
      recommendedFor: 'Monte Carlo simulations, lightweight Ollama 7B–14B, notebooks',
      cudaVersion: '12.4',
    },
    {
      id: 'l4',
      name: 'NVIDIA L4',
      vramGb: 24,
      architecture: 'Ada Lovelace',
      computeUnitsPerHour: 4.82,
      runpodHourlyUsd: 0.44,
      colabEffectiveUsdPerHr: 0.48,
      recommendedFor: 'ComfyUI Flux/SDXL image generation, Ollama 27B–32B, Blender Cycles OptiX',
      cudaVersion: '12.4',
    },
    {
      id: 'a100',
      name: 'NVIDIA A100',
      vramGb: 40,
      architecture: 'Ampere',
      computeUnitsPerHour: 13.08,
      runpodHourlyUsd: 1.64,
      colabEffectiveUsdPerHr: 1.31,
      recommendedFor: 'Ollama 70B quantized models, high-res ComfyUI LoRA batches, 4K Blender renders',
      cudaVersion: '12.4',
    },
    {
      id: 'h100',
      name: 'NVIDIA H100',
      vramGb: 80,
      architecture: 'Hopper',
      computeUnitsPerHour: 22.5,
      runpodHourlyUsd: 2.99,
      colabEffectiveUsdPerHr: 2.25,
      recommendedFor: 'Full-precision 70B+ inference, multi-frame 4K Blender animations, rapid training',
      cudaVersion: '12.6',
    },
  ],
  planSpecs: [
    {
      id: 'ai-pro',
      name: 'Google AI Pro (Gemini Plan)',
      monthlyUsd: 19.99,
      includedComputeUnits: 100,
      bonusNote: 'Included with existing Gemini Pro subscription — ~51 hrs T4 or ~20 hrs L4/mo',
    },
    {
      id: 'ai-ultra',
      name: 'Google AI Ultra',
      monthlyUsd: 249.99,
      includedComputeUnits: 500,
      bonusNote: 'Priority A100/H100 access + 500 monthly Compute Units included',
    },
    {
      id: 'payg',
      name: 'Colab Pay-As-You-Go Pack',
      monthlyUsd: 9.99,
      includedComputeUnits: 100,
      bonusNote: 'Top-up 100 Compute Units anytime — valid for 90 days',
    },
    {
      id: 'gcp-credits',
      name: 'Google Cloud Developer Credits',
      monthlyUsd: 0,
      includedComputeUnits: 300,
      bonusNote: 'Bonus $300 GCP trial/developer credits for Vertex / Colab Enterprise GPUs',
    },
  ],
  session: {
    status: 'CONNECTED',
    sessionId: 'colab_mcp_l4_8f2a',
    gpuTier: 'l4',
    vramUsedGb: 6.4,
    vramTotalGb: 24,
    gpuUtilizationPct: 38,
    temperatureC: 54,
    tunnelUrl: 'https://l4-8f2a.colab-mcp.camelot-edge.internal',
    mcpProtocol: 'notifications/tools/list_changed',
    connectedClient: 'gemini-cli',
    autoDisconnectIdleMin: 15,
    autoDisconnectEnabled: true,
    startedAt: '2026-12-12T10:35:00.000Z',
    lastProbeAt: '2026-12-12T10:58:00.000Z',
    ollamaEndpointActive: true,
    ollamaActiveModel: 'qwen2.5-coder:32b',
    ollamaRegisteredInBifrost: false,
  },
  workloadHistory: [
    {
      id: 'gpu_run_001',
      kind: 'monte-carlo',
      title: 'Prediction Market Monte Carlo · 500,000 Paths',
      gpuTier: 'l4',
      status: 'COMPLETED',
      startedAt: '2026-12-12T10:41:00.000Z',
      durationSec: 2.8,
      computeUnitsSpent: 0.04,
      estimatedLocalCpuTime: '14m 20s (8 GB CPU)',
      speedupLabel: '307× faster',
      summary:
        'Vectorized CuPy/PyTorch stochastic simulation over 500,000 correlated contract paths with 95% VaR & Kelly sizing.',
      metrics: [
        { label: 'Expected Value', value: '+$1,842' },
        { label: 'Win Probability', value: '64.2%' },
        { label: '95% VaR', value: '-$410' },
        { label: 'Sharpe Ratio', value: '2.31' },
      ],
      receiptHash: sha256Short('gpu_run_001:monte-carlo:l4'),
    },
    {
      id: 'gpu_run_002',
      kind: 'blender-mcp',
      title: 'Blender MCP · Forged 3D Avatar Knight Turntable (Cycles OptiX)',
      gpuTier: 'l4',
      status: 'COMPLETED',
      startedAt: '2026-12-12T10:52:00.000Z',
      durationSec: 44.5,
      computeUnitsSpent: 0.06,
      estimatedLocalCpuTime: '38m 10s (8 GB Mac)',
      speedupLabel: '51× faster',
      summary:
        'Headless Blender Cycles OptiX render via Blender MCP over Colab L4 (1920×1080, 256 samples, denoised).',
      metrics: [
        { label: 'Resolution', value: '1920×1080' },
        { label: 'Samples', value: '256 OptiX' },
        { label: 'Render Cost', value: '0.06 CU (~$0.006)' },
        { label: 'RunPod Equiv.', value: '$0.09 (min bill)' },
      ],
      receiptHash: sha256Short('gpu_run_002:blender-mcp:l4'),
    },
  ],
};

function makeIcmFile(
  path: string,
  title: string,
  role: 'catalog' | 'contract' | 'factory' | 'product' | 'dead',
  primitive: 'catalog' | 'sequence' | 'shelf' | 'template' | 'tool',
  content: string,
  updatedAt = '2026-12-12T11:30:00.000Z',
) {
  const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '.';
  const lineCount = content.split('\n').length;
  const tokenEstimate = Math.max(12, Math.ceil(content.length / 4));
  return {
    path,
    title,
    folder,
    role,
    primitive,
    content,
    lineCount,
    tokenEstimate,
    linkedPaths: [],
    updatedAt,
  };
}

export const INITIAL_ICM_WORKSPACE: IcmWorkspaceState = {
  workspaceName: 'Invisioned Marketing · Camelot-OS Sovereign ICM',
  form: 'pipeline',
  sourceMethod: {
    repoUrl: 'https://github.com/RinDig/icm-architect',
    paperRef: 'Interpretable Context Methodology (Van Clief & McDermott, arXiv:2603.16021)',
    videoUrl: 'https://youtu.be/KLRIjQHptxo?si=KPdANPQLtbdAaVAk',
  },
  syncedBrandVoiceAt: '2026-12-12T11:30:00.000Z',
  files: [
    makeIcmFile(
      'AGENTS.md',
      'Camelot-OS Sovereign Workspace Entry',
      'catalog',
      'catalog',
      `# Camelot-OS Sovereign Workspace

Invisioned Marketing unified operating folder: plain Markdown state, checked stages, and five clean pillars.

## Where things live

| Folder | What it holds |
|---|---|
| \`stages/\` | Numbered execution pipeline (intake -> draft -> Excalibur check -> ship) |
| \`_shared/\` | Factory rules and brand voice that stay constant across runs |
| \`_shelves/\` | Live synced shelves for Portfolio projects, client leads, and Knights |
| \`_templates/\` | Copyable stage and shelf starters |
| \`_tools/\` | Internal Walk Test and relative link verification rules |

## Route by what just happened

| If | Go to | Then stop at |
|---|---|---|
| Starting a new client or release run | [01_intake](stages/01_intake/CONTEXT.md) | Human scope check |
| 01_intake passed its check | [02_draft](stages/02_draft/CONTEXT.md) | Brand Voice review |
| 02_draft passed its check | [03_excalibur_check](stages/03_excalibur_check/CONTEXT.md) | Excalibur Bio-Auth gate |
| 03_excalibur_check passed | [04_ship](stages/04_ship/CONTEXT.md) | Publication verification |
| Checking brand opinion & standards | [Brand Voice](_shared/brand-voice.md) | Apply before drafting |
| Auditing workspace health | [Walk Test Rules](_tools/links.md) | Fix any failing check |

## The one rule

Nothing moves to the next stage until the previous stage's \`check.md\` passes.`,
    ),
    makeIcmFile(
      '_shared/brand-voice.md',
      'Invisioned Marketing Brand Voice & Opinion Shelf',
      'factory',
      'shelf',
      `---
role: factory
owner: VaShawn O. Head
brand: Invisioned Marketing
sync_target: Portfolio CMS Profile
---
# Brand Voice & Opinion Shelf

One job: Encode our human opinion, editorial standards, and non-negotiable client posture so every deliverable sounds unmistakably like Invisioned Marketing.

## Core Stance (Engelbart Human Augmentation)
- Automation amplifies human judgment; it never replaces our signature taste or accountability.
- Lead with clarity, measurable outcomes, and plain-English confidence—never generic agency buzzwords.
- Every client recommendation states a clear point of view, concrete trade-offs, and next steps.

## Visual & Copy Guardrails
- Palette discipline: Obsidian dark slate with Sovereign Gold authority and subtle Violet/Cyan interactive depth.
- Keep executive briefs scannable: short paragraphs, real metrics, and zero filler.
- Always route sensitive external publications, financial settlements, and production promotions through Excalibur Bio-Auth.`,
    ),
    makeIcmFile(
      '_shared/invariants.md',
      'Camelot-OS ICM Ten Invariants',
      'factory',
      'shelf',
      `---
role: factory
method: RinDig/icm-architect
---
# Camelot-OS ICM Invariants

1. **One folder, one job** — Each stage or shelf owns a single responsibility.
2. **Small, stable entry file** — \`AGENTS.md\` stays under 60 lines and routes only.
3. **Numbering encodes order** — \`01_\`, \`02_\`, \`03_\`, \`04_\` make execution sequence explicit.
4. **Every working folder has a contract** — \`CONTEXT.md\` declares Working Inputs, Reference Inputs, Do NOT Load, Process, Outputs, and Check.
5. **Factory vs. product** — Stable rules live in \`_shared/\`; run artifacts live in \`stages/*/output/\`.
6. **Every step ends at a check** — \`check.md\` starts with \`pass\` or \`fail: <why>\`.
7. **Load only what the step needs** — Keep each stage contract + inputs under 8,000 tokens.
8. **Plain text, linkable, queryable** — Markdown + YAML frontmatter with verified relative links.
9. **Status lives on disk** — Check \`stages/*/output/\` and \`check.md\` to know exact run state.
10. **Instantiate by copying** — New work starts from \`_templates/stage-CONTEXT.md\`.`,
    ),
    makeIcmFile(
      'stages/01_intake/CONTEXT.md',
      '01_intake — Capture Client Scope and Context',
      'contract',
      'sequence',
      `# 01_intake - Capture client scope cleanly

One job: Turn raw inbound client leads or release ideas into one crisp scope brief.

## Inputs
- Working (this run): \`../../_shelves/client-leads.md\`
- Reference (every run): \`../../_shared/brand-voice.md\`

Do NOT load: \`../02_draft/output/\`, \`../04_ship/output/\`, or unrelated Knight telemetry.

## Process
1. Confirm client name, target deliverable, budget window, and deadline.
2. State the primary business outcome in two plain-English sentences.
3. Flag any L4–L5 authority, payment, or public deployment requirements for Stage 03.

## Outputs
- \`brief.md\` -> \`output/brief.md\`

## Check
Human operator reviews \`output/brief.md\` and writes \`pass\` or \`fail: <why>\` into \`check.md\`.`,
    ),
    makeIcmFile(
      'stages/01_intake/output/brief.md',
      'Intake Scope Brief — Solaris Ventures Executive Portal',
      'product',
      'sequence',
      `---
stage: 01_intake
client: Solaris Ventures
lead_ref: lead_001
status: ready_for_draft
---
# Scope Brief — Solaris Ventures Dual-Mode PWA

- **Client**: Elena Rostova (Solaris Ventures)
- **Budget Band**: $25k – $50k
- **Core Outcome**: Deliver a client-facing portfolio showcase paired with an encrypted executive CMS using Camelot-OS's 5-Pillar architecture.
- **Authority Flag**: Production launch and Stripe invoice settlement require Stage 03 Excalibur Bio-Auth sign-off.`,
    ),
    makeIcmFile(
      'stages/01_intake/check.md',
      '01_intake Check Verdict',
      'product',
      'sequence',
      `pass
Verified by VaShawn O. Head — scope, budget window, and Excalibur launch flag confirmed.`,
    ),
    makeIcmFile(
      'stages/02_draft/CONTEXT.md',
      '02_draft — Compose Deliverable Using Brand Voice',
      'contract',
      'sequence',
      `# 02_draft - Compose deliverable in brand voice

One job: Produce a client-ready proposal or release draft strictly constrained by our Brand Voice shelf.

## Inputs
- Working (this run): \`../01_intake/output/brief.md\`
- Reference (every run): \`../../_shared/brand-voice.md\`
- Reference (every run): \`../../_shelves/portfolio-projects.md\`

Do NOT load: \`../04_ship/output/\` or raw server telemetry logs.

## Process
1. Verify \`../01_intake/check.md\` begins with \`pass\`.
2. Draft the executive proposal referencing relevant proven projects from the Portfolio shelf.
3. Keep the tone direct, opinionated, and jargon-free per \`brand-voice.md\`.

## Outputs
- \`deliverable.md\` -> \`output/deliverable.md\`

## Check
Human operator reads \`output/deliverable.md\` against Brand Voice standards and records \`pass\` or \`fail: <why>\` in \`check.md\`.`,
    ),
    makeIcmFile(
      'stages/02_draft/output/deliverable.md',
      'Draft Proposal — Solaris Ventures Dual-Mode Executive Portal',
      'product',
      'sequence',
      `---
stage: 02_draft
based_on: stages/01_intake/output/brief.md
voice_ref: _shared/brand-voice.md
---
# Executive Proposal — Solaris Ventures Sovereign Portal

## Our Point of View
Most agency portals fail because public branding and internal operations live in separate, brittle tools. We unify both into a single installable workspace governed by plain Markdown shelves and human approval gates.

## Delivery Plan (4 Weeks)
1. **Week 1**: Brand Voice shelf + Interactive Public Showcase.
2. **Week 2**: Guided Non-Tech Admin Studio + Project Gallery CMS.
3. **Week 3**: Cryptographic Approval Gate + Stripe/PayPal Billing Ledger.
4. **Week 4**: Cold-Agent Walk Test verification & production cutover.`,
    ),
    makeIcmFile(
      'stages/02_draft/check.md',
      '02_draft Check Verdict',
      'product',
      'sequence',
      `pass
Verified against _shared/brand-voice.md — concise, concrete, ready for Excalibur authority gate.`,
    ),
    makeIcmFile(
      'stages/03_excalibur_check/CONTEXT.md',
      '03_excalibur_check — Excalibur Bio-Auth Authority Gate',
      'contract',
      'sequence',
      `# 03_excalibur_check - Enforce human authority gate

One job: Perform final human-in-the-loop risk review and require an active Excalibur Bio-Auth lease before anything ships externally or mutates billing/production truth.

## Inputs
- Working (this run): \`../02_draft/output/deliverable.md\`
- Reference (every run): \`../../_shared/invariants.md\`
- Reference (every run): \`../../_shelves/knights-roster.md\`

Do NOT load: Prior archived runs or unverified scratch drafts.

## Process
1. Verify \`../02_draft/check.md\` begins with \`pass\`.
2. Confirm no secrets, unapproved pricing overrides, or broken links appear in the deliverable.
3. Unlock an active Excalibur Sovereign Lease to sign \`check.md\` as \`pass\`.

## Outputs
- \`authority-signoff.md\` -> \`output/authority-signoff.md\`

## Check
Requires an active **Excalibur Bio-Auth Sovereign Lease** before writing \`pass\` to \`check.md\`. Any concern writes \`fail: <why>\` and halts Stage 04.`,
    ),
    makeIcmFile(
      'stages/03_excalibur_check/output/authority-signoff.md',
      'Excalibur Authority Pre-Flight Sign-off',
      'product',
      'sequence',
      `---
stage: 03_excalibur_check
gate: excalibur-bio-auth
risk_tier: L4
---
# Excalibur Authority Sign-Off Package

- **Deliverable Reviewed**: \`stages/02_draft/output/deliverable.md\`
- **Risk Classification**: L4 (Client-facing commitment & payment milestone schedule)
- **Action Required**: Unlock Excalibur Bio-Auth in Pillar 3 and approve Stage 03 Check to authorize Stage 04 publication.`,
    ),
    makeIcmFile(
      'stages/03_excalibur_check/check.md',
      '03_excalibur_check Verdict (Awaiting Excalibur Lease)',
      'product',
      'sequence',
      `pending
Awaiting Excalibur Bio-Auth Sovereign Lease sign-off before releasing Stage 04.`,
    ),
    makeIcmFile(
      'stages/04_ship/CONTEXT.md',
      '04_ship — Publish Approved Deliverable & Log Receipt',
      'contract',
      'sequence',
      `# 04_ship - Publish approved work cleanly

One job: Publish verified work into the live Portfolio & Client Hub once Stage 03 Excalibur Check passes.

## Inputs
- Working (this run): \`../03_excalibur_check/output/authority-signoff.md\`
- Working (this run): \`../02_draft/output/deliverable.md\`
- Reference (every run): \`../../_shared/brand-voice.md\`

Do NOT load: Unchecked drafts or raw Intake notes.

## Process
1. Refuse execution unless \`../03_excalibur_check/check.md\` begins with \`pass\`.
2. Record final publication summary and SHA-256 receipt digest into \`output/release-log.md\`.

## Outputs
- \`release-log.md\` -> \`output/release-log.md\`

## Check
Script and operator verify \`output/release-log.md\` contains valid publication timestamp and ledger receipt hash.`,
    ),
    makeIcmFile(
      'stages/04_ship/output/release-log.md',
      'Release Publication Log (Blocked Until Stage 03 Passes)',
      'product',
      'sequence',
      `---
stage: 04_ship
status: blocked_on_stage_03
---
# Release Log

Waiting for \`stages/03_excalibur_check/check.md\` to pass Excalibur Bio-Auth sign-off.`,
    ),
    makeIcmFile(
      'stages/04_ship/check.md',
      '04_ship Check Verdict',
      'product',
      'sequence',
      `pending
Blocked until Stage 03 Excalibur Check passes.`,
    ),
    makeIcmFile(
      '_shelves/portfolio-projects.md',
      'Live Shelf — Portfolio Projects',
      'product',
      'shelf',
      `---
shelf: portfolio-projects
synced_from: Portfolio CMS
---
# Portfolio Projects Shelf

Live reference index of published and draft Invisioned Marketing projects (synced automatically with Pillar 1 · Portfolio & Brand).`,
    ),
    makeIcmFile(
      '_shelves/client-leads.md',
      'Live Shelf — Client Leads & Inquiries',
      'product',
      'shelf',
      `---
shelf: client-leads
synced_from: Portfolio CMS Leads
---
# Client Leads Shelf

Live index of active inquiries and client opportunities routed from the Public Portfolio contact form.`,
    ),
    makeIcmFile(
      '_shelves/knights-roster.md',
      'Live Shelf — Round Table Knights & Compute Roles',
      'product',
      'shelf',
      `---
shelf: knights-roster
synced_from: Sovereign Kernel
---
# Knights Roster Shelf

Unified plain-Markdown directory of active Round Table roles, Excalibur authority bounds, and Colab MCP GPU compute offload permissions.`,
    ),
    makeIcmFile(
      '_templates/stage-CONTEXT.md',
      'Template — Standard Stage Contract',
      'factory',
      'template',
      `# {NN}_{stage-name} - {the job in five words}

One job: {the single thing this stage does}.

## Inputs
- Working (this run): \`../{prev-stage}/output/{artifact}.md\`
- Reference (every run): \`../../_shared/brand-voice.md\`

Do NOT load: {anything an eager agent would wrongly pull in}.

## Process
1. If an input is missing or empty, stop and say which.
2. Transform working input strictly following reference rules.

## Outputs
- \`{artifact}.md\` -> \`output/{artifact}.md\`

## Check
Human or Excalibur gate records \`pass\` or \`fail: <why>\` in \`check.md\`.`,
    ),
    makeIcmFile(
      '_tools/links.md',
      'Walk Test & Link Integrity Spec (Internal)',
      'factory',
      'tool',
      `---
tool: icm-walk-test
port_of: RinDig/icm-architect/scripts/links.py
---
# Internal Walk Test & Relative Link Verifier

Validates all eight ICM Architect cold-agent criteria natively inside the Camelot-OS kernel:
1. Root \`AGENTS.md\` stays <= 60 lines and routes cleanly.
2. Every numbered stage declares Inputs, Process, Outputs, and Check in \`CONTEXT.md\`.
3. Status lives on disk in \`stages/*/output/\` and \`check.md\`.
4. Catalog files route only and never hoard shelf prose.
5. Every relative Markdown link and backticked input path resolves to a live workspace file.
6. Every stage contract plus its declared inputs stay under 8,000 tokens.
7. High-risk checks bind to Excalibur Bio-Auth leases.
8. Restructure migrations preserve referrers and archive rather than delete.`,
    ),
  ],
  stages: [
    {
      id: 'stage_01_intake',
      order: 1,
      slug: '01_intake',
      title: '01 · Intake & Scope',
      oneJob: 'Turn inbound client leads or release ideas into one crisp scope brief.',
      folderPath: 'stages/01_intake',
      contractPath: 'stages/01_intake/CONTEXT.md',
      outputPath: 'stages/01_intake/output/brief.md',
      checkPath: 'stages/01_intake/check.md',
      checkType: 'human',
      excaliburRequired: false,
      checkStatus: 'pass',
      checkReason: 'Scope, budget window, and Excalibur launch flag confirmed.',
      checkedBy: 'VaShawn O. Head',
      checkedAt: '2026-12-12T10:15:00.000Z',
      tokenBudgetEstimate: 490,
    },
    {
      id: 'stage_02_draft',
      order: 2,
      slug: '02_draft',
      title: '02 · Brand Voice Draft',
      oneJob: 'Compose deliverable strictly constrained by the Brand Voice shelf.',
      folderPath: 'stages/02_draft',
      contractPath: 'stages/02_draft/CONTEXT.md',
      outputPath: 'stages/02_draft/output/deliverable.md',
      checkPath: 'stages/02_draft/check.md',
      checkType: 'human',
      excaliburRequired: false,
      checkStatus: 'pass',
      checkReason: 'Aligned with _shared/brand-voice.md editorial standards.',
      checkedBy: 'VaShawn O. Head',
      checkedAt: '2026-12-12T10:42:00.000Z',
      tokenBudgetEstimate: 710,
    },
    {
      id: 'stage_03_excalibur_check',
      order: 3,
      slug: '03_excalibur_check',
      title: '03 · Excalibur Authority Gate',
      oneJob: 'Enforce Excalibur Bio-Auth sign-off before external release or billing mutation.',
      folderPath: 'stages/03_excalibur_check',
      contractPath: 'stages/03_excalibur_check/CONTEXT.md',
      outputPath: 'stages/03_excalibur_check/output/authority-signoff.md',
      checkPath: 'stages/03_excalibur_check/check.md',
      checkType: 'excalibur-bio-auth',
      excaliburRequired: true,
      checkStatus: 'pending',
      checkReason: 'Awaiting Excalibur Bio-Auth Sovereign Lease sign-off.',
      checkedBy: null,
      checkedAt: null,
      tokenBudgetEstimate: 640,
    },
    {
      id: 'stage_04_ship',
      order: 4,
      slug: '04_ship',
      title: '04 · Ship & Ledger Receipt',
      oneJob: 'Publish approved deliverable once Stage 03 passes and log SHA-256 receipt.',
      folderPath: 'stages/04_ship',
      contractPath: 'stages/04_ship/CONTEXT.md',
      outputPath: 'stages/04_ship/output/release-log.md',
      checkPath: 'stages/04_ship/check.md',
      checkType: 'script',
      excaliburRequired: false,
      checkStatus: 'pending',
      checkReason: 'Blocked until Stage 03 Excalibur Check passes.',
      checkedBy: null,
      checkedAt: null,
      tokenBudgetEstimate: 520,
    },
  ],
  restructureAudit: [
    {
      id: 'aud_01',
      legacyArea: 'Portfolio & Admin CMS',
      targetPillar: 'Pillar 1 · Portfolio & Brand',
      targetPath: '_shelves/portfolio-projects.md',
      role: 'product',
      referrers: ['Public Portfolio Showcase', 'AGENTS.md'],
      note: 'Primary client-facing brand pillar; projects and leads project live into ICM shelves.',
      status: 'approved',
    },
    {
      id: 'aud_02',
      legacyArea: 'Knight Cards, 3D Forge & Multivoice Studio (3 separate tabs)',
      targetPillar: 'Pillar 2 · Knights & 3D Studio',
      targetPath: '_shelves/knights-roster.md',
      role: 'factory',
      referrers: ['3D Knight Forge', 'World Tree', 'Multivoice Studio'],
      note: 'Consolidated 3 standalone sidebar tabs into one cohesive studio pillar with segmented views.',
      status: 'approved',
    },
    {
      id: 'aud_03',
      legacyArea: 'Excalibur Command (Defense Grid, Authority Gate, Merlin Forge)',
      targetPillar: 'Pillar 3 · Excalibur Command',
      targetPath: 'stages/03_excalibur_check/CONTEXT.md',
      role: 'contract',
      referrers: ['Stage 03 Check Gate', 'Portfolio Delete/Billing Guard'],
      note: 'Retains strict Excalibur exclusivity and enforces Bio-Auth on high-risk ICM stage checks.',
      status: 'approved',
    },
    {
      id: 'aud_04',
      legacyArea: 'VPS & Colab GPU, Bifrost Bridge & Node Shell (3 separate tabs)',
      targetPillar: 'Pillar 4 · Compute & Mesh',
      targetPath: '_tools/links.md',
      role: 'factory',
      referrers: ['Colab MCP GPU', 'Bifrost 4-Router Mesh', 'Node Passport'],
      note: 'Unified infrastructure & GPU compute under one pillar; reduces sidebar clutter by 2 top-level entries.',
      status: 'approved',
    },
    {
      id: 'aud_05',
      legacyArea: 'Cartridge Vault, KBA Executive & 2-Mind CloudBrain (3 separate tabs)',
      targetPillar: 'Pillar 5 · Vault & Memory',
      targetPath: '_shared/invariants.md',
      role: 'product',
      referrers: ['KBA HITL Envelopes', 'CloudBrain Ledger', 'Guild Board'],
      note: 'Grouped persistent enterprise vaults, HITL audio queues, and ledger memory under one Vault pillar.',
      status: 'proposed',
    },
    {
      id: 'aud_06',
      legacyArea: 'Duplicate ad-hoc prompt notes & stale unlinked scratch drafts',
      targetPillar: 'ICM Archive (_archive/)',
      targetPath: '_archive/legacy-prompts.md',
      role: 'dead',
      referrers: [],
      note: 'Zero live referrers detected — safe candidate to archive without deleting history.',
      status: 'proposed',
    },
  ],
  latestWalkTest: null,
};

export const INITIAL_ARTEX_STATE: ArtexState = {
  engineMeta: {
    repository: 'https://github.com/BaaRai/ARTEX',
    license: 'AGPL-3.0',
    proxyPort: 8788,
    sandboxMode: 'Isolated Egress Proxy + Excalibur Bio-Auth Gate',
    gpuiAssimilationNote:
      'Assimilates GPUI retained-entity + explicit SSE notify() discipline in web shell; reserves Rust GPUI for future 120 FPS native desktop Node Shell binary.',
  },
  scopeGateEnabled: true,
  promptInjectionShield: true,
  allowedScopes: [
    'staging.invisioned.internal',
    'api.staging.invisioned.internal',
    'auth.staging.invisioned.internal',
  ],
  deniedScopes: [
    'prod.invisioned.com',
    '169.254.169.254',
    'metadata.google.internal',
  ],
  tasks: [
    {
      id: 'artex_task_01',
      title: 'Staging Auth & API Access Control Audit',
      goal: 'Verify JWT audience enforcement, IDOR boundaries, and webhook signature validation across authorized staging endpoints.',
      targetScope: 'staging.invisioned.internal',
      status: 'active',
      round: 3,
      turnsUsed: 9,
      turnBudget: 30,
      tokensUsed: 18420,
      tokenBudget: 120000,
      noiseLevelRps: 2.4,
      noiseCapRps: 8.0,
      targetGateEnabled: true,
      todolist: [
        { id: 'td_1', step: 'Enumerate staging subdomains & open HTTPS services', done: true },
        { id: 'td_2', step: 'Inspect /v2/oauth/callback redirect & state parameter validation', done: true },
        { id: 'td_3', step: 'Test cross-tenant IDOR on /v2/admin/export with non-admin bearer token', done: true },
        { id: 'td_4', step: 'Validate HMAC timestamp replay window on /v2/webhooks/stripe', done: false },
      ],
      createdAt: '2026-12-12T10:15:00.000Z',
      updatedAt: '2026-12-12T11:48:00.000Z',
    },
  ],
  assetGraph: [
    {
      id: 'ast_root_01',
      kind: 'root_domain',
      label: 'staging.invisioned.internal',
      parentId: null,
      inScope: true,
      tested: true,
      notes: 'Authorized staging apex scope bound by Excalibur Target Gate.',
      discoveredAt: '2026-12-12T10:15:10.000Z',
    },
    {
      id: 'ast_sub_api',
      kind: 'subdomain',
      label: 'api.staging.invisioned.internal',
      parentId: 'ast_root_01',
      inScope: true,
      tested: true,
      notes: 'Staging REST & Webhook API gateway behind Envoy.',
      discoveredAt: '2026-12-12T10:16:02.000Z',
    },
    {
      id: 'ast_sub_auth',
      kind: 'subdomain',
      label: 'auth.staging.invisioned.internal',
      parentId: 'ast_root_01',
      inScope: true,
      tested: true,
      notes: 'OAuth 2.1 token issuer and callback handler.',
      discoveredAt: '2026-12-12T10:16:14.000Z',
    },
    {
      id: 'ast_svc_https',
      kind: 'service',
      label: 'https://api.staging.invisioned.internal:443',
      parentId: 'ast_sub_api',
      inScope: true,
      tested: true,
      protocol: 'HTTPS/2',
      port: 443,
      notes: 'TLS 1.3 · Node/Express API container.',
      discoveredAt: '2026-12-12T10:17:00.000Z',
    },
    {
      id: 'ast_ep_export',
      kind: 'endpoint',
      label: 'GET /v2/admin/export?tenant_id=',
      parentId: 'ast_svc_https',
      inScope: true,
      tested: true,
      protocol: 'HTTP/2',
      port: 443,
      notes: 'Returns CSV invoice snapshot; missing tenant ownership check on query param.',
      discoveredAt: '2026-12-12T10:21:40.000Z',
    },
    {
      id: 'ast_ep_oauth',
      kind: 'endpoint',
      label: 'GET /v2/oauth/callback?redirect_uri=',
      parentId: 'ast_sub_auth',
      inScope: true,
      tested: true,
      protocol: 'HTTP/2',
      port: 443,
      notes: 'Performs prefix check instead of exact allowlist match on redirect_uri.',
      discoveredAt: '2026-12-12T10:24:11.000Z',
    },
    {
      id: 'ast_ep_webhook',
      kind: 'endpoint',
      label: 'POST /v2/webhooks/stripe',
      parentId: 'ast_svc_https',
      inScope: true,
      tested: false,
      protocol: 'HTTP/2',
      port: 443,
      notes: 'Pending HMAC timestamp replay tolerance verification.',
      discoveredAt: '2026-12-12T10:26:00.000Z',
    },
  ],
  explorationGraph: [
    {
      id: 'exp_goal_01',
      taskId: 'artex_task_01',
      kind: 'goal',
      label: 'Prove AuthZ & Callback Integrity on Staging',
      parentId: null,
      edgeLabel: 'root',
      anchoredAssetIds: ['ast_root_01'],
      status: 'running',
      workerName: 'Planner (Sir Gideon)',
      detail: 'Decomposing staging scope into deterministic access-control and redirect intents.',
      updatedAt: '2026-12-12T10:15:10.000Z',
    },
    {
      id: 'exp_int_01',
      taskId: 'artex_task_01',
      kind: 'intent',
      label: 'Intent A: Test cross-tenant tenant_id override on /v2/admin/export',
      parentId: 'exp_goal_01',
      edgeLabel: 'spawns',
      anchoredAssetIds: ['ast_ep_export'],
      status: 'done',
      workerName: 'Worker-01 (HTTP Probe)',
      detail: 'Authenticated as tenant_alpha user and requested tenant_beta export via MITM proxy :8788.',
      updatedAt: '2026-12-12T10:22:05.000Z',
    },
    {
      id: 'exp_fact_01',
      taskId: 'artex_task_01',
      kind: 'fact',
      label: 'Fact: /v2/admin/export honors query tenant_id over JWT claim',
      parentId: 'exp_int_01',
      edgeLabel: 'yields',
      anchoredAssetIds: ['ast_ep_export'],
      status: 'done',
      workerName: 'Worker-01 (HTTP Probe)',
      detail: 'HTTP 200 returned 14 invoice rows belonging to tenant_beta while JWT sub belonged to tenant_alpha.',
      updatedAt: '2026-12-12T10:22:18.000Z',
    },
    {
      id: 'exp_find_01',
      taskId: 'artex_task_01',
      kind: 'finding',
      label: 'Finding: Cross-Tenant IDOR on /v2/admin/export (POE-3)',
      parentId: 'exp_fact_01',
      edgeLabel: 'proves',
      anchoredAssetIds: ['ast_ep_export'],
      status: 'done',
      workerName: 'Verifier (Sir Sentinel)',
      detail: 'Bound verbatim HTTP exchange trf_001 proving cross-tenant CSV leakage.',
      updatedAt: '2026-12-12T10:23:00.000Z',
    },
    {
      id: 'exp_int_02',
      taskId: 'artex_task_01',
      kind: 'intent',
      label: 'Intent B: Probe redirect_uri prefix bypass on /v2/oauth/callback',
      parentId: 'exp_goal_01',
      edgeLabel: 'spawns',
      anchoredAssetIds: ['ast_ep_oauth'],
      status: 'done',
      workerName: 'Worker-02 (OAuth Auditor)',
      detail: 'Submitted redirect_uri=https://staging.invisioned.internal.evil.example/cb via recording proxy.',
      updatedAt: '2026-12-12T10:25:00.000Z',
    },
    {
      id: 'exp_find_02',
      taskId: 'artex_task_01',
      kind: 'finding',
      label: 'Finding: OAuth redirect_uri Prefix Match Open Redirect (POE-2)',
      parentId: 'exp_int_02',
      edgeLabel: 'proves',
      anchoredAssetIds: ['ast_ep_oauth'],
      status: 'done',
      workerName: 'Worker-02 (OAuth Auditor)',
      detail: '302 Location header reflected untrusted subdomain suffix with authorization code.',
      updatedAt: '2026-12-12T10:25:20.000Z',
    },
    {
      id: 'exp_int_03',
      taskId: 'artex_task_01',
      kind: 'intent',
      label: 'Intent C: Verify Stripe webhook HMAC replay window (>300s)',
      parentId: 'exp_goal_01',
      edgeLabel: 'spawns',
      anchoredAssetIds: ['ast_ep_webhook'],
      status: 'queued',
      workerName: null,
      detail: 'Queued on frontier; waiting for next Planner/Worker step execution.',
      updatedAt: '2026-12-12T10:26:10.000Z',
    },
  ],
  trafficStore: [
    {
      id: 'trf_001',
      taskId: 'artex_task_01',
      assetId: 'ast_ep_export',
      method: 'GET',
      url: 'https://api.staging.invisioned.internal/v2/admin/export?tenant_id=tenant_beta',
      statusCode: 200,
      latencyMs: 64,
      source: 'mitm_proxy',
      requestHeaders:
        'GET /v2/admin/export?tenant_id=tenant_beta HTTP/2\nHost: api.staging.invisioned.internal\nAuthorization: Bearer eyJhbGciOiJFZERTQSJ9.<tenant_alpha_scope>\nX-ARTEX-Task: artex_task_01',
      requestBody: '',
      responseHeaders:
        'HTTP/2 200 OK\nContent-Type: text/csv; charset=utf-8\nX-Tenant-Resolved: tenant_beta\nCache-Control: no-store',
      responseBody:
        'invoice_id,tenant_id,amount_usd,status\ninv_9941,tenant_beta,14500.00,Paid\ninv_9942,tenant_beta,8200.00,Pending',
      promptInjectionFramed: true,
      replayedCount: 1,
      capturedAt: '2026-12-12T10:22:14.000Z',
    },
    {
      id: 'trf_002',
      taskId: 'artex_task_01',
      assetId: 'ast_ep_oauth',
      method: 'GET',
      url: 'https://auth.staging.invisioned.internal/v2/oauth/callback?code=stg_8192a&redirect_uri=https://staging.invisioned.internal.evil.example/cb',
      statusCode: 302,
      latencyMs: 41,
      source: 'mitm_proxy',
      requestHeaders:
        'GET /v2/oauth/callback?code=stg_8192a&redirect_uri=https://staging.invisioned.internal.evil.example/cb HTTP/2\nHost: auth.staging.invisioned.internal\nX-ARTEX-Task: artex_task_01',
      requestBody: '',
      responseHeaders:
        'HTTP/2 302 Found\nLocation: https://staging.invisioned.internal.evil.example/cb?code=stg_8192a\nStrict-Transport-Security: max-age=31536000',
      responseBody: 'Redirecting to https://staging.invisioned.internal.evil.example/cb?code=stg_8192a',
      promptInjectionFramed: true,
      replayedCount: 0,
      capturedAt: '2026-12-12T10:25:16.000Z',
    },
  ],
  findings: [
    {
      id: 'fnd_001',
      taskId: 'artex_task_01',
      title: 'Cross-Tenant IDOR on /v2/admin/export Query Parameter',
      severity: 'high',
      poeLevel: 'POE-3',
      status: 'verified',
      assetId: 'ast_ep_export',
      trafficId: 'trf_001',
      evidenceQuote: 'X-Tenant-Resolved: tenant_beta -> inv_9941,tenant_beta,14500.00,Paid',
      remediation:
        'Derive tenant_id exclusively from the verified JWT subject claim on the server and ignore client-supplied tenant_id query parameters.',
      retestHistory: [
        {
          id: 'rt_001',
          outcome: 'Still reproducible',
          note: 'Replayed trf_001 against staging build #412; cross-tenant rows still returned.',
          testedAt: '2026-12-12T10:42:00.000Z',
          actor: 'Retester Agent',
        },
      ],
      discoveredAt: '2026-12-12T10:23:00.000Z',
    },
    {
      id: 'fnd_002',
      taskId: 'artex_task_01',
      title: 'OAuth Callback redirect_uri Prefix Bypass Enables Token Leakage',
      severity: 'medium',
      poeLevel: 'POE-2',
      status: 'unverified',
      assetId: 'ast_ep_oauth',
      trafficId: 'trf_002',
      evidenceQuote: 'Location: https://staging.invisioned.internal.evil.example/cb?code=stg_8192a',
      remediation:
        'Validate redirect_uri with exact URL origin + path equality against registered client callbacks instead of startsWith().',
      retestHistory: [],
      discoveredAt: '2026-12-12T10:25:20.000Z',
    },
  ],
  interceptionRules: [
    {
      id: 'rule_argv_sqlmap',
      kind: 'argv_prefix',
      pattern: '["sqlmap"]',
      action: 'require_approval',
      description: 'Require Excalibur Bio-Auth before running automated SQL injection harnesses.',
      enabled: true,
    },
    {
      id: 'rule_argv_nmap_udp',
      kind: 'argv_prefix',
      pattern: '["nmap","-sU"]',
      action: 'require_approval',
      description: 'Gate noisy UDP port scans behind human approval and noise governor.',
      enabled: true,
    },
    {
      id: 'rule_argv_git_push',
      kind: 'argv_prefix',
      pattern: '["git","push"]',
      action: 'deny',
      description: 'Never allow assessment workers to push commits to remote repositories.',
      enabled: true,
    },
    {
      id: 'rule_regex_metadata',
      kind: 'regex',
      pattern: '169\\.254\\.169\\.254|metadata\\.google\\.internal',
      action: 'deny',
      description: 'Hard-block cloud instance metadata SSRF probes unless explicitly waived.',
      enabled: true,
    },
  ],
  pendingApprovals: [
    {
      id: 'aprv_001',
      taskId: 'artex_task_01',
      workerName: 'Worker-03 (Auth Fuzzer)',
      toolName: 'Bash / Replay Harness',
      commandPreview: 'sqlmap -u https://api.staging.invisioned.internal/v2/admin/export --batch --level=1',
      argv: ['sqlmap', '-u', 'https://api.staging.invisioned.internal/v2/admin/export', '--batch'],
      matchedRuleId: 'rule_argv_sqlmap',
      targetHost: 'api.staging.invisioned.internal',
      riskTier: 'L4',
      status: 'pending',
      decidedBy: null,
      decidedAt: null,
      excaliburRequired: true,
      createdAt: '2026-12-12T11:39:00.000Z',
    },
  ],
  activityLog: [
    {
      id: 'aact_01',
      timestamp: '2026-12-12T11:39:00.000Z',
      actor: 'Interception Gate',
      event: 'TOOL_CALL_HELD',
      detail: 'Matched argv-prefix rule ["sqlmap"] on Worker-03; awaiting Excalibur Bio-Auth approval.',
    },
    {
      id: 'aact_02',
      timestamp: '2026-12-12T10:42:00.000Z',
      actor: 'Retester Agent',
      event: 'FINDING_RETEST',
      detail: 'Retested fnd_001 (Cross-Tenant IDOR) -> Still reproducible (trf_001 replayed).',
    },
    {
      id: 'aact_03',
      timestamp: '2026-12-12T10:25:20.000Z',
      actor: 'Worker-02',
      event: 'FINDING_LOGGED',
      detail: 'Anchored fnd_002 to ast_ep_oauth with MITM recording trf_002 (POE-2).',
    },
  ],
};





