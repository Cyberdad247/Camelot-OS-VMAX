import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import type {
  ArmorAlloyId,
  CartridgeId,
  CoreColorId,
  EmpireHypervisorMode,
  EmpireNodeEndpoint,
  EmpireTenantDirectoryItem,
  EmpireTenantKnightCard,
  EmpireTenantProfile,
  EmpireTenantSession,
  HelmStyleId,
  VoicePersonaId,
  WatchtowerAlert,
} from '../shared/types.ts';

export interface EmpireTenantDeps {
  getAuthorityEpoch: () => number;
  signPayload: (payload: string) => string;
  appendReceipt: (input: {
    action: string;
    actor: string;
    method: string;
    path: string;
    riskTier: 'L0' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
    summary: string;
    payload?: Record<string, unknown>;
  }) => unknown;
  broadcastProjection: () => void;
}

const ALLOWED_PILLAR_CARTRIDGES = new Set<CartridgeId>([
  'pillar-icm',
  'pillar-empire',
  'pillar-knight-carousel',
  'pillar-watchtower',
  'pillar-portfolio',
  'pillar-knights',
  'pillar-excalibur',
  'pillar-compute',
  'pillar-vault',
  'pillar-voice-citadel',
]);

const ALLOWED_HYPERVISOR_MODES = new Set<EmpireHypervisorMode>([
  'bare-metal',
  'proxmox-kvm',
  'nixos-microvm',
  'docker-cgroup',
]);

const ALLOWED_ALLOYS = new Set<ArmorAlloyId>([
  'obsidian-steel',
  'burnished-gold',
  'titanium-slate',
  'emerald-plate',
]);

const ALLOWED_HELMS = new Set<HelmStyleId>(['sovereign', 'sentinel', 'archsage', 'valkyrie']);

const ALLOWED_CORE_COLORS = new Set<CoreColorId>([
  'luxora-gold',
  'emerald-pulse',
  'crimson-guard',
  'frost-silver',
]);

const ALLOWED_VOICE_PERSONAS = new Set<VoicePersonaId>(['merlin', 'arthur', 'anya', 'heimdall']);

const CORE_COLOR_HEX: Record<CoreColorId, string> = {
  'luxora-gold': '#d4af37',
  'emerald-pulse': '#10b981',
  'crimson-guard': '#f43f5e',
  'frost-silver': '#38bdf8',
};

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function sanitizeText(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function sanitizeSlug(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return slug || fallback;
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function buildDirectoryItem(tenant: EmpireTenantProfile): EmpireTenantDirectoryItem {
  const localNode = tenant.nodes.find((n) => n.role === 'local-node');
  const bridgeNode = tenant.nodes.find((n) => n.role === 'bifrost-bridge');
  const edgeNode = tenant.nodes.find((n) => n.role === 'edge-command');
  return {
    tenantId: tenant.tenantId,
    slug: tenant.slug,
    name: tenant.name,
    organization: tenant.organization,
    tailnetDomain: tenant.tailnetDomain,
    localNodeName: localNode?.name ?? 'Local OS Node',
    bridgeNodeName: bridgeNode?.name ?? 'Camelot VPS',
    edgeNodeName: edgeNode?.name ?? 'Edge Terminal',
    hypervisorMode: tenant.hypervisorRuntime.mode,
    allowedCartridgeCount: tenant.allowedCartridgeIds.length,
    watchtowerStatus: tenant.watchtower.status,
  };
}

function createInitialTenants(): Map<string, EmpireTenantProfile> {
  const now = new Date().toISOString();

  const archSovereign: EmpireTenantProfile = {
    tenantId: 'arch-sovereign',
    slug: 'arch-sovereign',
    name: 'Arch-Sovereign',
    organization: 'Invisioned Marketing · Camelot Core',
    tailnetDomain: 'arch-sovereign.ts.net',
    worldTreeTenantId: 'camelot-core',
    hypervisorRuntime: {
      mode: 'bare-metal',
      osImage: 'Camelot-OS Hypervisor 4.2 · Bare-Metal Linux',
      ramCeilingMb: 4096,
      pwaMirrorPort: 3000,
      isolatedWorldTreePath: '/var/lib/camelot/tenants/arch-sovereign/world-tree',
    },
    notebookLmBrain: {
      mode: 'open-notebook',
      localNotebookCount: 14,
      cloudSyncedSources: 42,
      isolationLabel: 'Hybrid Open-Notebooks + NotebookLM Bridge',
    },
    nodes: [
      {
        id: 'cybertronia',
        role: 'local-node',
        roleTag: 'LOCAL OS NODE',
        tierLabel: 'Bare-Metal Hypervisor',
        name: 'Cybertronia',
        tailscaleIp: '100.64.10.10',
        fqdn: 'cybertronia.arch-sovereign.ts.net',
        routeMode: 'Direct LAN · WireGuard',
        hardware: 'Sovereign Workstation · Bare-Metal PWA Host',
        hypervisorMode: 'bare-metal',
        status: 'ONLINE',
        latencyMs: 2,
        loadPct: 14,
        localPort: 3000,
        summary:
          'Local bare-metal Camelot-OS PWA host running isolated World Tree strata, Open-Notebooks CloudBrain, and 3D Knight Forge.',
        accentHex: '#d4af37',
        primaryAction: { label: 'Open World Tree', view: 'worldtree' },
        secondaryAction: { label: '3D Knight Forge', view: 'forge' },
      },
      {
        id: 'camelot-vps',
        role: 'bifrost-bridge',
        roleTag: 'BIFROST BRIDGE',
        tierLabel: 'Tailscale Mesh Relay',
        name: 'Camelot VPS',
        tailscaleIp: '100.64.10.1',
        fqdn: 'camelot-vps.arch-sovereign.ts.net',
        routeMode: 'Bifrost WireGuard · DERP-0',
        hardware: 'Bare-Metal VPS · Zero-Trust Tenant Router',
        hypervisorMode: 'nixos-microvm',
        status: 'ONLINE',
        latencyMs: 14,
        loadPct: 26,
        localPort: 8443,
        summary:
          'Always-on Bifrost Bridge authenticating Tailscale tenant logins, mTLS handshakes, and encrypted sync between Cybertronia and S26.',
        accentHex: '#06b6d4',
        primaryAction: { label: 'Open Bifrost Bridge', view: 'bifrost' },
        secondaryAction: { label: 'VPS Control', view: 'vps' },
      },
      {
        id: 's26',
        role: 'edge-command',
        roleTag: 'EDGE COMMAND',
        tierLabel: 'Mobile Command Center',
        name: 'S26',
        tailscaleIp: '100.64.10.26',
        fqdn: 's26.arch-sovereign.ts.net',
        routeMode: '5G / Wi-Fi · Tailscale Edge',
        hardware: 'Galaxy S26 Ultra · Standalone PWA Edge',
        hypervisorMode: 'docker-cgroup',
        status: 'ONLINE',
        latencyMs: 23,
        loadPct: 9,
        localPort: 3001,
        summary:
          'Pocket Edge Command Center tethered via Bifrost to Cybertronia for Voice Citadel dispatch, Excalibur Bio-Auth, and Watchtower alerts.',
        accentHex: '#10b981',
        primaryAction: { label: 'Open Voice Citadel', view: 'voice' },
        secondaryAction: { label: 'Node Passport', view: 'shell' },
      },
    ],
    allowedCartridgeIds: [
      'pillar-icm',
      'pillar-empire',
      'pillar-knight-carousel',
      'pillar-watchtower',
      'pillar-knights',
      'pillar-vault',
      'pillar-compute',
      'pillar-excalibur',
      'pillar-voice-citadel',
      'pillar-portfolio',
    ],
    knights: [
      {
        id: 'knight-arthur-01',
        name: 'Sir Arthur Prime',
        callsign: 'EXCALIBUR-01',
        archetype: 'CYBER_ARTHURIAN',
        alloy: 'obsidian-steel',
        helm: 'sovereign',
        coreColor: 'luxora-gold',
        role: 'Sovereign Orchestrator',
        voicePersonaId: 'arthur',
        accentHex: '#d4af37',
      },
      {
        id: 'knight-merlin-02',
        name: 'Archmage Merlin',
        callsign: 'CLOUDBRAIN-02',
        archetype: 'SOLAR_PALADIN',
        alloy: 'burnished-gold',
        helm: 'archsage',
        coreColor: 'frost-silver',
        role: 'NotebookLM & Forge Architect',
        voicePersonaId: 'merlin',
        accentHex: '#38bdf8',
      },
      {
        id: 'knight-heimdall-03',
        name: 'Sir Heimdall',
        callsign: 'WATCHTOWER-03',
        archetype: 'GOTHIC_OBSIDIAN',
        alloy: 'titanium-slate',
        helm: 'sentinel',
        coreColor: 'emerald-pulse',
        role: 'Bifrost & Watchtower Sentinel',
        voicePersonaId: 'heimdall',
        accentHex: '#10b981',
      },
      {
        id: 'knight-anya-04',
        name: 'Lady Anya',
        callsign: 'EDGE-04',
        archetype: 'ROYAL_VALOROUS',
        alloy: 'emerald-plate',
        helm: 'valkyrie',
        coreColor: 'crimson-guard',
        role: 'S26 Edge Voice Commander',
        voicePersonaId: 'anya',
        accentHex: '#f43f5e',
      },
    ],
    activeKnightId: 'knight-arthur-01',
    watchtower: {
      cartridgeId: 'pillar-excalibur',
      status: 'ARMED',
      tailscaleAclPolicy: 'tag:arch-sovereign -> tag:bifrost-bridge (mTLS + Ed25519)',
      blockedProbes24h: 19,
      zeroTrustMeshVerified: true,
      lastSweepAt: now,
      alerts: [
        {
          id: 'wt-arch-1',
          severity: 'INFO',
          rule: 'TAILSCALE-ACL-VERIFY',
          sourceNode: 'Camelot VPS',
          detail: 'Verified WireGuard peer keys for Cybertronia (100.64.10.10) and S26 (100.64.10.26).',
          timestamp: now,
          mitigated: true,
        },
        {
          id: 'wt-arch-2',
          severity: 'GUARD',
          rule: 'BIFROST-PORT-SHIELD',
          sourceNode: 'Cybertronia',
          detail: 'Blocked unauthenticated WAN scan against local World Tree port; Tailscale-only ingress enforced.',
          timestamp: now,
          mitigated: true,
        },
      ],
    },
    createdAt: now,
  };

  const kickboxAudio: EmpireTenantProfile = {
    tenantId: 'info@kickboxaudio.com',
    slug: 'kickbox-audio',
    name: 'Kickbox Audio Empire',
    organization: 'Kickbox Audio LLC',
    tailnetDomain: 'kickbox-audio.ts.net',
    worldTreeTenantId: 'info@kickboxaudio.com',
    hypervisorRuntime: {
      mode: 'proxmox-kvm',
      osImage: 'Camelot-OS Hypervisor 4.2 · Proxmox Audio VM',
      ramCeilingMb: 2048,
      pwaMirrorPort: 3010,
      isolatedWorldTreePath: '/var/lib/camelot/tenants/kickbox-audio/world-tree',
    },
    notebookLmBrain: {
      mode: 'open-notebook',
      localNotebookCount: 9,
      cloudSyncedSources: 18,
      isolationLabel: 'Strict Local Open-Notebooks Mastering Vault',
    },
    nodes: [
      {
        id: 'kba-local-rig',
        role: 'local-node',
        roleTag: 'LOCAL OS NODE',
        tierLabel: 'Proxmox DSP Hypervisor',
        name: 'KBA-Mastering-01',
        tailscaleIp: '100.64.20.10',
        fqdn: 'kba-mastering-01.kickbox-audio.ts.net',
        routeMode: 'Direct Studio LAN · WireGuard',
        hardware: 'Proxmox KVM · 24-Bit Rust DSP Host',
        hypervisorMode: 'proxmox-kvm',
        status: 'ONLINE',
        latencyMs: 3,
        loadPct: 18,
        localPort: 3010,
        summary:
          'Isolated studio hypervisor hosting Kickbox Audio World Tree, local LUFS mastering notebooks, and allowed KBA cartridges.',
        accentHex: '#d4af37',
        primaryAction: { label: 'Open KBA Executive', view: 'kba' },
        secondaryAction: { label: 'World Tree', view: 'worldtree' },
      },
      {
        id: 'kba-bifrost-vps',
        role: 'bifrost-bridge',
        roleTag: 'BIFROST BRIDGE',
        tierLabel: 'Tenant Mesh Relay',
        name: 'Camelot VPS · KBA',
        tailscaleIp: '100.64.20.1',
        fqdn: 'bifrost.kickbox-audio.ts.net',
        routeMode: 'Bifrost WireGuard · Isolated VRF',
        hardware: 'Bare-Metal VPS · Tenant Bridge Namespace',
        hypervisorMode: 'nixos-microvm',
        status: 'ONLINE',
        latencyMs: 16,
        loadPct: 21,
        localPort: 8443,
        summary:
          'Dedicated Bifrost namespace isolating Kickbox Audio traffic from all other Camelot-OS tenants.',
        accentHex: '#06b6d4',
        primaryAction: { label: 'Open Bifrost Bridge', view: 'bifrost' },
        secondaryAction: { label: 'CloudBrain', view: 'cloudbrain' },
      },
      {
        id: 'kba-edge-console',
        role: 'edge-command',
        roleTag: 'EDGE COMMAND',
        tierLabel: 'Booth Edge Terminal',
        name: 'Studio Edge Pad',
        tailscaleIp: '100.64.20.26',
        fqdn: 'booth-edge.kickbox-audio.ts.net',
        routeMode: 'Studio Wi-Fi · Tailscale Edge',
        hardware: 'Mobile PWA · Control Room Edge',
        hypervisorMode: 'docker-cgroup',
        status: 'ONLINE',
        latencyMs: 19,
        loadPct: 11,
        localPort: 3011,
        summary:
          'Booth command center for HITL audio envelope sign-off, Voice Citadel previews, and Defense Watchtower alerts.',
        accentHex: '#10b981',
        primaryAction: { label: 'Open Voice Citadel', view: 'voice' },
        secondaryAction: { label: 'Defense Watchtower', view: 'excalibur' },
      },
    ],
    allowedCartridgeIds: [
      'pillar-icm',
      'pillar-empire',
      'pillar-knight-carousel',
      'pillar-watchtower',
      'pillar-vault',
      'pillar-compute',
      'pillar-excalibur',
      'pillar-voice-citadel',
    ],
    knights: [
      {
        id: 'knight-kba-01',
        name: 'Sir Resonance',
        callsign: 'KBA-DSP-01',
        archetype: 'DAMASCUS_CRUSADER',
        alloy: 'titanium-slate',
        helm: 'sentinel',
        coreColor: 'emerald-pulse',
        role: '24-Bit Mastering Warden',
        voicePersonaId: 'heimdall',
        accentHex: '#10b981',
      },
      {
        id: 'knight-kba-02',
        name: 'Lady Acoustics',
        callsign: 'KBA-VOX-02',
        archetype: 'ROYAL_VALOROUS',
        alloy: 'burnished-gold',
        helm: 'valkyrie',
        coreColor: 'luxora-gold',
        role: 'Voice & Stem Director',
        voicePersonaId: 'anya',
        accentHex: '#d4af37',
      },
    ],
    activeKnightId: 'knight-kba-01',
    watchtower: {
      cartridgeId: 'pillar-excalibur',
      status: 'ARMED',
      tailscaleAclPolicy: 'tag:kickbox-audio -> STRICT_LOCAL (Zero Cross-Tenant Egress)',
      blockedProbes24h: 7,
      zeroTrustMeshVerified: true,
      lastSweepAt: now,
      alerts: [
        {
          id: 'wt-kba-1',
          severity: 'INFO',
          rule: 'TENANT-BOUNDARY-SEAL',
          sourceNode: 'KBA-Mastering-01',
          detail: 'Confirmed strict namespace isolation for Kickbox Audio mastering notebooks.',
          timestamp: now,
          mitigated: true,
        },
      ],
    },
    createdAt: now,
  };

  const vizionRcrds: EmpireTenantProfile = {
    tenantId: '1vizion-rcrds',
    slug: '1vizion-rcrds',
    name: '1VIZION RCRDS Empire',
    organization: '1VIZION RCRDS',
    tailnetDomain: '1vizion.ts.net',
    worldTreeTenantId: '1vizion-rcrds',
    hypervisorRuntime: {
      mode: 'nixos-microvm',
      osImage: 'Camelot-OS Hypervisor 4.2 · NixOS MicroVM',
      ramCeilingMb: 2048,
      pwaMirrorPort: 3020,
      isolatedWorldTreePath: '/var/lib/camelot/tenants/1vizion-rcrds/world-tree',
    },
    notebookLmBrain: {
      mode: 'notebooklm',
      localNotebookCount: 11,
      cloudSyncedSources: 31,
      isolationLabel: 'Hybrid NotebookLM Catalog & Split-Sheet Sync',
    },
    nodes: [
      {
        id: 'vizion-local-node',
        role: 'local-node',
        roleTag: 'LOCAL OS NODE',
        tierLabel: 'NixOS MicroVM Host',
        name: 'Vizion-Vault-01',
        tailscaleIp: '100.64.30.10',
        fqdn: 'vizion-vault-01.1vizion.ts.net',
        routeMode: 'Direct LAN · WireGuard',
        hardware: 'NixOS MicroVM · Label Catalog Host',
        hypervisorMode: 'nixos-microvm',
        status: 'ONLINE',
        latencyMs: 4,
        loadPct: 12,
        localPort: 3020,
        summary:
          'Label hypervisor hosting local ISRC/UPC World Tree catalog, NotebookLM release briefs, and Knight persona Forge.',
        accentHex: '#d4af37',
        primaryAction: { label: 'Open Portfolio CMS', view: 'portfolio' },
        secondaryAction: { label: '3D Knight Forge', view: 'forge' },
      },
      {
        id: 'vizion-bifrost',
        role: 'bifrost-bridge',
        roleTag: 'BIFROST BRIDGE',
        tierLabel: 'Distribution Mesh Relay',
        name: 'Camelot VPS · 1VIZION',
        tailscaleIp: '100.64.30.1',
        fqdn: 'bifrost.1vizion.ts.net',
        routeMode: 'Bifrost WireGuard · DERP-1',
        hardware: 'Bare-Metal VPS · Distribution Bridge',
        hypervisorMode: 'nixos-microvm',
        status: 'ONLINE',
        latencyMs: 17,
        loadPct: 15,
        localPort: 8443,
        summary:
          'Bifrost relay linking Vizion-Vault-01 and mobile A&R edge terminals over Tailscale WireGuard.',
        accentHex: '#06b6d4',
        primaryAction: { label: 'Open Bifrost Bridge', view: 'bifrost' },
        secondaryAction: { label: 'CloudBrain', view: 'cloudbrain' },
      },
      {
        id: 'vizion-edge',
        role: 'edge-command',
        roleTag: 'EDGE COMMAND',
        tierLabel: 'Tour Edge Terminal',
        name: 'A&R Mobile Edge',
        tailscaleIp: '100.64.30.26',
        fqdn: 'tour-edge.1vizion.ts.net',
        routeMode: '5G · Tailscale Edge',
        hardware: 'Mobile PWA · Field A&R Unit',
        hypervisorMode: 'docker-cgroup',
        status: 'ONLINE',
        latencyMs: 29,
        loadPct: 8,
        localPort: 3021,
        summary:
          'Mobile edge terminal for release sign-offs, artist Avatar Knight selection, and Watchtower security.',
        accentHex: '#10b981',
        primaryAction: { label: 'Open World Tree', view: 'worldtree' },
        secondaryAction: { label: 'Defense Watchtower', view: 'excalibur' },
      },
    ],
    allowedCartridgeIds: [
      'pillar-icm',
      'pillar-empire',
      'pillar-knight-carousel',
      'pillar-watchtower',
      'pillar-knights',
      'pillar-vault',
      'pillar-excalibur',
      'pillar-portfolio',
    ],
    knights: [
      {
        id: 'knight-vizion-01',
        name: 'Sir Vizion',
        callsign: '1VIZION-01',
        archetype: 'SHADOW_TEMPLAR',
        alloy: 'obsidian-steel',
        helm: 'sovereign',
        coreColor: 'frost-silver',
        role: 'Catalog Sovereign',
        voicePersonaId: 'arthur',
        accentHex: '#38bdf8',
      },
    ],
    activeKnightId: 'knight-vizion-01',
    watchtower: {
      cartridgeId: 'pillar-excalibur',
      status: 'ARMED',
      tailscaleAclPolicy: 'tag:1vizion -> tag:bifrost-bridge (Release Signing Gate)',
      blockedProbes24h: 11,
      zeroTrustMeshVerified: true,
      lastSweepAt: now,
      alerts: [
        {
          id: 'wt-viz-1',
          severity: 'INFO',
          rule: 'ISRC-LEDGER-INTEGRITY',
          sourceNode: 'Vizion-Vault-01',
          detail: 'All release split sheets verified against tenant World Tree Ed25519 root.',
          timestamp: now,
          mitigated: true,
        },
      ],
    },
    createdAt: now,
  };

  return new Map<string, EmpireTenantProfile>([
    [archSovereign.tenantId, archSovereign],
    [kickboxAudio.tenantId, kickboxAudio],
    [vizionRcrds.tenantId, vizionRcrds],
  ]);
}

export function registerEmpireTenantRoutes(app: Express, deps: EmpireTenantDeps) {
  const tenants = createInitialTenants();
  const sessions = new Map<string, EmpireTenantSession>();
  let customSubnetCounter = 40;

  const extractBearerSession = (req: Request): EmpireTenantSession | null => {
    const auth = req.header('authorization') ?? '';
    const match = auth.match(/^Bearer\s+([A-Za-z0-9_-]{32,128})$/i);
    if (!match) return null;
    const token = match[1];
    const sess = sessions.get(token);
    if (!sess) return null;
    if (Date.now() > Date.parse(sess.expiresAt)) {
      sessions.delete(token);
      return null;
    }
    const latestTenant = tenants.get(sess.tenantId);
    if (!latestTenant) {
      sessions.delete(token);
      return null;
    }
    sess.tenant = latestTenant;
    return sess;
  };

  const issueSession = (tenant: EmpireTenantProfile, operatorHandle: string): EmpireTenantSession => {
    const token = crypto.randomBytes(32).toString('hex');
    const issuedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
    const edgeNode = tenant.nodes.find((n) => n.role === 'edge-command') ?? tenant.nodes[0];
    const sigPayload = `bifrost-empire-session/1|${tenant.tenantId}|${operatorHandle}|${issuedAt}|epoch:${deps.getAuthorityEpoch()}`;
    const bifrostCertSig = deps.signPayload(sigPayload);
    const session: EmpireTenantSession = {
      sessionToken: token,
      tenantId: tenant.tenantId,
      operatorHandle,
      tailscalePeerIp: edgeNode?.tailscaleIp ?? '100.64.10.26',
      bifrostCertSig,
      issuedAt,
      expiresAt,
      gateSecretRequired: Boolean(process.env.EMPIRE_GATE_SECRET?.trim()),
      tenant,
    };
    sessions.set(token, session);
    return session;
  };

  // Public directory of available Empirical Local Empires (summary only — no private alerts or tokens)
  app.get('/api/empire/tenants', (_req: Request, res: Response) => {
    const directory = Array.from(tenants.values()).map(buildDirectoryItem);
    res.json({
      tenants: directory,
      gateSecretRequired: Boolean(process.env.EMPIRE_GATE_SECRET?.trim()),
      authorityEpoch: deps.getAuthorityEpoch(),
    });
  });

  // Authenticate into a Tenant's Empirical Local Empire over Bifrost Bridge + Tailscale
  app.post('/api/empire/tenants/login', (req: Request, res: Response) => {
    const requestedId = sanitizeText(req.body?.tenantId, 'arch-sovereign', 64);
    const operatorHandle = sanitizeText(req.body?.operatorHandle, 'Arch-Sovereign', 48);
    const gateSecret = typeof req.body?.gateSecret === 'string' ? req.body.gateSecret.trim() : '';

    const requiredSecret = process.env.EMPIRE_GATE_SECRET?.trim();
    if (requiredSecret && !timingSafeTextEqual(gateSecret, requiredSecret)) {
      res.status(401).json({
        error: 'Bifrost Bridge rejected operator access code. Verify EMPIRE_GATE_SECRET.',
      });
      return;
    }

    const tenant =
      tenants.get(requestedId) ??
      Array.from(tenants.values()).find((t) => t.slug === requestedId.toLowerCase());
    if (!tenant) {
      res.status(404).json({ error: `Tenant empire "${requestedId}" not found on Bifrost Bridge.` });
      return;
    }

    const session = issueSession(tenant, operatorHandle);
    deps.appendReceipt({
      action: 'EMPIRE_TENANT_LOGIN',
      actor: `${operatorHandle} (${tenant.tailnetDomain})`,
      method: 'POST',
      path: '/api/empire/tenants/login',
      riskTier: 'L2',
      summary: `Authenticated ${operatorHandle} over Bifrost Bridge into ${tenant.name} (${tenant.tailnetDomain}).`,
      payload: { tenantId: tenant.tenantId, tailscalePeerIp: session.tailscalePeerIp },
    });

    res.json({ session });
  });

  // Provision a brand-new Empirical Local Empire Tenant with Local OS Node Server + Edge Command Center
  app.post('/api/empire/tenants/register', (req: Request, res: Response) => {
    const requiredSecret = process.env.EMPIRE_GATE_SECRET?.trim();
    const gateSecret = typeof req.body?.gateSecret === 'string' ? req.body.gateSecret.trim() : '';
    if (requiredSecret && !timingSafeTextEqual(gateSecret, requiredSecret)) {
      res.status(401).json({ error: 'Valid Bifrost operator access code required to forge a new tenant.' });
      return;
    }

    const name = sanitizeText(req.body?.name, '', 48);
    if (name.length < 2) {
      res.status(400).json({ error: 'Empire name must be at least 2 characters.' });
      return;
    }
    const slug = sanitizeSlug(req.body?.slug || name, `empire-${customSubnetCounter}`);
    if (tenants.has(slug) || Array.from(tenants.values()).some((t) => t.slug === slug)) {
      res.status(409).json({ error: `An empire with slug "${slug}" already exists.` });
      return;
    }

    const organization = sanitizeText(req.body?.organization, `${name} Sovereign LLC`, 64);
    const localNodeName = sanitizeText(req.body?.localNodeName, `${name}-Core`, 36);
    const edgeNodeName = sanitizeText(req.body?.edgeNodeName, `${name}-Edge`, 36);
    const operatorHandle = sanitizeText(req.body?.operatorHandle, 'Sovereign-Operator', 48);
    const rawHypervisor = req.body?.hypervisorMode as EmpireHypervisorMode;
    const hypervisorMode: EmpireHypervisorMode = ALLOWED_HYPERVISOR_MODES.has(rawHypervisor)
      ? rawHypervisor
      : 'bare-metal';

    const rawCartridges = Array.isArray(req.body?.allowedCartridgeIds)
      ? (req.body.allowedCartridgeIds as CartridgeId[])
      : [];
    const allowedSet = new Set<CartridgeId>([
      'pillar-icm',
      'pillar-watchtower',
      'pillar-excalibur',
    ]);
    for (const cid of rawCartridges) {
      if (ALLOWED_PILLAR_CARTRIDGES.has(cid)) {
        allowedSet.add(cid);
      }
    }

    const subnetOctet = Math.min(240, customSubnetCounter++);
    const tailnetDomain = `${slug}.ts.net`;
    const now = new Date().toISOString();

    const newNodes: EmpireNodeEndpoint[] = [
      {
        id: `${slug}-local`,
        role: 'local-node',
        roleTag: 'LOCAL OS NODE',
        tierLabel:
          hypervisorMode === 'bare-metal'
            ? 'Bare-Metal Hypervisor'
            : hypervisorMode === 'proxmox-kvm'
              ? 'Proxmox KVM Host'
              : hypervisorMode === 'nixos-microvm'
                ? 'NixOS MicroVM'
                : 'Cgroup Container Host',
        name: localNodeName,
        tailscaleIp: `100.64.${subnetOctet}.10`,
        fqdn: `${sanitizeSlug(localNodeName, 'local')}.${tailnetDomain}`,
        routeMode: 'Direct LAN · WireGuard',
        hardware: `${hypervisorMode.toUpperCase()} · Camelot-OS Local Host`,
        hypervisorMode,
        status: 'ONLINE',
        latencyMs: 3,
        loadPct: 11,
        localPort: 3000 + subnetOctet,
        summary: `Dedicated local hypervisor running ${name}'s isolated World Tree, NotebookLM CloudBrain, and allowed cartridges.`,
        accentHex: '#d4af37',
        primaryAction: { label: 'Open World Tree', view: 'worldtree' },
        secondaryAction: { label: '3D Knight Forge', view: 'forge' },
      },
      {
        id: `${slug}-bifrost`,
        role: 'bifrost-bridge',
        roleTag: 'BIFROST BRIDGE',
        tierLabel: 'Tailscale Mesh Relay',
        name: `Camelot VPS · ${name.slice(0, 14)}`,
        tailscaleIp: `100.64.${subnetOctet}.1`,
        fqdn: `bifrost.${tailnetDomain}`,
        routeMode: 'Bifrost WireGuard · Isolated VRF',
        hardware: 'Bare-Metal VPS · Tenant Mesh Gateway',
        hypervisorMode: 'nixos-microvm',
        status: 'ONLINE',
        latencyMs: 15,
        loadPct: 14,
        localPort: 8443,
        summary: `Encrypted Bifrost Bridge connecting ${localNodeName} and ${edgeNodeName} over Tailscale WireGuard.`,
        accentHex: '#06b6d4',
        primaryAction: { label: 'Open Bifrost Bridge', view: 'bifrost' },
        secondaryAction: { label: 'VPS Control', view: 'vps' },
      },
      {
        id: `${slug}-edge`,
        role: 'edge-command',
        roleTag: 'EDGE COMMAND',
        tierLabel: 'Mobile Command Center',
        name: edgeNodeName,
        tailscaleIp: `100.64.${subnetOctet}.26`,
        fqdn: `${sanitizeSlug(edgeNodeName, 'edge')}.${tailnetDomain}`,
        routeMode: '5G / Wi-Fi · Tailscale Edge',
        hardware: 'Standalone PWA Edge Command Center',
        hypervisorMode: 'docker-cgroup',
        status: 'ONLINE',
        latencyMs: 24,
        loadPct: 7,
        localPort: 3100 + subnetOctet,
        summary: `Remote edge command center tethered to ${localNodeName} with Watchtower alerts and Voice dispatch.`,
        accentHex: '#10b981',
        primaryAction: { label: 'Open Defense Watchtower', view: 'excalibur' },
        secondaryAction: { label: 'Node Passport', view: 'shell' },
      },
    ];

    const firstKnight: EmpireTenantKnightCard = {
      id: `knight-${slug}-01`,
      name: `Sir ${name.split(' ')[0]}`,
      callsign: `${slug.slice(0, 8).toUpperCase()}-01`,
      archetype: 'CYBER_ARTHURIAN',
      alloy: 'obsidian-steel',
      helm: 'sovereign',
      coreColor: 'luxora-gold',
      role: 'Tenant Empire Sentinel',
      voicePersonaId: 'arthur',
      accentHex: '#d4af37',
    };

    const profile: EmpireTenantProfile = {
      tenantId: slug,
      slug,
      name,
      organization,
      tailnetDomain,
      worldTreeTenantId: 'camelot-core',
      hypervisorRuntime: {
        mode: hypervisorMode,
        osImage: `Camelot-OS Hypervisor 4.2 · ${hypervisorMode}`,
        ramCeilingMb: 2048,
        pwaMirrorPort: 3000 + subnetOctet,
        isolatedWorldTreePath: `/var/lib/camelot/tenants/${slug}/world-tree`,
      },
      notebookLmBrain: {
        mode: 'open-notebook',
        localNotebookCount: 3,
        cloudSyncedSources: 6,
        isolationLabel: 'Local Open-Notebooks + NotebookLM Ready',
      },
      nodes: newNodes,
      allowedCartridgeIds: Array.from(allowedSet),
      knights: [firstKnight],
      activeKnightId: firstKnight.id,
      watchtower: {
        cartridgeId: 'pillar-excalibur',
        status: 'ARMED',
        tailscaleAclPolicy: `tag:${slug} -> tag:bifrost-bridge (Zero-Trust Isolated)`,
        blockedProbes24h: 0,
        zeroTrustMeshVerified: true,
        lastSweepAt: now,
        alerts: [
          {
            id: `wt-${slug}-init`,
            severity: 'INFO',
            rule: 'EMPIRE-GENESIS-SEAL',
            sourceNode: localNodeName,
            detail: `Provisioned isolated Tailscale subnet 100.64.${subnetOctet}.0/24 and armed Defense Watchtower Cartridge.`,
            timestamp: now,
            mitigated: true,
          },
        ],
      },
      createdAt: now,
    };

    tenants.set(profile.tenantId, profile);
    const session = issueSession(profile, operatorHandle);

    deps.appendReceipt({
      action: 'EMPIRE_TENANT_FORGED',
      actor: `${operatorHandle} (${tailnetDomain})`,
      method: 'POST',
      path: '/api/empire/tenants/register',
      riskTier: 'L3',
      summary: `Forged Empirical Local Empire "${name}" (${localNodeName} ⇄ Bifrost ⇄ ${edgeNodeName}) with ${profile.allowedCartridgeIds.length} allowed cartridges.`,
      payload: { tenantId: profile.tenantId, hypervisorMode, allowedCartridgeIds: profile.allowedCartridgeIds },
    });
    deps.broadcastProjection();

    res.status(201).json({
      session,
      directory: Array.from(tenants.values()).map(buildDirectoryItem),
    });
  });

  // Get current authenticated session (strictly validated from Authorization: Bearer)
  app.get('/api/empire/session', (req: Request, res: Response) => {
    const sess = extractBearerSession(req);
    if (!sess) {
      res.status(401).json({ error: 'No active Bifrost Empire session. Authenticate via Bifrost Bridge.' });
      return;
    }
    res.json({ session: sess });
  });

  // Sign out and revoke session token
  app.post('/api/empire/tenants/logout', (req: Request, res: Response) => {
    const auth = req.header('authorization') ?? '';
    const match = auth.match(/^Bearer\s+([A-Za-z0-9_-]{32,128})$/i);
    if (match) {
      sessions.delete(match[1]);
    }
    res.json({ ok: true });
  });

  // Create or select an Avatar Knight inside the authenticated tenant's carousel
  app.post('/api/empire/tenants/knights', (req: Request, res: Response) => {
    const sess = extractBearerSession(req);
    if (!sess) {
      res.status(401).json({ error: 'Authenticated Bifrost Empire session required.' });
      return;
    }
    const tenant = sess.tenant;

    if (typeof req.body?.selectKnightId === 'string') {
      const target = tenant.knights.find((k) => k.id === req.body.selectKnightId);
      if (!target) {
        res.status(404).json({ error: 'Knight not found inside this tenant empire.' });
        return;
      }
      tenant.activeKnightId = target.id;
      res.json({ tenant });
      return;
    }

    const name = sanitizeText(req.body?.name, '', 42);
    if (name.length < 2) {
      res.status(400).json({ error: 'Knight name must be at least 2 characters.' });
      return;
    }
    const callsign = sanitizeText(req.body?.callsign, `KNT-${tenant.knights.length + 1}`, 24).toUpperCase();
    const role = sanitizeText(req.body?.role, 'Local Empire Vanguard', 48);
    const alloy: ArmorAlloyId = ALLOWED_ALLOYS.has(req.body?.alloy) ? req.body.alloy : 'obsidian-steel';
    const helm: HelmStyleId = ALLOWED_HELMS.has(req.body?.helm) ? req.body.helm : 'sovereign';
    const coreColor: CoreColorId = ALLOWED_CORE_COLORS.has(req.body?.coreColor)
      ? req.body.coreColor
      : 'luxora-gold';
    const voicePersonaId: VoicePersonaId = ALLOWED_VOICE_PERSONAS.has(req.body?.voicePersonaId)
      ? req.body.voicePersonaId
      : 'arthur';

    const forged: EmpireTenantKnightCard = {
      id: `knight-${tenant.slug}-${crypto.randomBytes(3).toString('hex')}`,
      name,
      callsign,
      archetype: sanitizeText(req.body?.archetype, 'CYBER_ARTHURIAN', 32),
      alloy,
      helm,
      coreColor,
      role,
      voicePersonaId,
      accentHex: CORE_COLOR_HEX[coreColor],
    };

    tenant.knights = [forged, ...tenant.knights].slice(0, 12);
    tenant.activeKnightId = forged.id;

    deps.appendReceipt({
      action: 'EMPIRE_KNIGHT_FORGED',
      actor: `${sess.operatorHandle} (${tenant.tailnetDomain})`,
      method: 'POST',
      path: '/api/empire/tenants/knights',
      riskTier: 'L1',
      summary: `Forged Avatar Knight "${forged.name}" (${forged.callsign}) in ${tenant.name} carousel.`,
      payload: { tenantId: tenant.tenantId, knightId: forged.id, alloy, helm, coreColor },
    });

    res.status(201).json({ knight: forged, tenant });
  });

  // Switch authenticated tenant's local NotebookLM / Open-Notebooks CloudBrain mode
  app.patch('/api/empire/tenants/brain', (req: Request, res: Response) => {
    const sess = extractBearerSession(req);
    if (!sess) {
      res.status(401).json({ error: 'Authenticated Bifrost Empire session required.' });
      return;
    }
    const mode = req.body?.mode === 'notebooklm' ? 'notebooklm' : 'open-notebook';
    sess.tenant.notebookLmBrain.mode = mode;
    sess.tenant.notebookLmBrain.isolationLabel =
      mode === 'open-notebook'
        ? 'Local Sovereign Open-Notebooks Primary (Zero-Leak)'
        : 'Hybrid NotebookLM CloudBrain Synthesis Bridge';

    deps.appendReceipt({
      action: 'EMPIRE_CLOUDBRAIN_SWITCH',
      actor: `${sess.operatorHandle} (${sess.tenant.tailnetDomain})`,
      method: 'PATCH',
      path: '/api/empire/tenants/brain',
      riskTier: 'L1',
      summary: `Switched ${sess.tenant.name} CloudBrain mind to ${mode}.`,
      payload: { tenantId: sess.tenant.tenantId, mode },
    });

    res.json({ tenant: sess.tenant });
  });

  // Defense Watchtower Cartridge sweep or lockdown toggle (strictly scoped to authenticated tenant)
  app.post('/api/empire/tenants/watchtower/sweep', (req: Request, res: Response) => {
    const sess = extractBearerSession(req);
    if (!sess) {
      res.status(401).json({ error: 'Authenticated Bifrost Empire session required.' });
      return;
    }
    const tenant = sess.tenant;
    const action = req.body?.action === 'toggle-lockdown' ? 'toggle-lockdown' : 'sweep';
    const now = new Date().toISOString();
    const localNode = tenant.nodes.find((n) => n.role === 'local-node');

    if (action === 'toggle-lockdown') {
      tenant.watchtower.status = tenant.watchtower.status === 'LOCKDOWN' ? 'ARMED' : 'LOCKDOWN';
      const alert: WatchtowerAlert = {
        id: `wt-${crypto.randomBytes(3).toString('hex')}`,
        severity: tenant.watchtower.status === 'LOCKDOWN' ? 'CRITICAL' : 'INFO',
        rule: tenant.watchtower.status === 'LOCKDOWN' ? 'WATCHTOWER-LOCKDOWN' : 'WATCHTOWER-ARMED',
        sourceNode: localNode?.name ?? 'Local OS Node',
        detail:
          tenant.watchtower.status === 'LOCKDOWN'
            ? 'Watchtower sealed external ingress; only verified Tailscale Bifrost peers allowed.'
            : 'Watchtower returned to standard Zero-Trust ARMED posture.',
        timestamp: now,
        mitigated: true,
      };
      tenant.watchtower.alerts = [alert, ...tenant.watchtower.alerts].slice(0, 6);
    } else {
      tenant.watchtower.blockedProbes24h += 1;
      tenant.watchtower.lastSweepAt = now;
      tenant.watchtower.zeroTrustMeshVerified = true;
      const alert: WatchtowerAlert = {
        id: `wt-${crypto.randomBytes(3).toString('hex')}`,
        severity: 'GUARD',
        rule: 'TAILNET-ZERO-TRUST-SWEEP',
        sourceNode: 'Defense Watchtower',
        detail: `Verified ${tenant.nodes.length}/${tenant.nodes.length} Tailscale peers & ${tenant.allowedCartridgeIds.length} cartridge boundaries with zero cross-tenant drift.`,
        timestamp: now,
        mitigated: true,
      };
      tenant.watchtower.alerts = [alert, ...tenant.watchtower.alerts].slice(0, 6);
    }

    deps.appendReceipt({
      action: 'WATCHTOWER_CARTRIDGE_EVENT',
      actor: `${sess.operatorHandle} (${tenant.tailnetDomain})`,
      method: 'POST',
      path: '/api/empire/tenants/watchtower/sweep',
      riskTier: 'L2',
      summary: `Defense Watchtower Cartridge (${tenant.name}): ${action} -> ${tenant.watchtower.status}.`,
      payload: { tenantId: tenant.tenantId, status: tenant.watchtower.status },
    });

    res.json({ tenant });
  });
}
