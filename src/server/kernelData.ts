import crypto from 'node:crypto';
import type {
  BifrostRealm,
  BifrostRoute,
  CanonicalDocSummary,
  ContextPacket,
  KbaAudioEnvelope,
  MemoryNode,
  MissionProposal,
  NotebookEntry,
  SwarmKnight,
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


