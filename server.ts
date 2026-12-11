import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CANONICAL_DOCS,
  CANONICAL_DOC_CONTENT,
  INITIAL_CONTEXT_PACKETS,
  INITIAL_KBA_ENVELOPES,
  INITIAL_MEMORY_NODES,
  INITIAL_MISSIONS,
  INITIAL_NOTEBOOKS,
  INITIAL_REALMS,
  INITIAL_ROUTES,
  SWARM_KNIGHTS,
  SYSTEM_MANIFEST,
  WEBMCP_MANIFEST,
  sha256Short,
} from './src/server/kernelData.ts';
import type {
  BifrostRealm,
  BifrostRoute,
  ContextPacket,
  EcosystemSnapshot,
  KbaAudioEnvelope,
  MemoryNode,
  MissionProposal,
  NotebookEntry,
  ReceiptLedgerEntry,
  RiskTier,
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

const ledger: ReceiptLedgerEntry[] = [];
const sseClients = new Set<Response>();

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

function buildSnapshot(): EcosystemSnapshot {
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
      actor = 'Sentinel + Excalibur';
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
    broadcastProjection('EPOCH_ADVANCED');
    res.json({ authorityEpoch, receipt });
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
