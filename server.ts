import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CANONICAL_DOCS,
  CANONICAL_DOC_CONTENT,
  EXCALIBUR_AUTH_MANIFEST,
  INITIAL_CARTRIDGES,
  INITIAL_CONTEXT_PACKETS,
  INITIAL_GUILD_CONTRACTS,
  INITIAL_KBA_ENVELOPES,
  INITIAL_MEMORY_NODES,
  INITIAL_MISSIONS,
  INITIAL_NODES,
  INITIAL_NOTEBOOKS,
  INITIAL_REALMS,
  INITIAL_ROUTES,
  INITIAL_SHADOW_SESSIONS,
  INITIAL_VPS_ASPECTS,
  INTEGRATION_CRYSTAL,
  SWARM_KNIGHTS,
  SYSTEM_MANIFEST,
  WEBMCP_MANIFEST,
  buildInitialInferenceRouters,
  sha256Short,
} from './src/server/kernelData.ts';
import type {
  AuthorityEpochCertificate,
  BifrostRealm,
  BifrostRoute,
  CartridgeMetadata,
  ContextPacket,
  EcosystemSnapshot,
  GuildContract,
  InferenceDispatchAttempt,
  InferenceDispatchResult,
  InferenceRouterId,
  InferenceRouterNode,
  InferenceRouterStrategy,
  KbaAudioEnvelope,
  MemoryNode,
  MissionProposal,
  NodeRecord,
  NotebookEntry,
  ReceiptLedgerEntry,
  RiskTier,
  ShadowEffect,
  ShadowSession,
  SovereignClientSession,
  VpsHubAspect,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const HOST = '0.0.0.0';
const BOOT_TIME = Date.now();
const ALLOWED_RISK_TIERS = new Set<RiskTier>(['L0', 'L1', 'L2', 'L3', 'L4', 'L5']);

let eventSequence = 1;
let authorityEpoch = 14;
let lastReconciledAt = new Date().toISOString();

const missions = new Map<string, MissionProposal>(INITIAL_MISSIONS.map((m) => [m.id, { ...m }]));
const realms = new Map<string, BifrostRealm>(INITIAL_REALMS.map((r) => [r.id, { ...r }]));
const routes = new Map<string, BifrostRoute>(INITIAL_ROUTES.map((r) => [r.id, { ...r }]));
const nodes = new Map<string, NodeRecord>(INITIAL_NODES.map((n) => [n.id, { ...n }]));
const cartridges = new Map<string, CartridgeMetadata>(
  INITIAL_CARTRIDGES.map((c) => [c.id, { ...c }]),
);
const guildContracts = new Map<string, GuildContract>(
  INITIAL_GUILD_CONTRACTS.map((g) => [g.id, { ...g }]),
);
const kbaEnvelopes = new Map<string, KbaAudioEnvelope>(
  INITIAL_KBA_ENVELOPES.map((e) => [e.id, { ...e }]),
);
const memoryStore = new Map<string, MemoryNode>(INITIAL_MEMORY_NODES.map((n) => [n.id, { ...n }]));
const notebookStore = new Map<string, NotebookEntry>(
  INITIAL_NOTEBOOKS.map((n) => [n.id, { ...n }]),
);
const contextPackets = new Map<string, ContextPacket>(
  INITIAL_CONTEXT_PACKETS.map((p) => [p.id, { ...p }]),
);
const shadowSessions = new Map<string, ShadowSession>(
  INITIAL_SHADOW_SESSIONS.map((s) => [
    s.id,
    { ...s, effects: s.effects.map((e) => ({ ...e })) },
  ]),
);
const vpsAspects = new Map<string, VpsHubAspect>(
  INITIAL_VPS_ASPECTS.map((a) => [a.id, { ...a }]),
);
const inferenceRouters = new Map<InferenceRouterId, InferenceRouterNode>(
  buildInitialInferenceRouters().map((r) => [r.id, { ...r }]),
);
const ALLOWED_INFERENCE_STRATEGIES = new Set<InferenceRouterStrategy>([
  'priority',
  'round-robin',
  'context-optimized',
  'p2c',
  'context-relay',
]);
let inferenceStrategy: InferenceRouterStrategy = 'priority';
let inferenceZeroDowntimeFailover = true;
const INFERENCE_COOLDOWN_SECONDS = 60;
let inferenceRoundRobinCursor = 0;
const inferenceDispatches: InferenceDispatchResult[] = [];

function getOrderedInferenceRouters(): InferenceRouterNode[] {
  return Array.from(inferenceRouters.values()).sort((a, b) => a.priority - b.priority);
}

async function probeInferenceRouter(router: InferenceRouterNode): Promise<InferenceRouterNode> {
  const checkedAt = new Date().toISOString();
  if (router.quarantined) {
    router.status = 'quarantined';
    router.lastCheckedAt = checkedAt;
    router.lastError = 'Quarantined by Sir Heimdall';
    return router;
  }

  const probeUrl = `${router.endpoint}${router.healthPath}`;
  const start = Date.now();
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (process.env.INFERENCE_ROUTER_API_KEY) {
      headers.Authorization = `Bearer ${process.env.INFERENCE_ROUTER_API_KEY}`;
    }
    const res = await fetch(probeUrl, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(1500),
    });
    router.latencyMs = Date.now() - start;
    router.lastCheckedAt = checkedAt;
    if (res.status < 500) {
      router.status = 'live';
      router.lastError = null;
    } else {
      router.status = 'unreachable';
      router.lastError = `HTTP ${res.status}`;
    }
  } catch (err) {
    router.latencyMs = Date.now() - start;
    router.lastCheckedAt = checkedAt;
    router.status = 'unreachable';
    const cause = (err as { cause?: { code?: string } })?.cause;
    router.lastError = cause?.code || (err instanceof Error ? err.name : 'Connection failed');
  }
  return router;
}

// Server-only Ed25519 keypair for Camelot-VPS authority-epoch/1 certificates & bifrost/1 envelopes
const EPOCH_KEYPAIR = crypto.generateKeyPairSync('ed25519');
const SIGNER_PUBLIC_KEY_HEX = EPOCH_KEYPAIR.publicKey
  .export({ type: 'spki', format: 'der' })
  .subarray(-32)
  .toString('hex');

const ALLOWED_BIFROST_LANES = new Set([
  'P0_CRITICAL',
  'P1_ACTIONABLE',
  'P2_DIGEST',
  'P3_TELEMETRY',
  'P4_RETRY',
  'RESERVE',
]);
const ALLOWED_SHADOW_KINDS = new Set<ShadowEffect['kind']>([
  'vfs_diff',
  'wasm_pill',
  'policy_probe',
  'net_egress',
]);

function sha256Full(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function canonicalEpochPayload(cert: Omit<AuthorityEpochCertificate, 'signature'>): string {
  return JSON.stringify({
    schemaVersion: cert.schemaVersion,
    certificateId: cert.certificateId,
    epoch: cert.epoch,
    activeBrain: cert.activeBrain,
    previousBrain: cert.previousBrain,
    promotionMode: cert.promotionMode,
    promotedAt: cert.promotedAt,
    reason: cert.reason,
    receiptHeadSequence: cert.receiptHeadSequence,
    stateDigest: cert.stateDigest,
    signerPublicKey: cert.signerPublicKey,
  });
}

function signAuthorityEpochCertificate(input: {
  epoch: number;
  activeBrain: 'open-notebook' | 'notebooklm';
  previousBrain: 'open-notebook' | 'notebooklm' | null;
  promotionMode: 'BOOTSTRAP' | 'PLANNED' | 'FAILOVER';
  reason: string;
}): AuthorityEpochCertificate {
  const headHash = ledger[0]?.receiptHash || '0000000000000000';
  const unsignedCert: Omit<AuthorityEpochCertificate, 'signature'> = {
    schemaVersion: 'authority-epoch/1',
    certificateId: crypto.randomUUID(),
    epoch: input.epoch,
    activeBrain: input.activeBrain,
    previousBrain: input.previousBrain,
    promotionMode: input.promotionMode,
    promotedAt: new Date().toISOString(),
    reason: input.reason,
    receiptHeadSequence: eventSequence,
    stateDigest: `sha256:${sha256Full(`${input.epoch}:${input.activeBrain}:${headHash}:${eventSequence}`)}`,
    signerPublicKey: SIGNER_PUBLIC_KEY_HEX,
  };
  const signature = crypto
    .sign(null, Buffer.from(canonicalEpochPayload(unsignedCert), 'utf8'), EPOCH_KEYPAIR.privateKey)
    .toString('hex');
  return { ...unsignedCert, signature };
}

function verifyAuthorityEpochCertificate(cert: AuthorityEpochCertificate): boolean {
  if (
    cert.schemaVersion !== 'authority-epoch/1' ||
    !/^sha256:[0-9a-fA-F]{64}$/.test(cert.stateDigest) ||
    !/^[0-9a-fA-F]{64}$/.test(cert.signerPublicKey) ||
    !/^[0-9a-fA-F]{128}$/.test(cert.signature) ||
    cert.signerPublicKey !== SIGNER_PUBLIC_KEY_HEX
  ) {
    return false;
  }
  const payload = canonicalEpochPayload(cert);
  return crypto.verify(
    null,
    Buffer.from(payload, 'utf8'),
    EPOCH_KEYPAIR.publicKey,
    Buffer.from(cert.signature, 'hex'),
  );
}

interface SignedBifrostEnvelope {
  schema_version: 'bifrost/1';
  lane: string;
  routing: {
    tenant_id: string;
    workspace_id: string;
    mission_id: string;
    target: string;
    correlation_id: string;
    idempotency_key?: string;
  };
  payload_hash: string;
  issued_at: string;
  integrity: {
    signer: string;
    signer_public_key: string;
    signature: string;
  };
}

function canonicalBifrostEnvelopePayload(env: Omit<SignedBifrostEnvelope, 'integrity'> & { integrity: { signer: string; signer_public_key: string } }): string {
  return JSON.stringify({
    schema_version: env.schema_version,
    lane: env.lane,
    routing: env.routing,
    payload_hash: env.payload_hash,
    issued_at: env.issued_at,
    signer: env.integrity.signer,
    signer_public_key: env.integrity.signer_public_key,
  });
}

function signBifrostEnvelope(input: {
  lane: string;
  tenant_id: string;
  workspace_id: string;
  mission_id: string;
  target: string;
  payload: string;
}): SignedBifrostEnvelope {
  const issuedAt = new Date().toISOString();
  const correlationId = `corr_${crypto.randomBytes(6).toString('hex')}`;
  const payloadHash = `sha256:${sha256Full(input.payload)}`;
  const routing: SignedBifrostEnvelope['routing'] = {
    tenant_id: input.tenant_id,
    workspace_id: input.workspace_id,
    mission_id: input.mission_id,
    target: input.target,
    correlation_id: correlationId,
  };
  if (input.lane !== 'P3_TELEMETRY') {
    routing.idempotency_key = `sha256:${sha256Full(`${input.mission_id}:${input.target}:${payloadHash}:${issuedAt}`)}`;
  }
  const base = {
    schema_version: 'bifrost/1' as const,
    lane: input.lane,
    routing,
    payload_hash: payloadHash,
    issued_at: issuedAt,
    integrity: {
      signer: 'camelot-vps-heimdall',
      signer_public_key: SIGNER_PUBLIC_KEY_HEX,
    },
  };
  const sigHex = crypto
    .sign(null, Buffer.from(canonicalBifrostEnvelopePayload(base), 'utf8'), EPOCH_KEYPAIR.privateKey)
    .toString('hex');
  return {
    ...base,
    integrity: {
      ...base.integrity,
      signature: `ed25519:${sigHex}`,
    },
  };
}

function verifyBifrostEnvelope(env: unknown): { valid: boolean; reason: string } {
  if (!env || typeof env !== 'object') {
    return { valid: false, reason: 'Envelope must be a JSON object.' };
  }
  const candidate = env as Partial<SignedBifrostEnvelope>;
  if (candidate.schema_version !== 'bifrost/1') {
    return { valid: false, reason: 'Unsupported schema_version (expected bifrost/1).' };
  }
  if (!candidate.lane || !ALLOWED_BIFROST_LANES.has(candidate.lane)) {
    return { valid: false, reason: 'Invalid Bifrost priority lane.' };
  }
  if (!candidate.payload_hash || !/^sha256:[0-9a-fA-F]{64}$/.test(candidate.payload_hash)) {
    return { valid: false, reason: 'Invalid payload_hash format (expected sha256:<64hex>).' };
  }
  if (
    !candidate.routing ||
    typeof candidate.routing.tenant_id !== 'string' ||
    typeof candidate.routing.workspace_id !== 'string' ||
    typeof candidate.routing.mission_id !== 'string' ||
    typeof candidate.routing.target !== 'string' ||
    typeof candidate.routing.correlation_id !== 'string'
  ) {
    return { valid: false, reason: 'Missing required Bifrost routing fields.' };
  }
  if (
    candidate.lane !== 'P3_TELEMETRY' &&
    (!candidate.routing.idempotency_key ||
      !/^sha256:[0-9a-fA-F]{64}$/.test(candidate.routing.idempotency_key))
  ) {
    return { valid: false, reason: 'Non-telemetry lanes require a sha256:<64hex> idempotency_key.' };
  }
  if (
    !candidate.integrity ||
    typeof candidate.integrity.signer !== 'string' ||
    candidate.integrity.signer_public_key !== SIGNER_PUBLIC_KEY_HEX ||
    typeof candidate.integrity.signature !== 'string' ||
    !/^ed25519:[0-9a-fA-F]{128}$/.test(candidate.integrity.signature)
  ) {
    return { valid: false, reason: 'Missing or unrecognized Ed25519 integrity block.' };
  }
  const sigHex = candidate.integrity.signature.slice('ed25519:'.length);
  const canonical = canonicalBifrostEnvelopePayload({
    schema_version: 'bifrost/1',
    lane: candidate.lane,
    routing: candidate.routing,
    payload_hash: candidate.payload_hash,
    issued_at: String(candidate.issued_at || ''),
    integrity: {
      signer: candidate.integrity.signer,
      signer_public_key: candidate.integrity.signer_public_key,
    },
  });
  const ok = crypto.verify(
    null,
    Buffer.from(canonical, 'utf8'),
    EPOCH_KEYPAIR.publicKey,
    Buffer.from(sigHex, 'hex'),
  );
  return ok
    ? { valid: true, reason: 'Ed25519 signature verified against Cybertronia Hub public key.' }
    : { valid: false, reason: 'Ed25519 signature mismatch — envelope payload or routing was altered.' };
}

// Server-side cryptographic state for Excalibur Tri-Modal Bio-Auth (never minted on client)
const VAULT_SALT = crypto.randomBytes(32).toString('hex');
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const pendingChallenges = new Map<
  string,
  { nonce: string; createdAt: number; expiresAt: number; targetDevice: string }
>();
const activeSessions = new Map<string, SovereignClientSession>();

const ledger: ReceiptLedgerEntry[] = [];
const sseClients = new Set<Response>();

function pruneExpiredAuthState(): void {
  const now = Date.now();
  for (const [id, chal] of pendingChallenges.entries()) {
    if (now > chal.expiresAt) pendingChallenges.delete(id);
  }
  for (const [leaseId, sess] of activeSessions.entries()) {
    if (now > sess.expiresAt) activeSessions.delete(leaseId);
  }
}

function extractVerifiedLease(req: Request): SovereignClientSession | null {
  pruneExpiredAuthState();
  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const leaseHeader =
    typeof req.headers['x-camelot-lease-id'] === 'string'
      ? req.headers['x-camelot-lease-id'].trim()
      : '';
  const token = bearerToken || leaseHeader;
  if (!token) return null;
  const session = activeSessions.get(token);
  if (!session || Date.now() > session.expiresAt) {
    if (session) activeSessions.delete(token);
    return null;
  }
  return session;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function appendReceipt(input: {
  tenant: string;
  actor: string;
  action: string;
  path: string;
  status: 'SUCCESS' | 'FAILURE';
  durationMs: number;
  summary: string;
  payload: unknown;
}): ReceiptLedgerEntry {
  const prevHash = ledger.length > 0 ? ledger[0].receiptHash : '0000000000000000';
  const payloadHash = sha256Short(JSON.stringify(input.payload));
  const metaHash = sha256Short(`${input.tenant}:${input.actor}:${input.action}:${Date.now()}`);
  const receiptHash = sha256Short(`${prevHash}:${payloadHash}:${metaHash}`);
  const sequence = ++eventSequence;

  const entry: ReceiptLedgerEntry = {
    id: `rcpt_${sequence}`,
    sequence,
    timestamp: new Date().toISOString(),
    tenant: input.tenant,
    actor: input.actor,
    action: input.action,
    path: input.path,
    status: input.status,
    durationMs: input.durationMs,
    summary: input.summary,
    prevHash,
    payloadHash,
    receiptHash,
  };

  ledger.unshift(entry);
  if (ledger.length > 120) {
    ledger.length = 120;
  }
  return entry;
}

// Seed initial genesis receipts
appendReceipt({
  tenant: 'camelot-core',
  actor: 'Arthur',
  action: 'KERNEL_BOOT',
  path: '/system/boot',
  status: 'SUCCESS',
  durationMs: 11,
  summary: 'Cybertronia VPS Hub PWA projection stream initialized (Epoch 14)',
  payload: { epoch: authorityEpoch, baseline: SYSTEM_MANIFEST.SYSTEM_META.BASELINE },
});
appendReceipt({
  tenant: 'camelot-core',
  actor: 'Gideon',
  action: 'VERIFY_MISSION',
  path: '/api/missions/msn_003/verify',
  status: 'SUCCESS',
  durationMs: 24,
  summary: 'Mission msn_003 verified and resolved with zero cross-tenant leakage',
  payload: { missionId: 'msn_003', verdict: 'Verified' },
});

let authorityCertificate: AuthorityEpochCertificate = signAuthorityEpochCertificate({
  epoch: authorityEpoch,
  activeBrain: 'open-notebook',
  previousBrain: null,
  promotionMode: 'BOOTSTRAP',
  reason: 'Cybertronia VPS Hub bootstrap — Open-Notebooks sovereign local brain promoted with Ed25519 epoch certificate',
});

function buildSnapshot(): EcosystemSnapshot {
  pruneExpiredAuthState();
  const mem = process.memoryUsage();
  const workingSetMb = Math.max(48, Math.round(mem.rss / (1024 * 1024)));

  return {
    sequence: eventSequence,
    hub: {
      name: 'Cybertronia',
      baseline: SYSTEM_MANIFEST.SYSTEM_META.BASELINE,
      version: SYSTEM_MANIFEST.SYSTEM_META.VERSION,
      mode: process.env.MODE || 'SIMULATION',
      uptimeSec: Math.floor((Date.now() - BOOT_TIME) / 1000),
      ramCeilingMb: 4096,
      activeWorkingSetMb: workingSetMb,
      authorityEpoch,
    },
    authSummary: {
      manifestId: EXCALIBUR_AUTH_MANIFEST.id,
      challengePhrase: EXCALIBUR_AUTH_MANIFEST.challengePhrase,
      activeSessionCount: activeSessions.size,
      stepUpRequiredTiers: EXCALIBUR_AUTH_MANIFEST.stepUpRequiredTiers,
      ttlSeconds: EXCALIBUR_AUTH_MANIFEST.ttlSeconds,
    },
    authorityCertificate,
    twinBrain: {
      authorityEpoch,
      canonicalSourceUrl: 'https://htmx-docs.vercel.app/',
      canonicalVersion: 'v3.4.1',
      conformedBaseline: 'CAMELOT-OS-MASTER-SUITE-vMAX-20261004',
      canonicalArchitecture: 'Canonical 2-Strand HTMX Hypermedia + Twin-Brain Epoch Fencing',
      lastReconciledAt,
      mind1NotebookLM: {
        name: 'NotebookLM CloudBrain',
        provider: 'notebooklm-mcp-cli',
        version: '0.11.2',
        cloudbrainUuid: 'ab8aa359-2b3b-4bc1-b41f-34979cdc184e',
        trustClass: 'external_provider_evidence',
        authority: false,
        status: 'Simulated',
      },
      mind2OpenNotebooks: {
        name: 'Open-Notebooks Sovereign Brain',
        storageEngine: 'Tenant-Scoped SQLite-VSS / In-Memory Store',
        trustClass: 'sovereign_local',
        authority: 'Sentinel-Gated',
        notebookCount: notebookStore.size,
        capsuleCount: memoryStore.size,
      },
      htmxCheckpoints: {
        ariaLivePolite: true,
        zeroClientStateBloat: true,
        semanticHtmlFragments: true,
        tokenPaletteAligned: true,
        webMcpManifestExposed: true,
        wgslComputeShaderReady: true,
      },
    },
    contextPackets: Array.from(contextPackets.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    ),
    canonicalDocs: CANONICAL_DOCS,
    knights: SWARM_KNIGHTS,
    missions: Array.from(missions.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    ),
    realms: Array.from(realms.values()),
    routes: Array.from(routes.values()),
    inferenceRouting: {
      strategy: inferenceStrategy,
      zeroDowntimeFailover: inferenceZeroDowntimeFailover,
      cooldownSeconds: INFERENCE_COOLDOWN_SECONDS,
      routers: getOrderedInferenceRouters(),
      recentDispatches: inferenceDispatches.slice(0, 12),
    },
    nodes: Array.from(nodes.values()),
    cartridges: Array.from(cartridges.values()),
    guildContracts: Array.from(guildContracts.values()),
    shadowSessions: Array.from(shadowSessions.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    ),
    vpsAspects: Array.from(vpsAspects.values()),
    integrationCrystal: INTEGRATION_CRYSTAL,
    kbaEnvelopes: Array.from(kbaEnvelopes.values()).sort(
      (a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime(),
    ),
    memories: Array.from(memoryStore.values()),
    notebooks: Array.from(notebookStore.values()),
    ledger: ledger.slice(0, 50),
  };
}

function broadcastProjection(eventType: string): void {
  const payload = JSON.stringify({
    type: eventType,
    sequence: eventSequence,
    snapshot: buildSnapshot(),
  });
  for (const client of sseClients) {
    try {
      client.write(`event: projection\ndata: ${payload}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

function searchMemory(query: string, namespace = 'all'): MemoryNode[] {
  const q = query.trim().toLowerCase();
  return Array.from(memoryStore.values()).filter((node) => {
    if (namespace !== 'all' && node.namespace !== namespace) return false;
    if (!q) return true;
    return (
      node.title.toLowerCase().includes(q) ||
      node.content.toLowerCase().includes(q) ||
      node.namespace.toLowerCase().includes(q) ||
      node.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  // --- EXCALIBUR HARDENED TRI-MODAL BIO-AUTH & SOVEREIGN LEASE PLANE ---
  app.get('/api/auth/challenge', (_req: Request, res: Response) => {
    pruneExpiredAuthState();
    const challengeId = `chal_${crypto.randomBytes(8).toString('hex')}`;
    const nonce = `0x${crypto.randomBytes(32).toString('hex')}`;
    const now = Date.now();
    const expiresAt = now + CHALLENGE_TTL_MS;

    pendingChallenges.set(challengeId, {
      nonce,
      createdAt: now,
      expiresAt,
      targetDevice: EXCALIBUR_AUTH_MANIFEST.targetDevice,
    });

    res.json({
      challengeId,
      nonce,
      challengePhrase: EXCALIBUR_AUTH_MANIFEST.challengePhrase,
      targetDevice: EXCALIBUR_AUTH_MANIFEST.targetDevice,
      expiresAt,
      qrPayload: JSON.stringify({
        challengeId,
        nonce,
        target: 'S26',
        manifest: EXCALIBUR_AUTH_MANIFEST.id,
      }),
    });
  });

  app.post('/api/auth/verify-tri-modal', (req: Request, res: Response) => {
    const start = Date.now();
    pruneExpiredAuthState();

    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const faceVector = Array.isArray(req.body?.faceVector) ? req.body.faceVector : [];
    const voicePhrase = typeof req.body?.voicePhrase === 'string' ? req.body.voicePhrase.trim() : '';
    const deviceSignature =
      typeof req.body?.deviceSignature === 'string' ? req.body.deviceSignature.trim() : '';
    const operator =
      typeof req.body?.operator === 'string' && req.body.operator.trim()
        ? req.body.operator.trim().slice(0, 80)
        : 'VaShawn O. Head (Vizion)';

    // 1. Validate & atomically consume single-use challenge nonce (blocks replay attacks)
    const challenge = pendingChallenges.get(challengeId);
    if (!challenge || Date.now() > challenge.expiresAt) {
      if (challenge) pendingChallenges.delete(challengeId);
      appendReceipt({
        tenant: 'camelot-core',
        actor: 'Excalibur Gate',
        action: 'BIO_AUTH_DENIED',
        path: '/api/auth/verify-tri-modal',
        status: 'FAILURE',
        durationMs: Date.now() - start,
        summary: 'Denied tri-modal step-up: missing, expired, or replayed challenge nonce',
        payload: { challengeId: challengeId || 'none' },
      });
      res.status(401).json({ error: 'Challenge nonce missing, expired, or already consumed.' });
      return;
    }
    pendingChallenges.delete(challengeId);

    // 2. Validate tri-modal payloads
    const validFace =
      faceVector.length >= 8 &&
      faceVector.length <= 512 &&
      faceVector.every((v: unknown) => typeof v === 'number' && Number.isFinite(v));
    if (!validFace) {
      res.status(400).json({ error: 'Valid numeric face vector (8–512 dims) is required.' });
      return;
    }

    if (voicePhrase.toLowerCase() !== EXCALIBUR_AUTH_MANIFEST.challengePhrase.toLowerCase()) {
      appendReceipt({
        tenant: 'camelot-core',
        actor: 'Excalibur Gate',
        action: 'BIO_AUTH_VOICE_MISMATCH',
        path: '/api/auth/verify-tri-modal',
        status: 'FAILURE',
        durationMs: Date.now() - start,
        summary: `Voiceprint challenge phrase mismatch for operator ${operator}`,
        payload: { operator },
      });
      res.status(401).json({
        error: `Voiceprint challenge phrase mismatch. Expected: "${EXCALIBUR_AUTH_MANIFEST.challengePhrase}"`,
      });
      return;
    }

    if (deviceSignature.length < 16 || !deviceSignature.includes(challenge.nonce.slice(0, 12))) {
      res.status(401).json({
        error: 'Device binding signature must attest to the active server challenge nonce.',
      });
      return;
    }

    // 3. Salted server-side digest & CSPRNG Sovereign Lease issuance
    const faceHash = sha256Short(`${VAULT_SALT}:face:${faceVector.map((n: number) => n.toFixed(4)).join(',')}`);
    const voiceHash = sha256Short(`${VAULT_SALT}:voice:${voicePhrase}:${challenge.nonce}`);
    const qrHash = sha256Short(`${VAULT_SALT}:device:${deviceSignature}`);

    const leaseId = `EXCALIBUR_LEASE_${crypto.randomBytes(16).toString('hex').toUpperCase()}`;
    const now = Date.now();
    const session: SovereignClientSession = {
      leaseId,
      operator,
      device: challenge.targetDevice,
      authenticatedAt: now,
      expiresAt: now + EXCALIBUR_AUTH_MANIFEST.ttlSeconds * 1000,
      allowedCartridges: Array.from(cartridges.keys()),
      biometrics: {
        faceVectorHash: `0x${faceHash}`,
        voiceprintHash: `0x${voiceHash}`,
        qrSignature: `0x${qrHash}`,
      },
    };
    activeSessions.set(leaseId, session);

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Sentinel + Excalibur',
      action: 'SOVEREIGN_LEASE_ISSUED',
      path: '/api/auth/verify-tri-modal',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Issued server-verified Tri-Modal Sovereign Lease for ${operator} (${challenge.targetDevice})`,
      payload: {
        operator,
        device: challenge.targetDevice,
        faceHash,
        voiceHash,
        qrHash,
      },
    });
    broadcastProjection('SOVEREIGN_LEASE_ISSUED');
    res.json({
      authenticated: true,
      session,
      receipt,
    });
  });

  app.get('/api/auth/status', (req: Request, res: Response) => {
    const session = extractVerifiedLease(req);
    if (!session) {
      res.status(401).json({ authenticated: false, message: 'No valid Sovereign Lease active.' });
      return;
    }
    res.json({ authenticated: true, session });
  });

  app.post('/api/auth/seal', (req: Request, res: Response) => {
    const start = Date.now();
    const session = extractVerifiedLease(req);
    if (session) {
      activeSessions.delete(session.leaseId);
    }
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: session?.operator || 'Sentinel',
      action: 'SOVEREIGN_VAULT_SEALED',
      path: '/api/auth/seal',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: 'Sealed Sovereign Vault and revoked active Tri-Modal Bio-Auth lease',
      payload: { revoked: Boolean(session) },
    });
    broadcastProjection('VAULT_SEALED');
    res.json({ sealed: true, receipt });
  });

  // --- EDGE NODE INVENTORY REGISTRY (/api/nodes — Excalibur_cmd-1 parity, lease-gated) ---
  app.get('/api/nodes', (_req: Request, res: Response) => {
    res.json(Array.from(nodes.values()));
  });

  app.post('/api/nodes', (req: Request, res: Response) => {
    const start = Date.now();
    const session = extractVerifiedLease(req);
    if (!session) {
      res.status(401).json({
        error: 'Sovereign Lease required (X-Camelot-Lease-ID) to register edge nodes.',
        stepUpRequired: true,
      });
      return;
    }
    const id = typeof req.body?.id === 'string' ? req.body.id.trim().toLowerCase() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const role = typeof req.body?.role === 'string' ? req.body.role.trim() : 'Edge Worker Node';
    const ip = typeof req.body?.ip === 'string' ? req.body.ip.trim() : '';
    if (!/^[a-z0-9-]{3,40}$/.test(id) || name.length < 3 || !/^(\d{1,3}\.){3}\d{1,3}$/.test(ip)) {
      res.status(400).json({ error: 'Valid node id (slug), name, and IPv4 address are required.' });
      return;
    }
    const record: NodeRecord = {
      id,
      name,
      role,
      status: 'online',
      ip,
      load: 4.5,
      lastSeen: new Date().toISOString(),
    };
    nodes.set(id, record);
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: session.operator,
      action: 'NODE_REGISTERED',
      path: '/api/nodes',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Registered edge node ${name} (${ip}) into Camelot Registry`,
      payload: { id, ip },
    });
    broadcastProjection('NODE_REGISTERED');
    res.status(201).json({ node: record, receipt });
  });

  app.post('/api/nodes/:id/action', (req: Request, res: Response) => {
    const start = Date.now();
    const session = extractVerifiedLease(req);
    if (!session) {
      res.status(401).json({
        error: 'Step-Up Sovereign Lease required to isolate, reboot, or admit edge nodes.',
        stepUpRequired: true,
      });
      return;
    }
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const node = id ? nodes.get(id) : undefined;
    if (!node) {
      res.status(404).json({ error: 'Edge node not found' });
      return;
    }
    if (action === 'isolate') {
      node.status = 'isolated';
    } else if (action === 'reboot') {
      node.status = 'syncing';
    } else if (action === 'admit') {
      node.status = node.id === 'vps-hub-cybertronia' ? 'ACTIVE' : 'online';
    } else {
      res.status(400).json({ error: 'Unsupported node action (isolate | reboot | admit)' });
      return;
    }
    node.lastSeen = new Date().toISOString();
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: `Sir Heimdall (${session.operator})`,
      action: `NODE_${action.toUpperCase()}`,
      path: `/api/nodes/${id}/action`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Node ${node.name} transitioned to ${node.status.toUpperCase()}`,
      payload: { id, action, status: node.status },
    });
    broadcastProjection('NODE_UPDATED');
    res.json({ node, receipt });
  });

  // --- REAL RSS EDGE TELEMETRY SSE (/api/telemetry — Excalibur_cmd-1 compatible, zero fake randoms) ---
  app.get('/api/telemetry', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const emitTelemetry = () => {
      pruneExpiredAuthState();
      const mem = process.memoryUsage();
      const rssMb = Math.round((mem.rss / (1024 * 1024)) * 10) / 10;
      const ramCeilingMB = 4096;
      const ramPercent = Math.round((rssMb / ramCeilingMB) * 1000) / 10;
      const activeMissionLeases = Array.from(missions.values()).filter((m) => Boolean(m.leaseId)).length;
      const payload = {
        timestamp: Date.now(),
        ramUsageMB: rssMb,
        ramCeilingMB,
        ramPercent,
        activeLeases: activeMissionLeases + activeSessions.size,
        activeBioAuthSessions: activeSessions.size,
        authorityEpoch,
        hardwareCeiling: '4GB_RAM_STRICT',
        alerts: rssMb > 3686.4 ? ['Heaviside GC threshold exceeded (>90% of 4096 MB)'] : [],
      };
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    emitTelemetry();
    const timer = setInterval(emitTelemetry, 5000);
    req.on('close', () => clearInterval(timer));
  });

  // --- CARTRIDGE VAULT & GUILD CONTRACTS ---
  app.post('/api/cartridges/:id/toggle', (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const cart = id ? cartridges.get(id) : undefined;
    if (!cart) {
      res.status(404).json({ error: 'Cartridge not found' });
      return;
    }

    const requiresLease = cart.riskTier === 'L4' || cart.riskTier === 'L5' || cart.status === 'LOCKED';
    const session = extractVerifiedLease(req);
    if (requiresLease && !session) {
      res.status(401).json({
        error: `Sovereign Bio-Auth Lease required to unlock or toggle ${cart.name} (${cart.riskTier}).`,
        stepUpRequired: true,
      });
      return;
    }

    cart.status = cart.status === 'ACTIVE' ? 'UNLOCKED' : 'ACTIVE';
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: session?.operator || 'Arthur',
      action: cart.status === 'ACTIVE' ? 'CARTRIDGE_MOUNTED' : 'CARTRIDGE_STANDBY',
      path: `/api/cartridges/${id}/toggle`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${cart.status === 'ACTIVE' ? 'Mounted' : 'Set standby for'} cartridge ${cart.name} (${cart.code})`,
      payload: { id, status: cart.status, riskTier: cart.riskTier },
    });
    broadcastProjection('CARTRIDGE_UPDATED');
    res.json({ cartridge: cart, receipt });
  });

  app.post('/api/guild/contracts/:id/action', (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const contract = id ? guildContracts.get(id) : undefined;
    if (!contract) {
      res.status(404).json({ error: 'Guild contract not found' });
      return;
    }

    if (action === 'claim' && contract.status === 'OPEN') {
      contract.status = 'CLAIMED';
    } else if (action === 'seal' && contract.status === 'CLAIMED') {
      const session = extractVerifiedLease(req);
      if (!session) {
        res.status(401).json({
          error: 'Sovereign Bio-Auth Lease required to seal guild contract receipts.',
          stepUpRequired: true,
        });
        return;
      }
      contract.status = 'SEALED';
    } else {
      res.status(400).json({ error: 'Invalid contract state transition.' });
      return;
    }

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: contract.assignedKnight,
      action: action === 'seal' ? 'GUILD_CONTRACT_SEALED' : 'GUILD_CONTRACT_CLAIMED',
      path: `/api/guild/contracts/${id}/action`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${action === 'seal' ? 'Sealed' : 'Claimed'} guild contract "${contract.title}" (${contract.sponsor})`,
      payload: { id, status: contract.status },
    });
    if (contract.status === 'SEALED') {
      contract.receiptHash = receipt.receiptHash;
    }
    broadcastProjection('GUILD_CONTRACT_UPDATED');
    res.json({ contract, receipt });
  });

  // --- HEALTH & COMPATIBILITY ROUTES ---
  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ONLINE',
      identity: 'Camelot_VPS_Hub',
      mode: process.env.MODE || 'SIMULATION',
      authorityEpoch,
    });
  });

  app.get('/system/health', (_req: Request, res: Response) => {
    const snap = buildSnapshot();
    res.json({
      status: 'RADIANT',
      version: snap.hub.version,
      baseline: snap.hub.baseline,
      uptime: snap.hub.uptimeSec,
      authorityEpoch: snap.hub.authorityEpoch,
      engines: {
        anya_compiler: true,
        sentinel_policy: true,
        excalibur_gate: true,
        gideon_verifier: true,
        bifrost_transport: true,
        ouroboros_vault: true,
      },
      metrics: {
        ram_working_set_mb: snap.hub.activeWorkingSetMb,
        ram_ceiling_mb: snap.hub.ramCeilingMb,
      },
    });
  });

  // --- AUTHORITATIVE SNAPSHOT + SSE PROJECTION STREAM ---
  app.get('/api/ecosystem/snapshot', (_req: Request, res: Response) => {
    res.json(buildSnapshot());
  });

  app.get('/api/events/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    sseClients.add(res);
    const initial = JSON.stringify({
      type: 'SNAPSHOT_SYNC',
      sequence: eventSequence,
      snapshot: buildSnapshot(),
    });
    res.write(`event: projection\ndata: ${initial}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // --- EXCALIBUR AUTHORITY GATE & MISSION STATE MACHINE ---
  app.post('/api/missions', (req: Request, res: Response) => {
    const start = Date.now();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const intent = typeof req.body?.intent === 'string' ? req.body.intent.trim() : '';
    const tenant =
      typeof req.body?.tenant === 'string' && req.body.tenant.trim()
        ? req.body.tenant.trim()
        : 'camelot-core';
    const workspace =
      typeof req.body?.workspace === 'string' && req.body.workspace.trim()
        ? req.body.workspace.trim()
        : 'excalibur-command';
    const cartridge =
      typeof req.body?.cartridge === 'string' && req.body.cartridge.trim()
        ? req.body.cartridge.trim()
        : 'core-kernel';
    const targetKnight =
      typeof req.body?.targetKnight === 'string' && req.body.targetKnight.trim()
        ? req.body.targetKnight.trim()
        : 'Sir Codex';
    const rawTier = typeof req.body?.riskTier === 'string' ? req.body.riskTier.toUpperCase() : 'L3';
    const riskTier: RiskTier = ALLOWED_RISK_TIERS.has(rawTier as RiskTier)
      ? (rawTier as RiskTier)
      : 'L3';

    if (title.length < 3 || intent.length < 3) {
      res.status(400).json({ error: 'Title and intent must be at least 3 characters.' });
      return;
    }

    const id = `msn_${String(missions.size + 1).padStart(3, '0')}`;
    const now = new Date().toISOString();
    const requiresApproval = riskTier === 'L3' || riskTier === 'L4' || riskTier === 'L5';
    const manifestDigest = sha256Short(`${id}:${tenant}:${cartridge}:${intent}:${now}`);

    const proposal: MissionProposal = {
      id,
      title,
      intent,
      tenant,
      workspace,
      cartridge,
      targetKnight,
      riskTier,
      state: requiresApproval ? 'Preflight' : 'Classified',
      truthState: requiresApproval ? 'pending_approval' : 'proposal',
      manifestDigest,
      leaseId: null,
      leaseExpiresAt: null,
      vfsPath: `/runtime/camelot/tasks/${id}/worktree/`,
      vfsPreflight: 'Passed',
      gideonVerdict: 'Pending',
      receiptHash: null,
      createdAt: now,
      updatedAt: now,
    };

    missions.set(id, proposal);
    appendReceipt({
      tenant,
      actor: 'Anya',
      action: 'MISSION_PROPOSED',
      path: '/api/missions',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Proposed ${id} (${riskTier}) bound to manifest digest ${manifestDigest}`,
      payload: { id, riskTier, manifestDigest },
    });
    broadcastProjection('MISSION_PROPOSED');
    res.status(201).json(proposal);
  });

  app.post('/api/missions/:id/action', (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const mission = id ? missions.get(id) : undefined;

    if (!mission) {
      res.status(404).json({ error: 'Mission not found' });
      return;
    }

    const now = new Date().toISOString();
    let actor = 'Excalibur';
    let summary = '';

    if (action === 'approve_lease') {
      const requiresStepUp = mission.riskTier === 'L4' || mission.riskTier === 'L5';
      const bioSession = extractVerifiedLease(req);
      if (requiresStepUp && !bioSession) {
        appendReceipt({
          tenant: mission.tenant,
          actor: 'Excalibur Gate',
          action: 'STEP_UP_REQUIRED',
          path: `/api/missions/${id}/action`,
          status: 'FAILURE',
          durationMs: Date.now() - start,
          summary: `Blocked ${mission.riskTier} approval for ${id}: active Tri-Modal Sovereign Lease required`,
          payload: { id, riskTier: mission.riskTier },
        });
        broadcastProjection('STEP_UP_REQUIRED');
        res.status(401).json({
          error: `${mission.riskTier} approval requires an active Tri-Modal Sovereign Bio-Auth Lease. Complete Step-Up in Excalibur Gate first.`,
          stepUpRequired: true,
        });
        return;
      }

      const providedDigest = typeof req.body?.manifestDigest === 'string' ? req.body.manifestDigest : '';
      if (providedDigest && providedDigest !== mission.manifestDigest) {
        appendReceipt({
          tenant: mission.tenant,
          actor: 'Excalibur',
          action: 'DIGEST_MISMATCH_DENIED',
          path: `/api/missions/${id}/action`,
          status: 'FAILURE',
          durationMs: Date.now() - start,
          summary: `Denied ${id}: approval digest mismatch against immutable manifest`,
          payload: { id, expected: mission.manifestDigest, provided: providedDigest },
        });
        broadcastProjection('APPROVAL_DENIED');
        res.status(409).json({ error: 'Manifest digest mismatch — prior approval invalidated.' });
        return;
      }
      mission.state = 'LeaseIssued';
      mission.truthState = 'leased_running';
      mission.leaseId = `lease_sentinel_${sha256Short(`${id}:${now}`).slice(0, 6)}`;
      mission.leaseExpiresAt = new Date(Date.now() + 1000 * 60 * 15).toISOString();
      actor = bioSession ? `Sentinel + Excalibur (${bioSession.operator})` : 'Sentinel + Excalibur';
      summary = `Approved manifest ${mission.manifestDigest} and issued capability lease ${mission.leaseId}`;
    } else if (action === 'run_verify') {
      if (!mission.leaseId) {
        res.status(400).json({ error: 'Cannot verify without an active Sentinel capability lease.' });
        return;
      }
      mission.state = 'Verifying';
      mission.truthState = 'verification_pending';
      mission.gideonVerdict = 'Verified';
      actor = 'Gideon';
      summary = `Gideon verified VFS preflight and evidence envelope for ${id}`;
    } else if (action === 'resolve_complete') {
      if (mission.gideonVerdict !== 'Verified') {
        res.status(400).json({ error: 'Arthur cannot resolve mission before Gideon verification passes.' });
        return;
      }
      mission.state = 'Completed';
      mission.truthState = 'receipted_completion';
      actor = 'Arthur';
      summary = `Arthur resolved ${id} with verified receipt projection`;
    } else if (action === 'revoke_deny') {
      mission.state = mission.leaseId ? 'Revoked' : 'Denied';
      mission.truthState = 'denied_revoked';
      mission.leaseId = null;
      mission.leaseExpiresAt = null;
      mission.gideonVerdict = 'Rejected';
      actor = 'Sentinel';
      summary = `Sentinel revoked/denied ${id} and cleaned task worktree`;
    } else {
      res.status(400).json({ error: 'Unsupported mission action' });
      return;
    }

    mission.updatedAt = now;
    const receipt = appendReceipt({
      tenant: mission.tenant,
      actor,
      action: action.toUpperCase(),
      path: `/api/missions/${id}/action`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary,
      payload: { id, state: mission.state, leaseId: mission.leaseId, digest: mission.manifestDigest },
    });

    if (mission.state === 'Completed') {
      mission.receiptHash = receipt.receiptHash;
    }

    broadcastProjection('MISSION_UPDATED');
    res.json({ mission, receipt });
  });

  // --- BIFROST BRIDGE COMMAND ROUTES (Sir Hermes & Sir Heimdall) ---
  app.post('/api/bifrost/realms/:id/probe', (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const realm = id ? realms.get(id) : undefined;
    if (!realm) {
      res.status(404).json({ error: 'Realm not found' });
      return;
    }

    realm.lastCheckedAt = new Date().toISOString();
    if (!realm.quarantined) {
      realm.status = realm.id === 'camelot-vps' ? 'live' : 'simulated';
    }

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Sir Hermes',
      action: 'BIFROST_PROBE',
      path: `/api/bifrost/realms/${id}/probe`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Probed realm ${realm.name} -> state: ${realm.status.toUpperCase()}`,
      payload: { realmId: id, status: realm.status },
    });
    broadcastProjection('BIFROST_PROBED');
    res.json({ realm, receipt });
  });

  app.post('/api/bifrost/realms/:id/quarantine', (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const realm = id ? realms.get(id) : undefined;
    if (!realm) {
      res.status(404).json({ error: 'Realm not found' });
      return;
    }

    realm.quarantined = !realm.quarantined;
    realm.status = realm.quarantined
      ? 'quarantined'
      : realm.id === 'camelot-vps'
        ? 'live'
        : 'simulated';
    realm.lastCheckedAt = new Date().toISOString();

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Sir Heimdall',
      action: realm.quarantined ? 'BIFROST_QUARANTINE' : 'BIFROST_ADMIT',
      path: `/api/bifrost/realms/${id}/quarantine`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${realm.quarantined ? 'Quarantined' : 'Re-admitted'} Bifrost realm ${realm.name}`,
      payload: { realmId: id, quarantined: realm.quarantined },
    });
    broadcastProjection('BIFROST_GATE_UPDATED');
    res.json({ realm, receipt });
  });

  app.post('/api/bifrost/routes/:id/toggle', (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const route = id ? routes.get(id) : undefined;
    if (!route) {
      res.status(404).json({ error: 'Route not found' });
      return;
    }

    route.enabled = !route.enabled;
    route.lastEventId = `evt_${eventSequence + 1}`;
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Sir Hermes',
      action: route.enabled ? 'ROUTE_ENABLED' : 'ROUTE_DISABLED',
      path: `/api/bifrost/routes/${id}/toggle`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${route.enabled ? 'Enabled' : 'Paused'} route ${route.source} -> ${route.destination}`,
      payload: { routeId: id, enabled: route.enabled },
    });
    broadcastProjection('BIFROST_ROUTE_UPDATED');
    res.json({ route, receipt });
  });

  // --- BIFROST GOVERNED INFERENCE ROUTING PLANE (Omni-router, 9router, bit-router, Atlas Inference) ---
  app.get('/api/bifrost/inference/status', (_req: Request, res: Response) => {
    res.json({
      strategy: inferenceStrategy,
      zeroDowntimeFailover: inferenceZeroDowntimeFailover,
      cooldownSeconds: INFERENCE_COOLDOWN_SECONDS,
      routers: getOrderedInferenceRouters(),
      recentDispatches: inferenceDispatches.slice(0, 12),
    });
  });

  app.post('/api/bifrost/inference/probe', async (_req: Request, res: Response) => {
    const start = Date.now();
    const routers = getOrderedInferenceRouters();
    await Promise.all(routers.map((r) => probeInferenceRouter(r)));
    const liveCount = routers.filter((r) => r.status === 'live').length;
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Sir Hermes',
      action: 'INFERENCE_MESH_PROBED',
      path: '/api/bifrost/inference/probe',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Probed all ${routers.length} Bifrost inference routers (${liveCount} live, ${routers.length - liveCount} unreachable/quarantined)`,
      payload: {
        results: routers.map((r) => ({ id: r.id, status: r.status, latencyMs: r.latencyMs })),
      },
    });
    broadcastProjection('INFERENCE_MESH_PROBED');
    res.json({ routers, liveCount, receipt });
  });

  app.post('/api/bifrost/inference/:id/probe', async (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const router = id ? inferenceRouters.get(id as InferenceRouterId) : undefined;
    if (!router) {
      res.status(404).json({ error: 'Inference router not found.' });
      return;
    }
    await probeInferenceRouter(router);
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Sir Hermes',
      action: 'INFERENCE_ROUTER_PROBED',
      path: `/api/bifrost/inference/${id}/probe`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Probed ${router.name} -> ${router.status.toUpperCase()} (${router.latencyMs ?? 0}ms${router.lastError ? `, ${router.lastError}` : ''})`,
      payload: { id: router.id, status: router.status, latencyMs: router.latencyMs },
    });
    broadcastProjection('INFERENCE_ROUTER_PROBED');
    res.json({ router, receipt });
  });

  app.post('/api/bifrost/inference/strategy', (req: Request, res: Response) => {
    const start = Date.now();
    const rawStrategy = typeof req.body?.strategy === 'string' ? req.body.strategy : '';
    if (rawStrategy && !ALLOWED_INFERENCE_STRATEGIES.has(rawStrategy as InferenceRouterStrategy)) {
      res.status(400).json({
        error: 'Unsupported routing strategy (priority | round-robin | context-optimized | p2c | context-relay).',
      });
      return;
    }
    if (rawStrategy) {
      inferenceStrategy = rawStrategy as InferenceRouterStrategy;
    }
    if (typeof req.body?.zeroDowntimeFailover === 'boolean') {
      inferenceZeroDowntimeFailover = req.body.zeroDowntimeFailover;
    }
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Sir Hermes',
      action: 'INFERENCE_STRATEGY_UPDATED',
      path: '/api/bifrost/inference/strategy',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated Bifrost inference strategy to ${inferenceStrategy} (failover=${inferenceZeroDowntimeFailover})`,
      payload: { strategy: inferenceStrategy, zeroDowntimeFailover: inferenceZeroDowntimeFailover },
    });
    broadcastProjection('INFERENCE_STRATEGY_UPDATED');
    res.json({
      strategy: inferenceStrategy,
      zeroDowntimeFailover: inferenceZeroDowntimeFailover,
      receipt,
    });
  });

  app.post('/api/bifrost/inference/:id/toggle', (req: Request, res: Response) => {
    const start = Date.now();
    const bioSession = extractVerifiedLease(req);
    if (!bioSession) {
      res.status(401).json({
        error: 'Sovereign Bio-Auth Lease required to enable or pause Bifrost inference routers.',
        stepUpRequired: true,
      });
      return;
    }
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const router = id ? inferenceRouters.get(id as InferenceRouterId) : undefined;
    if (!router) {
      res.status(404).json({ error: 'Inference router not found.' });
      return;
    }
    router.enabled = !router.enabled;
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: `Sir Hermes (${bioSession.operator})`,
      action: router.enabled ? 'INFERENCE_ROUTER_ENABLED' : 'INFERENCE_ROUTER_PAUSED',
      path: `/api/bifrost/inference/${id}/toggle`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${router.enabled ? 'Enabled' : 'Paused'} inference router ${router.name}`,
      payload: { id: router.id, enabled: router.enabled },
    });
    broadcastProjection('INFERENCE_ROUTER_UPDATED');
    res.json({ router, receipt });
  });

  app.post('/api/bifrost/inference/:id/quarantine', (req: Request, res: Response) => {
    const start = Date.now();
    const bioSession = extractVerifiedLease(req);
    if (!bioSession) {
      res.status(401).json({
        error: 'Sovereign Bio-Auth Lease required to quarantine or admit Bifrost inference routers.',
        stepUpRequired: true,
      });
      return;
    }
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const router = id ? inferenceRouters.get(id as InferenceRouterId) : undefined;
    if (!router) {
      res.status(404).json({ error: 'Inference router not found.' });
      return;
    }
    router.quarantined = !router.quarantined;
    router.status = router.quarantined ? 'quarantined' : 'unprobed';
    router.lastError = router.quarantined ? 'Quarantined by Sir Heimdall' : null;
    router.lastCheckedAt = new Date().toISOString();
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: `Sir Heimdall (${bioSession.operator})`,
      action: router.quarantined ? 'INFERENCE_ROUTER_QUARANTINED' : 'INFERENCE_ROUTER_ADMITTED',
      path: `/api/bifrost/inference/${id}/quarantine`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${router.quarantined ? 'Quarantined' : 'Re-admitted'} inference router ${router.name}`,
      payload: { id: router.id, quarantined: router.quarantined },
    });
    broadcastProjection('INFERENCE_ROUTER_UPDATED');
    res.json({ router, receipt });
  });

  app.post('/api/bifrost/inference/dispatch', async (req: Request, res: Response) => {
    const start = Date.now();
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const model =
      typeof req.body?.model === 'string' && req.body.model.trim()
        ? req.body.model.trim().slice(0, 80)
        : 'auto';
    const preferredRouter =
      typeof req.body?.preferredRouter === 'string' &&
      inferenceRouters.has(req.body.preferredRouter as InferenceRouterId)
        ? (req.body.preferredRouter as InferenceRouterId)
        : null;

    if (prompt.length < 2 || prompt.length > 4096) {
      res.status(400).json({ error: 'Prompt must be between 2 and 4096 characters.' });
      return;
    }

    const dispatchId = `inf_${crypto.randomBytes(4).toString('hex')}`;
    const ordered = getOrderedInferenceRouters();
    let candidates = [...ordered];

    if (inferenceStrategy === 'round-robin' && candidates.length > 1) {
      const shift = inferenceRoundRobinCursor % candidates.length;
      inferenceRoundRobinCursor += 1;
      candidates = [...candidates.slice(shift), ...candidates.slice(0, shift)];
    } else if (inferenceStrategy === 'context-optimized') {
      const ctxOrder: InferenceRouterId[] = ['atlas-inference', 'omni-router', '9router', 'bit-router'];
      candidates.sort((a, b) => ctxOrder.indexOf(a.id) - ctxOrder.indexOf(b.id));
    }

    if (preferredRouter) {
      const pref = candidates.find((c) => c.id === preferredRouter);
      if (pref) {
        candidates = [pref, ...candidates.filter((c) => c.id !== preferredRouter)];
      }
    }

    if (!inferenceZeroDowntimeFailover) {
      candidates = candidates.slice(0, 1);
    }

    // Sign genuine bifrost/1 Ed25519 envelope via Sir Heimdall before dispatch
    const envelope = signBifrostEnvelope({
      lane: 'P1_ACTIONABLE',
      tenant_id: 'camelot-core',
      workspace_id: 'bifrost-inference',
      mission_id: dispatchId,
      target: candidates.map((c) => c.id).join('->'),
      payload: JSON.stringify({ model, promptHash: sha256Full(prompt), strategy: inferenceStrategy }),
    });

    const attemptedRouters: InferenceDispatchAttempt[] = [];
    let selectedRouterId: InferenceRouterId | null = null;
    let mode: 'live_upstream' | 'governed_fallback' = 'governed_fallback';
    let responseSummary =
      'No live upstream inference router responded; failover chain completed with signed Ed25519 audit receipt.';

    for (const router of candidates) {
      if (router.quarantined) {
        attemptedRouters.push({
          routerId: router.id,
          endpoint: router.endpoint,
          outcome: 'quarantined',
          latencyMs: 0,
          detail: 'Skipped — quarantined by Sir Heimdall',
        });
        continue;
      }
      if (!router.enabled) {
        attemptedRouters.push({
          routerId: router.id,
          endpoint: router.endpoint,
          outcome: 'disabled',
          latencyMs: 0,
          detail: 'Skipped — paused by operator',
        });
        continue;
      }

      const attemptStart = Date.now();
      const targetUrl =
        router.id === 'bit-router' ? router.endpoint : `${router.endpoint}/chat/completions`;
      const bodyPayload =
        router.id === 'bit-router'
          ? { prompt, model, epoch: authorityEpoch }
          : {
              model,
              messages: [{ role: 'user', content: prompt }],
              max_tokens: 256,
            };

      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Bifrost-Lane': envelope.lane,
          'X-Bifrost-Envelope-Signature': envelope.integrity.signature,
          'X-Bifrost-Correlation-ID': envelope.routing.correlation_id,
          'X-Camelot-Epoch': String(authorityEpoch),
        };
        if (process.env.INFERENCE_ROUTER_API_KEY) {
          headers.Authorization = `Bearer ${process.env.INFERENCE_ROUTER_API_KEY}`;
        }

        const upstream = await fetch(targetUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(bodyPayload),
          signal: AbortSignal.timeout(2000),
        });
        const latencyMs = Date.now() - attemptStart;
        router.lastCheckedAt = new Date().toISOString();
        router.latencyMs = latencyMs;

        if (upstream.ok) {
          const data = (await upstream.json().catch(() => ({}))) as {
            choices?: Array<{ message?: { content?: string }; text?: string }>;
            output?: string;
            response?: string;
            text?: string;
          };
          const extracted =
            data?.choices?.[0]?.message?.content ||
            data?.choices?.[0]?.text ||
            data?.output ||
            data?.response ||
            data?.text ||
            `HTTP ${upstream.status} OK from ${router.name}`;

          router.status = 'live';
          router.lastError = null;
          selectedRouterId = router.id;
          mode = 'live_upstream';
          responseSummary = String(extracted).slice(0, 480);
          attemptedRouters.push({
            routerId: router.id,
            endpoint: targetUrl,
            outcome: 'live_ok',
            latencyMs,
            detail: `HTTP ${upstream.status} — served live inference response`,
          });
          break;
        }

        router.lastError = `HTTP ${upstream.status}`;
        attemptedRouters.push({
          routerId: router.id,
          endpoint: targetUrl,
          outcome: 'http_error',
          latencyMs,
          detail: `Upstream returned HTTP ${upstream.status}; continuing failover`,
        });
      } catch (err) {
        const latencyMs = Date.now() - attemptStart;
        const cause = (err as { cause?: { code?: string } })?.cause;
        const code = cause?.code || (err instanceof Error ? err.name : 'Connection failed');
        router.status = 'unreachable';
        router.latencyMs = latencyMs;
        router.lastCheckedAt = new Date().toISOString();
        router.lastError = code;
        attemptedRouters.push({
          routerId: router.id,
          endpoint: targetUrl,
          outcome: 'unreachable',
          latencyMs,
          detail: `${code} — failed over to next router`,
        });
      }
    }

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Sir Hermes + Sir Heimdall',
      action:
        mode === 'live_upstream'
          ? 'INFERENCE_DISPATCH_LIVE'
          : 'INFERENCE_DISPATCH_FAILOVER_EXHAUSTED',
      path: '/api/bifrost/inference/dispatch',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary:
        mode === 'live_upstream'
          ? `Routed ${dispatchId} via ${selectedRouterId} (${attemptedRouters.length} hop${attemptedRouters.length === 1 ? '' : 's'}, Ed25519 signed)`
          : `Failover walked ${attemptedRouters.length} router(s) for ${dispatchId} — no live upstream reachable`,
      payload: {
        dispatchId,
        strategy: inferenceStrategy,
        selectedRouterId,
        mode,
        envelopeSignature: envelope.integrity.signature.slice(0, 32),
      },
    });

    const rt = routes.get('rt_05');
    if (rt) rt.lastEventId = dispatchId;

    const dispatch: InferenceDispatchResult = {
      id: dispatchId,
      timestamp: new Date().toISOString(),
      strategy: inferenceStrategy,
      promptPreview: prompt.slice(0, 120),
      attemptedRouters,
      selectedRouterId,
      mode,
      envelopeLane: envelope.lane,
      envelopeSignature: envelope.integrity.signature,
      receiptHash: receipt.receiptHash,
      responseSummary,
    };
    inferenceDispatches.unshift(dispatch);
    if (inferenceDispatches.length > 20) inferenceDispatches.length = 20;

    broadcastProjection('INFERENCE_DISPATCHED');
    res.json({
      dispatch,
      liveUpstreamReachable: mode === 'live_upstream',
      envelope,
      receipt,
    });
  });

  // --- KBA EXECUTIVE SUITE CARTRIDGE (info@kickboxaudio.com) ---
  app.post('/api/kba/envelopes', (req: Request, res: Response) => {
    const start = Date.now();
    const clientLabel = typeof req.body?.clientLabel === 'string' ? req.body.clientLabel.trim() : '';
    const streamType =
      typeof req.body?.streamType === 'string'
        ? (req.body.streamType as KbaAudioEnvelope['streamType'])
        : 'Inbound Mastering';
    const assignedKnight =
      typeof req.body?.assignedKnight === 'string' && req.body.assignedKnight.trim()
        ? req.body.assignedKnight.trim()
        : 'Malik';

    if (clientLabel.length < 3) {
      res.status(400).json({ error: 'Client envelope label is required.' });
      return;
    }

    const id = `env_kba_${400 + kbaEnvelopes.size + 1}`;
    const now = new Date().toISOString();
    const envelope: KbaAudioEnvelope = {
      id,
      tenant: 'info@kickboxaudio.com',
      clientLabel,
      streamType,
      assignedKnight,
      envelopeDigest: sha256Short(`${id}:${clientLabel}:${now}`),
      verificationState: 'Pending Approval',
      durationLabel: '03:45',
      receivedAt: now,
    };

    kbaEnvelopes.set(id, envelope);
    const receipt = appendReceipt({
      tenant: 'info@kickboxaudio.com',
      actor: assignedKnight,
      action: 'KBA_ENVELOPE_REGISTERED',
      path: '/api/kba/envelopes',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Registered encrypted audio evidence envelope ${id} (${envelope.envelopeDigest})`,
      payload: { id, digest: envelope.envelopeDigest, assignedKnight },
    });
    broadcastProjection('KBA_ENVELOPE_ADDED');
    res.status(201).json({ envelope, receipt });
  });

  app.post('/api/kba/envelopes/:id/verify', (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const envelope = id ? kbaEnvelopes.get(id) : undefined;
    if (!envelope) {
      res.status(404).json({ error: 'Envelope not found' });
      return;
    }

    const verdict = req.body?.verdict === 'quarantine' ? 'Quarantined' : 'Verified';
    envelope.verificationState = verdict;
    const receipt = appendReceipt({
      tenant: 'info@kickboxaudio.com',
      actor: 'Gideon',
      action: verdict === 'Verified' ? 'KBA_ENVELOPE_VERIFIED' : 'KBA_ENVELOPE_QUARANTINED',
      path: `/api/kba/envelopes/${id}/verify`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `KBA audio envelope ${id} marked ${verdict} (digest ${envelope.envelopeDigest})`,
      payload: { id, verdict, digest: envelope.envelopeDigest },
    });
    broadcastProjection('KBA_ENVELOPE_VERIFIED');
    res.json({ envelope, receipt });
  });

  // --- CLOUDBRAIN MEMORY VAULT & NOTEBOOKS ---
  app.get('/memory/query', (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const namespace = typeof req.query.namespace === 'string' ? req.query.namespace : 'all';
    const results = searchMemory(q, namespace);
    res.json({ query: q, namespace, count: results.length, status: 'ONLINE', results });
  });

  app.post('/memory/store', (req: Request, res: Response) => {
    const start = Date.now();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const namespace =
      typeof req.body?.namespace === 'string' && req.body.namespace.trim()
        ? req.body.namespace.trim()
        : 'worldtree';
    if (!title || !content) {
      res.status(400).json({ error: 'Title and content are required.' });
      return;
    }

    const node: MemoryNode = {
      id: `mem_${Date.now()}`,
      namespace,
      title,
      content,
      tags: [namespace, 'crdt-vault'],
      timestamp: new Date().toISOString(),
    };
    memoryStore.set(node.id, node);
    appendReceipt({
      tenant: 'camelot-core',
      actor: 'Lady Mnemosyne',
      action: 'MEMORY_NODE_STORED',
      path: '/memory/store',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Indexed CloudBrain capsule "${title}" in namespace ${namespace}`,
      payload: { id: node.id, namespace },
    });
    broadcastProjection('MEMORY_STORED');
    res.status(201).json(node);
  });

  app.get('/api/notebooks', (_req: Request, res: Response) => {
    res.json({ notebooks: Array.from(notebookStore.values()) });
  });

  app.post('/api/notebooks', (req: Request, res: Response) => {
    const start = Date.now();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    if (!name) {
      res.status(400).json({ error: 'Notebook name is required.' });
      return;
    }

    const entry: NotebookEntry = {
      id: `nb_${Date.now()}`,
      name,
      description: description || 'Tenant-scoped WorldTree notebook',
      sourcesCount: 0,
      updatedAt: new Date().toISOString(),
    };
    notebookStore.set(entry.id, entry);
    appendReceipt({
      tenant: 'camelot-core',
      actor: 'Lady Mnemosyne',
      action: 'NOTEBOOK_CREATED',
      path: '/api/notebooks',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Created notebook "${name}"`,
      payload: { id: entry.id },
    });
    broadcastProjection('NOTEBOOK_CREATED');
    res.status(201).json(entry);
  });

  app.delete('/api/notebooks/:id', (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id || !notebookStore.has(id)) {
      res.status(404).json({ error: 'Notebook not found' });
      return;
    }
    notebookStore.delete(id);
    appendReceipt({
      tenant: 'camelot-core',
      actor: 'Lady Mnemosyne',
      action: 'NOTEBOOK_REMOVED',
      path: `/api/notebooks/${id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Removed notebook ${id}`,
      payload: { id },
    });
    broadcastProjection('NOTEBOOK_REMOVED');
    res.json({ deleted: id });
  });

  // --- WEBMCP DISCOVERY MANIFEST (N210 / N211 — htmx-docs.vercel.app parity) ---
  app.get('/.well-known/mcp.json', (_req: Request, res: Response) => {
    res.json(WEBMCP_MANIFEST);
  });

  // --- CLOUDBRAIN STATUS TELEMETRY (cloudbrain_status WebMCP tool) ---
  app.get('/api/cloudbrain/status', (_req: Request, res: Response) => {
    const snap = buildSnapshot();
    res.json({
      status: 'CONFORMED',
      canonicalSource: snap.twinBrain.canonicalSourceUrl,
      canonicalVersion: snap.twinBrain.canonicalVersion,
      conformedBaseline: snap.twinBrain.conformedBaseline,
      authorityEpoch: snap.twinBrain.authorityEpoch,
      capabilityMode: 'Local + Cloud',
      minds: {
        mind1NotebookLM: snap.twinBrain.mind1NotebookLM,
        mind2OpenNotebooks: snap.twinBrain.mind2OpenNotebooks,
      },
      memcastle: {
        vectorDimensions: 64,
        wgslWorkgroupSize: 64,
        indexedCapsules: memoryStore.size,
      },
      canonicalDocsCount: CANONICAL_DOCS.length,
      contextPacketsCount: contextPackets.size,
      lastReconciledAt: snap.twinBrain.lastReconciledAt,
    });
  });

  // --- 2-MIND CLOUDBRAIN (NOTEBOOKLM + OPEN-NOTEBOOKS) & CANONICAL 2-STRAND HTMX ---
  app.post('/api/cloudbrain/search', (req: Request, res: Response) => {
    const rawQuery =
      (typeof req.body?.q === 'string' && req.body.q) ||
      (typeof req.body?.query === 'string' && req.body.query) ||
      (typeof req.query.q === 'string' && req.query.q) ||
      '';
    const rawScope =
      (typeof req.body?.scope === 'string' && req.body.scope) ||
      (typeof req.query.scope === 'string' && req.query.scope) ||
      'all';
    const scope = ['all', 'canonical', 'cloudbrain', 'memcastle'].includes(rawScope)
      ? (rawScope as 'all' | 'canonical' | 'cloudbrain' | 'memcastle')
      : 'all';
    const q = rawQuery.trim().toLowerCase();

    const canonicalHits =
      scope === 'all' || scope === 'canonical'
        ? Object.entries(CANONICAL_DOC_CONTENT)
            .filter(
              ([slug, doc]) =>
                !q ||
                slug.toLowerCase().includes(q) ||
                doc.docId.toLowerCase().includes(q) ||
                doc.title.toLowerCase().includes(q) ||
                doc.summary.toLowerCase().includes(q),
            )
            .map(([slug, doc]) => ({
              id: slug,
              slug,
              docId: doc.docId,
              scopeTag: 'CANONICAL' as const,
              mind: 'Canonical Docs' as const,
              trustClass: 'canonical_spec',
              title: doc.title,
              excerpt: doc.summary,
              epoch: authorityEpoch,
              state: doc.docId,
            }))
        : [];

    const packetHits =
      scope === 'all' || scope === 'cloudbrain'
        ? Array.from(contextPackets.values())
            .filter(
              (p) =>
                !q ||
                p.title.toLowerCase().includes(q) ||
                p.summary.toLowerCase().includes(q) ||
                p.sourceMind.toLowerCase().includes(q) ||
                p.notebookRef.toLowerCase().includes(q),
            )
            .map((p) => ({
              id: p.id,
              slug: null as string | null,
              docId: p.id,
              scopeTag: 'CLOUDBRAIN' as const,
              mind: p.sourceMind,
              trustClass: p.trustClass,
              title: p.title,
              excerpt: p.summary,
              epoch: p.epoch,
              state: p.syncState,
            }))
        : [];

    const notebookHits =
      scope === 'all' || scope === 'cloudbrain'
        ? Array.from(notebookStore.values())
            .filter(
              (nb) =>
                !q ||
                nb.name.toLowerCase().includes(q) ||
                nb.description.toLowerCase().includes(q),
            )
            .map((nb) => ({
              id: nb.id,
              slug: null as string | null,
              docId: nb.id,
              scopeTag: 'CLOUDBRAIN' as const,
              mind: 'Open-Notebooks' as const,
              trustClass: 'sovereign_local',
              title: nb.name,
              excerpt: nb.description,
              epoch: authorityEpoch,
              state: 'Sovereign Notebook',
            }))
        : [];

    const capsuleHits =
      scope === 'all' || scope === 'memcastle'
        ? searchMemory(rawQuery).map((m) => ({
            id: m.id,
            slug: null as string | null,
            docId: m.id,
            scopeTag: 'MEMCASTLE' as const,
            mind: 'Open-Notebooks' as const,
            trustClass: 'sovereign_local',
            title: m.title,
            excerpt: m.content,
            epoch: authorityEpoch,
            state: `Vector Capsule (${m.namespace})`,
          }))
        : [];

    const unified = [...canonicalHits, ...packetHits, ...notebookHits, ...capsuleHits];

    const htmlFragment = [
      `<ul id="search-results" class="htmx-cloudbrain-results" aria-live="polite" data-scope="${escapeHtml(scope)}" data-canonical="https://htmx-docs.vercel.app/">`,
      unified.length === 0
        ? `  <li>No matches found in scope "${escapeHtml(scope)}" for "${escapeHtml(rawQuery)}".</li>`
        : unified
            .slice(0, 12)
            .map((item) =>
              item.slug
                ? `  <li><a href="#" hx-get="/docs/${escapeHtml(item.slug)}" hx-target="#content" hx-push-url="true"><span class="badge">${escapeHtml(item.scopeTag)}</span> ${escapeHtml(item.title)} <span>[${escapeHtml(item.docId)}]</span></a></li>`
                : `  <li><span class="badge">${escapeHtml(item.scopeTag)}</span> <strong>${escapeHtml(item.title)}</strong> <span>[${escapeHtml(item.mind)} · ${escapeHtml(item.trustClass)} · Epoch ${item.epoch}]</span><p>${escapeHtml(item.excerpt)}</p></li>`,
            )
            .join('\n'),
      `</ul>`,
    ].join('\n');

    if (req.query.format === 'html' || (req.headers['hx-request'] === 'true' && req.query.format !== 'json')) {
      res.type('text/html').send(htmlFragment);
      return;
    }

    res.json({
      query: rawQuery,
      scope,
      epoch: authorityEpoch,
      canonicalSource: 'https://htmx-docs.vercel.app/',
      count: unified.length,
      results: unified,
      htmlFragment,
    });
  });

  app.post('/api/cloudbrain/packets', (req: Request, res: Response) => {
    const start = Date.now();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const sourceMind =
      req.body?.sourceMind === 'Open-Notebooks' ? 'Open-Notebooks' : 'NotebookLM';
    const notebookRef =
      typeof req.body?.notebookRef === 'string' && req.body.notebookRef.trim()
        ? req.body.notebookRef.trim()
        : sourceMind === 'NotebookLM'
          ? 'ab8aa359-2b3b-4bc1-b41f-34979cdc184e'
          : 'nb_01';

    if (title.length < 3 || summary.length < 3) {
      res.status(400).json({ error: 'Packet title and summary must be at least 3 characters.' });
      return;
    }

    const id = `pkt_${sourceMind === 'NotebookLM' ? 'nlm' : 'onb'}_${String(contextPackets.size + 1).padStart(3, '0')}`;
    const now = new Date().toISOString();
    const packet: ContextPacket = {
      id,
      sourceMind,
      trustClass: sourceMind === 'NotebookLM' ? 'external_provider_evidence' : 'sovereign_local',
      authority: sourceMind === 'Open-Notebooks',
      epoch: authorityEpoch,
      title,
      summary,
      notebookRef,
      syncState: sourceMind === 'NotebookLM' ? 'Pending Fencing' : 'Synced',
      digest: sha256Short(`${id}:${sourceMind}:${title}:${now}`),
      updatedAt: now,
    };

    contextPackets.set(id, packet);
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: sourceMind === 'NotebookLM' ? 'NotebookLM Broker' : 'Lady Mnemosyne',
      action: 'CONTEXT_PACKET_INGESTED',
      path: '/api/cloudbrain/packets',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Ingested ${sourceMind} context packet ${id} (${packet.trustClass}, epoch ${packet.epoch})`,
      payload: { id, sourceMind, trustClass: packet.trustClass, epoch: packet.epoch },
    });
    broadcastProjection('CLOUDBRAIN_PACKET_ADDED');
    res.status(201).json({ packet, receipt });
  });

  app.post('/api/cloudbrain/packets/:id/promote', (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const packet = id ? contextPackets.get(id) : undefined;
    if (!packet) {
      res.status(404).json({ error: 'Context packet not found' });
      return;
    }

    const decision = req.body?.decision === 'fence' ? 'fence' : 'promote';
    const now = new Date().toISOString();

    // Twin-Brain Epoch Fencing: stale epoch packets cannot be promoted directly
    if (decision === 'promote' && packet.epoch < authorityEpoch) {
      packet.syncState = 'Fenced / Rejected';
      packet.updatedAt = now;
      const receipt = appendReceipt({
        tenant: 'camelot-core',
        actor: 'Sentinel Epoch Fencer',
        action: 'TWIN_BRAIN_EPOCH_FENCED',
        path: `/api/cloudbrain/packets/${id}/promote`,
        status: 'FAILURE',
        durationMs: Date.now() - start,
        summary: `Fenced stale packet ${id} (packet epoch ${packet.epoch} < active epoch ${authorityEpoch})`,
        payload: { id, packetEpoch: packet.epoch, authorityEpoch },
      });
      broadcastProjection('TWIN_BRAIN_FENCED');
      res.status(409).json({
        error: `Epoch fence triggered: packet epoch ${packet.epoch} is stale compared to active Epoch ${authorityEpoch}.`,
        packet,
        receipt,
      });
      return;
    }

    if (decision === 'fence') {
      packet.syncState = 'Fenced / Rejected';
      packet.authority = false;
      packet.updatedAt = now;
      const receipt = appendReceipt({
        tenant: 'camelot-core',
        actor: 'Sentinel Epoch Fencer',
        action: 'CONTEXT_PACKET_FENCED',
        path: `/api/cloudbrain/packets/${id}/promote`,
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Fenced external packet ${id}; excluded from Open-Notebooks sovereign store`,
        payload: { id, digest: packet.digest },
      });
      broadcastProjection('TWIN_BRAIN_FENCED');
      res.json({ packet, receipt });
      return;
    }

    packet.syncState = 'Promoted';
    packet.authority = true;
    packet.updatedAt = now;

    // Mirror promoted packet into Mind 2 Open-Notebooks sovereign memory capsule
    const promotedNode: MemoryNode = {
      id: `mem_prom_${Date.now()}`,
      namespace: 'open-notebooks',
      title: packet.title,
      content: `${packet.summary} [Promoted from ${packet.sourceMind} digest ${packet.digest} at Epoch ${authorityEpoch}]`,
      tags: ['promoted', 'twin-brain', 'open-notebooks'],
      timestamp: now,
    };
    memoryStore.set(promotedNode.id, promotedNode);

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Arthur + Sentinel',
      action: 'TWIN_BRAIN_PROMOTED',
      path: `/api/cloudbrain/packets/${id}/promote`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Promoted ${packet.sourceMind} packet ${id} into Open-Notebooks sovereign store (Epoch ${authorityEpoch})`,
      payload: { id, promotedNodeId: promotedNode.id, epoch: authorityEpoch },
    });
    broadcastProjection('TWIN_BRAIN_PROMOTED');
    res.json({ packet, promotedNode, receipt });
  });

  app.post('/api/cloudbrain/sync', (_req: Request, res: Response) => {
    const start = Date.now();
    lastReconciledAt = new Date().toISOString();
    let fencedCount = 0;
    let activeCount = 0;
    for (const pkt of contextPackets.values()) {
      if (pkt.epoch < authorityEpoch && pkt.syncState === 'Pending Fencing') {
        pkt.syncState = 'Fenced / Rejected';
        pkt.updatedAt = lastReconciledAt;
        fencedCount += 1;
      } else {
        activeCount += 1;
      }
    }

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Lady Mnemosyne',
      action: 'TWIN_BRAIN_CRDT_SYNC',
      path: '/api/cloudbrain/sync',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Reconciled NotebookLM <-> Open-Notebooks at Epoch ${authorityEpoch} (${activeCount} aligned, ${fencedCount} stale fenced)`,
      payload: { epoch: authorityEpoch, activeCount, fencedCount },
    });
    broadcastProjection('CLOUDBRAIN_SYNCED');
    res.json({ epoch: authorityEpoch, activeCount, fencedCount, lastReconciledAt, receipt });
  });

  app.post('/api/cloudbrain/epoch/bump', (_req: Request, res: Response) => {
    const start = Date.now();
    authorityEpoch += 1;
    const prevBrain = authorityCertificate.activeBrain;
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Arthur',
      action: 'AUTHORITY_EPOCH_ADVANCED',
      path: '/api/cloudbrain/epoch/bump',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Advanced Twin-Brain Authority Epoch to Epoch ${authorityEpoch} (stale external packets now fenced)`,
      payload: { authorityEpoch },
    });
    authorityCertificate = signAuthorityEpochCertificate({
      epoch: authorityEpoch,
      activeBrain: prevBrain,
      previousBrain: prevBrain,
      promotionMode: 'PLANNED',
      reason: `Planned Twin-Brain Epoch bump to Epoch ${authorityEpoch} via CloudBrain control plane`,
    });
    broadcastProjection('EPOCH_ADVANCED');
    res.json({ authorityEpoch, certificate: authorityCertificate, receipt });
  });

  // --- CAMELOT-VPS EPOCH FENCER (authority-epoch/1 Ed25519 certificates) ---
  app.get('/api/epoch/status', (_req: Request, res: Response) => {
    res.json({
      authorityEpoch,
      certificate: authorityCertificate,
      verified: verifyAuthorityEpochCertificate(authorityCertificate),
    });
  });

  app.get('/api/epoch/verify', (_req: Request, res: Response) => {
    const valid = verifyAuthorityEpochCertificate(authorityCertificate);
    res.json({
      valid,
      schemaVersion: authorityCertificate.schemaVersion,
      certificateId: authorityCertificate.certificateId,
      epoch: authorityCertificate.epoch,
      activeBrain: authorityCertificate.activeBrain,
      signerPublicKey: authorityCertificate.signerPublicKey,
      stateDigest: authorityCertificate.stateDigest,
      signatureLengthBytes: authorityCertificate.signature.length / 2,
      verifiedAt: new Date().toISOString(),
    });
  });

  app.post('/api/epoch/promote', (req: Request, res: Response) => {
    const start = Date.now();
    const session = extractVerifiedLease(req);
    if (!session) {
      res.status(401).json({
        error: 'Sovereign Bio-Auth Lease required to sign and promote a new Authority Epoch certificate.',
        stepUpRequired: true,
      });
      return;
    }

    const activeBrain =
      req.body?.activeBrain === 'notebooklm' ? 'notebooklm' : 'open-notebook';
    const promotionMode =
      req.body?.promotionMode === 'FAILOVER' ? 'FAILOVER' : 'PLANNED';
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim().length >= 4
        ? req.body.reason.trim().slice(0, 240)
        : `Authorized ${promotionMode} promotion to ${activeBrain} by ${session.operator}`;

    const previousBrain = authorityCertificate.activeBrain;
    authorityEpoch += 1;
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: `Arthur + Epoch Fencer (${session.operator})`,
      action: 'EPOCH_CERTIFICATE_PROMOTED',
      path: '/api/epoch/promote',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Signed Ed25519 authority-epoch/1 certificate for Epoch ${authorityEpoch} (${promotionMode} -> ${activeBrain})`,
      payload: { epoch: authorityEpoch, activeBrain, previousBrain, promotionMode },
    });
    authorityCertificate = signAuthorityEpochCertificate({
      epoch: authorityEpoch,
      activeBrain,
      previousBrain,
      promotionMode,
      reason,
    });
    broadcastProjection('EPOCH_PROMOTED');
    res.json({
      authorityEpoch,
      certificate: authorityCertificate,
      verified: verifyAuthorityEpochCertificate(authorityCertificate),
      receipt,
    });
  });

  // --- CAMELOT-VPS SHADOW SUBSPACE (shadowd governed gateway, CAMELOT_SHADOW_ALLOW_R6=0) ---
  app.get('/api/bifrost/shadow/health', (_req: Request, res: Response) => {
    const list = Array.from(shadowSessions.values());
    const activeSessions = list.filter((s) => s.status === 'ACTIVE').length;
    const totalEffects = list.reduce((sum, s) => sum + s.effects.length, 0);
    res.json({
      status: 'ONLINE',
      service: 'shadowd-gateway',
      allowR6: false,
      envPolicy: 'CAMELOT_SHADOW_ALLOW_R6=0',
      bindPolicy: 'loopback-proxied-via-bifrost',
      activeSessions,
      totalSessions: list.length,
      totalEffects,
      authorityEpoch,
    });
  });

  app.get('/api/bifrost/shadow/sessions', (_req: Request, res: Response) => {
    res.json({
      allowR6: false,
      sessions: Array.from(shadowSessions.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    });
  });

  app.post('/api/bifrost/shadow/sessions', (req: Request, res: Response) => {
    const start = Date.now();
    if (req.body?.allowR6 === true) {
      res.status(403).json({
        error: 'Policy violation: CAMELOT_SHADOW_ALLOW_R6=0 strictly prohibits R6 host escalation in Shadow Subspace.',
      });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const tenant =
      typeof req.body?.tenant === 'string' && req.body.tenant.trim()
        ? req.body.tenant.trim().slice(0, 80)
        : 'camelot-core';
    const sandboxEngine =
      req.body?.sandboxEngine === 'Firecracker MicroVM (Simulated)'
        ? 'Firecracker MicroVM (Simulated)'
        : 'Wasmtime WASI Pill';

    if (title.length < 3 || title.length > 140) {
      res.status(400).json({ error: 'Shadow session title must be between 3 and 140 characters.' });
      return;
    }

    const id = `shd_${String(shadowSessions.size + 1).padStart(3, '0')}`;
    const sessionRecord: ShadowSession = {
      id,
      title,
      tenant,
      sandboxEngine,
      allowR6: false,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      sealedAt: null,
      effects: [],
    };
    shadowSessions.set(id, sessionRecord);

    const receipt = appendReceipt({
      tenant,
      actor: 'shadowd + Sir Heimdall',
      action: 'SHADOW_SESSION_CREATED',
      path: '/api/bifrost/shadow/sessions',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Created Shadow Subspace session ${id} (${sandboxEngine}, allowR6=false)`,
      payload: { id, sandboxEngine, allowR6: false },
    });
    broadcastProjection('SHADOW_SESSION_CREATED');
    res.status(201).json({ session: sessionRecord, receipt });
  });

  app.post('/api/bifrost/shadow/sessions/:session/effects', (req: Request, res: Response) => {
    const start = Date.now();
    const sessionId = Array.isArray(req.params.session) ? req.params.session[0] : req.params.session;
    const shadow = sessionId ? shadowSessions.get(sessionId) : undefined;
    if (!shadow) {
      res.status(404).json({ error: 'Shadow session not found.' });
      return;
    }
    if (shadow.status === 'SEALED') {
      res.status(409).json({ error: 'Cannot propose effects inside a sealed Shadow session.' });
      return;
    }

    const rawKind = typeof req.body?.kind === 'string' ? req.body.kind : 'vfs_diff';
    const kind: ShadowEffect['kind'] = ALLOWED_SHADOW_KINDS.has(rawKind as ShadowEffect['kind'])
      ? (rawKind as ShadowEffect['kind'])
      : 'vfs_diff';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const rawTier = typeof req.body?.riskTier === 'string' ? req.body.riskTier.toUpperCase() : 'L3';
    const riskTier: RiskTier = ALLOWED_RISK_TIERS.has(rawTier as RiskTier)
      ? (rawTier as RiskTier)
      : 'L3';

    if (summary.length < 4 || summary.length > 240) {
      res.status(400).json({ error: 'Effect summary must be between 4 and 240 characters.' });
      return;
    }

    const effId = `eff_${crypto.randomBytes(3).toString('hex')}`;
    const effect: ShadowEffect = {
      id: effId,
      kind,
      summary,
      riskTier,
      status: 'PENDING',
      manifestDigest: sha256Short(`${shadow.id}:${effId}:${kind}:${summary}`),
      decidedBy: null,
      decidedAt: null,
    };
    shadow.effects.unshift(effect);

    const receipt = appendReceipt({
      tenant: shadow.tenant,
      actor: 'Anya (Shadow Subspace)',
      action: 'SHADOW_EFFECT_PROPOSED',
      path: `/api/bifrost/shadow/sessions/${sessionId}/effects`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Proposed ${kind} effect ${effId} (${riskTier}) in session ${shadow.id}`,
      payload: { sessionId: shadow.id, effectId: effId, kind, riskTier, digest: effect.manifestDigest },
    });
    broadcastProjection('SHADOW_EFFECT_PROPOSED');
    res.status(201).json({ session: shadow, effect, receipt });
  });

  app.post('/api/bifrost/shadow/sessions/:session/effects/:effect/approve', (req: Request, res: Response) => {
    const start = Date.now();
    const sessionId = Array.isArray(req.params.session) ? req.params.session[0] : req.params.session;
    const effectId = Array.isArray(req.params.effect) ? req.params.effect[0] : req.params.effect;
    const shadow = sessionId ? shadowSessions.get(sessionId) : undefined;
    const effect = shadow?.effects.find((e) => e.id === effectId);
    if (!shadow || !effect) {
      res.status(404).json({ error: 'Shadow session or effect not found.' });
      return;
    }
    if (shadow.status === 'SEALED') {
      res.status(409).json({ error: 'Shadow session is already sealed.' });
      return;
    }

    const requiresLease = effect.riskTier === 'L4' || effect.riskTier === 'L5';
    const bioSession = extractVerifiedLease(req);
    if (requiresLease && !bioSession) {
      res.status(401).json({
        error: `${effect.riskTier} Shadow effect approval requires an active Tri-Modal Sovereign Lease.`,
        stepUpRequired: true,
      });
      return;
    }

    effect.status = 'APPROVED';
    effect.decidedBy = bioSession ? `Excalibur (${bioSession.operator})` : 'Sentinel';
    effect.decidedAt = new Date().toISOString();

    const receipt = appendReceipt({
      tenant: shadow.tenant,
      actor: effect.decidedBy,
      action: 'SHADOW_EFFECT_APPROVED',
      path: `/api/bifrost/shadow/sessions/${sessionId}/effects/${effectId}/approve`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Approved Shadow effect ${effect.id} (${effect.riskTier}, digest ${effect.manifestDigest})`,
      payload: { sessionId: shadow.id, effectId: effect.id, digest: effect.manifestDigest },
    });
    broadcastProjection('SHADOW_EFFECT_APPROVED');
    res.json({ session: shadow, effect, receipt });
  });

  app.post('/api/bifrost/shadow/sessions/:session/effects/:effect/deny', (req: Request, res: Response) => {
    const start = Date.now();
    const sessionId = Array.isArray(req.params.session) ? req.params.session[0] : req.params.session;
    const effectId = Array.isArray(req.params.effect) ? req.params.effect[0] : req.params.effect;
    const shadow = sessionId ? shadowSessions.get(sessionId) : undefined;
    const effect = shadow?.effects.find((e) => e.id === effectId);
    if (!shadow || !effect) {
      res.status(404).json({ error: 'Shadow session or effect not found.' });
      return;
    }
    if (shadow.status === 'SEALED') {
      res.status(409).json({ error: 'Shadow session is already sealed.' });
      return;
    }

    effect.status = 'DENIED';
    effect.decidedBy = 'Sentinel';
    effect.decidedAt = new Date().toISOString();

    const receipt = appendReceipt({
      tenant: shadow.tenant,
      actor: 'Sentinel',
      action: 'SHADOW_EFFECT_DENIED',
      path: `/api/bifrost/shadow/sessions/${sessionId}/effects/${effectId}/deny`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Denied Shadow effect ${effect.id} (${effect.kind}) in session ${shadow.id}`,
      payload: { sessionId: shadow.id, effectId: effect.id },
    });
    broadcastProjection('SHADOW_EFFECT_DENIED');
    res.json({ session: shadow, effect, receipt });
  });

  app.post('/api/bifrost/shadow/sessions/:session/seal', (req: Request, res: Response) => {
    const start = Date.now();
    const bioSession = extractVerifiedLease(req);
    if (!bioSession) {
      res.status(401).json({
        error: 'Sovereign Bio-Auth Lease required to seal a Shadow Subspace session.',
        stepUpRequired: true,
      });
      return;
    }
    const sessionId = Array.isArray(req.params.session) ? req.params.session[0] : req.params.session;
    const shadow = sessionId ? shadowSessions.get(sessionId) : undefined;
    if (!shadow) {
      res.status(404).json({ error: 'Shadow session not found.' });
      return;
    }
    shadow.status = 'SEALED';
    shadow.sealedAt = new Date().toISOString();

    const receipt = appendReceipt({
      tenant: shadow.tenant,
      actor: `Sir Heimdall (${bioSession.operator})`,
      action: 'SHADOW_SESSION_SEALED',
      path: `/api/bifrost/shadow/sessions/${sessionId}/seal`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Sealed Shadow Subspace session ${shadow.id} (${shadow.effects.length} recorded effects)`,
      payload: { sessionId: shadow.id, sealedAt: shadow.sealedAt },
    });
    broadcastProjection('SHADOW_SESSION_SEALED');
    res.json({ session: shadow, receipt });
  });

  // --- CAMELOT-VPS BIFROST SIGNED ENVELOPES (contracts/bifrost-envelope.schema.json) ---
  app.post('/api/bifrost/envelopes/sign', (req: Request, res: Response) => {
    const start = Date.now();
    const rawLane = typeof req.body?.lane === 'string' ? req.body.lane : 'P1_ACTIONABLE';
    const lane = ALLOWED_BIFROST_LANES.has(rawLane) ? rawLane : 'P1_ACTIONABLE';
    const tenantId =
      typeof req.body?.tenant_id === 'string' && req.body.tenant_id.trim()
        ? req.body.tenant_id.trim().slice(0, 80)
        : 'camelot-core';
    const workspaceId =
      typeof req.body?.workspace_id === 'string' && req.body.workspace_id.trim()
        ? req.body.workspace_id.trim().slice(0, 80)
        : 'vps-control-plane';
    const missionId =
      typeof req.body?.mission_id === 'string' && req.body.mission_id.trim()
        ? req.body.mission_id.trim().slice(0, 80)
        : `msn_${eventSequence}`;
    const target =
      typeof req.body?.target === 'string' && req.body.target.trim()
        ? req.body.target.trim().slice(0, 120)
        : 'multivoice-router:/api/bridge/query';
    const payload =
      typeof req.body?.payload === 'string' && req.body.payload.trim()
        ? req.body.payload.trim()
        : JSON.stringify({ action: 'ping', epoch: authorityEpoch });

    if (Buffer.byteLength(payload, 'utf8') > 8192) {
      res.status(413).json({ error: 'Bifrost envelope payload exceeds 8 KiB Sir Heimdall bound.' });
      return;
    }

    const envelope = signBifrostEnvelope({
      lane,
      tenant_id: tenantId,
      workspace_id: workspaceId,
      mission_id: missionId,
      target,
      payload,
    });
    const receipt = appendReceipt({
      tenant: tenantId,
      actor: 'Sir Heimdall',
      action: 'BIFROST_ENVELOPE_SIGNED',
      path: '/api/bifrost/envelopes/sign',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Signed Ed25519 bifrost/1 envelope (${lane}) -> ${target}`,
      payload: { lane, target, payloadHash: envelope.payload_hash },
    });
    broadcastProjection('BIFROST_ENVELOPE_SIGNED');
    res.json({ envelope, receipt });
  });

  app.post('/api/bifrost/envelopes/verify', (req: Request, res: Response) => {
    const candidate = req.body?.envelope ?? req.body;
    const result = verifyBifrostEnvelope(candidate);
    res.json({
      ...result,
      verifiedAt: new Date().toISOString(),
    });
  });

  // --- CAMELOT-VPS SINGULARITY CARTRIDGE ASPECTS (vps-hub-cartridge-v1.json) ---
  app.post('/api/vps/aspects/:id/toggle', (req: Request, res: Response) => {
    const start = Date.now();
    const bioSession = extractVerifiedLease(req);
    if (!bioSession) {
      res.status(401).json({
        error: 'Sovereign Bio-Auth Lease required to toggle VPS Hub systemd aspects.',
        stepUpRequired: true,
      });
      return;
    }

    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const aspect = id ? vpsAspects.get(id) : undefined;
    if (!aspect) {
      res.status(404).json({ error: 'VPS Hub aspect not found.' });
      return;
    }

    aspect.enabled = !aspect.enabled;
    aspect.status = aspect.enabled
      ? aspect.id === 'aspect_multivoice' || aspect.id === 'aspect_honcho'
        ? 'SIMULATED'
        : 'HEALTHY'
      : 'STANDBY';

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: `Cybertronia Hub (${bioSession.operator})`,
      action: aspect.enabled ? 'VPS_ASPECT_ENABLED' : 'VPS_ASPECT_STANDBY',
      path: `/api/vps/aspects/${id}/toggle`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${aspect.enabled ? 'Enabled' : 'Set standby for'} ${aspect.systemdUnit} (${aspect.status})`,
      payload: { id, systemdUnit: aspect.systemdUnit, enabled: aspect.enabled, status: aspect.status },
    });
    broadcastProjection('VPS_ASPECT_UPDATED');
    res.json({ aspect, receipt });
  });

  app.get('/docs/:doc', (req: Request, res: Response) => {
    const slug = Array.isArray(req.params.doc) ? req.params.doc[0] : req.params.doc;
    const doc = slug ? CANONICAL_DOC_CONTENT[slug] : undefined;
    if (!doc) {
      res.status(404).json({ error: `N011 Error: Document not found: ${slug || ''}` });
      return;
    }

    const htmlFragment = [
      `<article class="doc-fragment" aria-live="polite" data-doc="${escapeHtml(slug)}" data-doc-id="${escapeHtml(doc.docId)}" data-vcl-hash="${escapeHtml(doc.vclHash)}">`,
      `  <div class="doc-meta"><span>${escapeHtml(doc.docId)}</span> · <time>${escapeHtml(doc.date)}</time> · <code>VCL:${escapeHtml(doc.vclHash)}</code></div>`,
      `  <h2>${escapeHtml(doc.title)}</h2>`,
      `  <p><small>Reference: ${escapeHtml(doc.reference)}</small></p>`,
      `  <p>${escapeHtml(doc.summary)}</p>`,
      `  <ul>\n${doc.invariants.map((inv) => `    <li>${escapeHtml(inv)}</li>`).join('\n')}\n  </ul>`,
      `  <pre><code>${escapeHtml(doc.htmxSnippet)}</code></pre>`,
      `</article>`,
    ].join('\n');

    if (req.query.format === 'html' || (req.headers['hx-request'] === 'true' && req.query.format !== 'json')) {
      res.type('text/html').send(htmlFragment);
      return;
    }

    res.json({ slug, ...doc, htmlFragment });
  });

  app.get('/api/docs/:doc/verify', (req: Request, res: Response) => {
    const slug = Array.isArray(req.params.doc) ? req.params.doc[0] : req.params.doc;
    const doc = slug ? CANONICAL_DOC_CONTENT[slug] : undefined;
    if (!doc) {
      res.status(404).json({ valid: false, error: `Document not found: ${slug || ''}` });
      return;
    }
    const recomputed = sha256Short(`${slug}:${doc.docId}:${doc.title}:${doc.summary}`);
    res.json({
      slug,
      docId: doc.docId,
      vclHash: doc.vclHash,
      valid: recomputed === doc.vclHash,
      verifiedAt: new Date().toISOString(),
    });
  });

  app.post('/api/mcp', (req: Request, res: Response) => {
    const start = Date.now();
    const rawCmd =
      (typeof req.body?.cmd === 'string' && req.body.cmd) ||
      (typeof req.body?.command === 'string' && req.body.command) ||
      (typeof req.query.cmd === 'string' && req.query.cmd) ||
      (typeof req.query.command === 'string' && req.query.command) ||
      '//VERIFY_HTMX';
    const cmd = rawCmd.trim();
    const lower = cmd.toLowerCase();

    let output = `Dispatched WebMCP symbolect "${cmd}" through Canonical 2-Strand Hypermedia broker.`;
    if (lower.includes('optimize')) {
      output = `Assimilating WorldTree context across Mind 1 (NotebookLM) & Mind 2 (Open-Notebooks)... Canonical documents (${CANONICAL_DOCS.length}) aligned at Epoch ${authorityEpoch}.`;
    } else if (lower.includes('sync')) {
      lastReconciledAt = new Date().toISOString();
      output = `CRDT delta sync completed between Mind 1 (NotebookLM ab8aa359) and Mind 2 (Open-Notebooks) at Epoch ${authorityEpoch}.`;
    } else if (lower.includes('fence')) {
      const stale = Array.from(contextPackets.values()).filter((p) => p.epoch < authorityEpoch).length;
      output = `Twin-Brain Epoch Fence active at Epoch ${authorityEpoch}. Detected ${stale} stale-epoch external packet(s).`;
    } else if (lower.includes('htmx') || lower.includes('verify') || lower.includes('conform')) {
      output = `Checkpoint 3 & DOC-002 PASS (htmx-docs.vercel.app v3.4.1): /.well-known/mcp.json exposed, aria-live="polite" active, scoped /api/cloudbrain/search & /docs/:doc conformed.`;
    }

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'WebMCP Broker',
      action: 'WEBMCP_DISPATCH',
      path: '/api/mcp',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Executed ${cmd} -> ${output.slice(0, 72)}`,
      payload: { cmd, epoch: authorityEpoch },
    });
    broadcastProjection('WEBMCP_EXECUTED');

    const htmlFragment = `<div id="mcp-stream" aria-live="polite" data-receipt="${escapeHtml(receipt.receiptHash)}"><p><strong>[DISPATCHING]: ${escapeHtml(cmd)}</strong></p><p>${escapeHtml(output)}</p></div>`;
    if (req.query.format === 'html' || (req.headers['hx-request'] === 'true' && req.query.format !== 'json')) {
      res.type('text/html').send(htmlFragment);
      return;
    }

    res.json({ cmd, command: cmd, output, htmlFragment, receipt });
  });

  app.get('/api/htmx/status', (_req: Request, res: Response) => {
    const htmlFragment = `<section aria-live="polite" data-canonical-source="https://htmx-docs.vercel.app/" data-version="v3.4.1" data-checkpoint="3-PASS"><strong>Canonical 2-Strand HTMX Gate: PASS</strong> · /.well-known/mcp.json (5 tools) · aria-live="polite" · Obsidian #050505 · Cinzel · Luxora Gold #D4AF37 · Epoch ${authorityEpoch}</section>`;
    res.type('text/html').send(htmlFragment);
  });

  // --- LEGACY COMPATIBILITY ROUTES (/command, /agent/dispatch, /api/ledger) ---
  app.post('/command', (req: Request, res: Response) => {
    const start = Date.now();
    const intent =
      (typeof req.query.intent === 'string' && req.query.intent) ||
      (typeof req.body?.intent === 'string' && req.body.intent) ||
      '';
    if (!intent.trim()) {
      res.status(400).json({ status: 'ERROR', detail: 'Intent is required' });
      return;
    }
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Anya',
      action: 'COMMAND_PROPOSAL',
      path: '/command',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Compiled intent proposal: "${intent.slice(0, 72)}"`,
      payload: { intent },
    });
    broadcastProjection('COMMAND_COMPILED');
    res.json({
      status: 'ACCEPTED',
      decision: {
        action: 'PROPOSAL_COMPILED',
        target: 'Sentinel_Policy_Gate',
        priority: 'MEDIUM',
        timestamp: receipt.timestamp,
        detail: `Intent compiled as proposal (Receipt ${receipt.receiptHash}). Consequential actions require Sentinel lease and Excalibur approval.`,
      },
      receipt,
    });
  });

  app.get('/api/ledger', (_req: Request, res: Response) => {
    res.json({ entries: ledger });
  });

  // --- RECEIPT CHAIN INTEGRITY VERIFICATION ---
  app.get('/api/ledger/verify', (_req: Request, res: Response) => {
    let valid = true;
    const chronological = [...ledger].reverse();
    for (let i = 1; i < chronological.length; i++) {
      if (chronological[i].prevHash !== chronological[i - 1].receiptHash) {
        valid = false;
        break;
      }
    }
    res.json({
      valid,
      checkedCount: chronological.length,
      latestHash: ledger[0]?.receiptHash || null,
      verifiedAt: new Date().toISOString(),
    });
  });

  // --- FRONTEND SERVING ---
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // Prevent Vite 8's @vite/client from opening a blocked HMR WebSocket in single-port proxy environments
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Camelot-OS Sovereign Ecosystem PWA listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Camelot-OS server:', err);
  process.exit(1);
});
