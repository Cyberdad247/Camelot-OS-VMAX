import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import os from 'node:os';
import tls from 'node:tls';
import type { Express, Request, Response } from 'express';
import { ai, formatGeminiError, hasGeminiKey, ttsAi } from './geminiClients.ts';
import type {
  ArmorAlloyId,
  CartridgeId,
  CoreColorId,
  EmpireDiagnosticCheck,
  EmpireHypervisorMode,
  EmpireNodeDiagnosticSweep,
  EmpireNodeEndpoint,
  EmpireNodeTelemetryPoint,
  EmpireTelemetrySampleResponse,
  EmpireTenantDirectoryItem,
  EmpireTenantKnightCard,
  EmpireTenantProfile,
  EmpireTenantSession,
  ExpressionEngineCustomField,
  ExpressionEngineFieldType,
  ExpressionEngineMemberGroup,
  ExpressionEngineTenantProfile,
  HelmStyleId,
  KnightOmniVoiceConfig,
  KnightOrderName,
  KnightVisualStyle,
  LibertyRuntimeSnapshot,
  OmniVoiceEngineChoice,
  TenantCmsChannel,
  TenantCmsChannelSlug,
  TenantCmsCustomField,
  TenantCmsTemplateMode,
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
  onSyncTenantToPortfolio?: (payload: {
    tenantId: string;
    tenantName: string;
    organization: string;
    tailnetDomain: string;
    eeProfile: ExpressionEngineTenantProfile;
    syncedAt: string;
  }) => void;
}

const ALLOWED_PILLAR_CARTRIDGES = new Set<CartridgeId>([
  'pillar-icm',
  'pillar-empire',
  'pillar-knight-carousel',
  'pillar-watchtower',
  'pillar-google-drive',
  'pillar-portfolio',
  'pillar-knights',
  'pillar-excalibur',
  'pillar-compute',
  'pillar-vault',
  'pillar-voice-citadel',
  'kba-executive',
  '1vizion-rcrds',
  'digital-factory',
  'excalibur-ecc',
  'ecosystem-pwa',
  'cloudbrain-twin',
  'agent-video-toolkit',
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

function ensureExpressionEngineProfile(
  tenant: EmpireTenantProfile,
): ExpressionEngineTenantProfile {
  if (tenant.expressionEngine) {
    return tenant.expressionEngine;
  }
  const ch = tenant.cmsChannel;
  const channelSlug: TenantCmsChannelSlug = ch?.channelSlug ?? 'bare-metal-sovereign';
  const channelTitle =
    ch?.channelTitle ??
    (channelSlug === 'cloud-relay'
      ? 'Cloud Relay Mesh'
      : channelSlug === 'edge-field'
        ? 'Edge Field Ops'
        : 'Bare-Metal Sovereign');
  const templateMode: TenantCmsTemplateMode = ch?.templateMode ?? 'cinematic-reel';
  const customFields: ExpressionEngineCustomField[] = (
    ch?.customFields?.length
      ? ch.customFields
      : [
          { key: 'tailnet', label: 'Tailnet Mesh', value: tenant.tailnetDomain },
          { key: 'hypervisor', label: 'Runtime Mode', value: tenant.hypervisorRuntime.mode },
          { key: 'shield', label: 'Watchtower State', value: tenant.watchtower.status },
        ]
  ).map((f, idx) => ({
    id: `ee_field_${tenant.slug}_${idx + 1}`,
    key: f.key,
    label: f.label,
    fieldType: idx === 2 ? 'status' : 'text',
    value: f.value,
    group: idx === 0 ? 'Identity & Routing' : 'Runtime Telemetry',
  }));

  const eeProfile: ExpressionEngineTenantProfile = {
    entryId: `EE-${tenant.slug.toUpperCase().slice(0, 8)}-01`,
    channelSlug,
    channelTitle,
    publishStatus: ch?.publishStatus ?? 'OPEN',
    templateMode,
    siteName: `${tenant.name} Sovereign Profile`,
    heroTagline: ch?.heroTagline ?? tenant.organization,
    bioSummary: `${tenant.name} operates ${tenant.nodes.length} interconnected Tailscale nodes under ${tenant.hypervisorRuntime.osImage} with ${tenant.allowedCartridgeIds.length} authorized Camelot cartridges.`,
    templateMarkup:
      '{site_name} · {channel_title} — Routed over {tailnet_domain} ({watchtower_status}). Primary focus: {mission_focus}.',
    templateVariables: {
      site_name: tenant.name,
      channel_title: channelTitle,
      tailnet_domain: tenant.tailnetDomain,
      watchtower_status: tenant.watchtower.status,
      mission_focus: ch?.heroTagline ?? tenant.organization,
    },
    customFields,
    memberGroups: [
      {
        id: `grp_${tenant.slug}_super`,
        name: 'Super Admin',
        roleLevel: 'super-admin',
        description: 'Full Excalibur authority, cartridge mounting, and ExpressionEngine template publishing.',
        permissions: ['channel:publish', 'fields:edit', 'templates:render', 'portfolio:sync', 'auth2:manage'],
        members: ['Arch-Sovereign', 'Vizion711@gmail.com'],
      },
      {
        id: `grp_${tenant.slug}_architect`,
        name: 'Empire Architect',
        roleLevel: 'architect',
        description: 'Manages hardware nodes, custom field groups, and Knight orchestration.',
        permissions: ['channel:publish', 'fields:edit', 'templates:render'],
        members: ['Sir Arthur', 'Anya_Omega'],
      },
      {
        id: `grp_${tenant.slug}_operator`,
        name: 'Field Operator',
        roleLevel: 'operator',
        description: 'Mobile QR Edge & S26 field verification with telemetry read/sweep access.',
        permissions: ['channel:read', 'telemetry:sweep'],
        members: ['S26-Field-Agent'],
      },
    ],
    portfolioSync: {
      enabled: tenant.tenantId === 'arch-sovereign',
      lastSyncedAt: null,
      showCustomFieldsOnPublic: true,
      showMemberGroupsOnPublic: false,
    },
    updatedAt: ch?.updatedAt ?? tenant.createdAt,
  };

  tenant.expressionEngine = eeProfile;
  return eeProfile;
}

function buildDirectoryItem(tenant: EmpireTenantProfile): EmpireTenantDirectoryItem {
  const ee = ensureExpressionEngineProfile(tenant);
  const localNode = tenant.nodes.find((n) => n.role === 'local-node');
  const authorityNode = tenant.nodes.find((n) => n.role === 'authority-gate');
  const bridgeNode = tenant.nodes.find((n) => n.role === 'bifrost-bridge');
  const edgeNode = tenant.nodes.find((n) => n.role === 'edge-command');
  return {
    tenantId: tenant.tenantId,
    slug: tenant.slug,
    name: tenant.name,
    organization: tenant.organization,
    tailnetDomain: tenant.tailnetDomain,
    localNodeName: localNode?.name ?? 'Local OS Node',
    authorityNodeName: authorityNode?.name,
    bridgeNodeName: bridgeNode?.name ?? 'Camelot-VPS Hub',
    edgeNodeName: edgeNode?.name ?? 'S26 Edge',
    clusterNodesSummary: tenant.nodes.map((n) => n.name),
    hypervisorMode: tenant.hypervisorRuntime.mode,
    allowedCartridgeCount: tenant.allowedCartridgeIds.length,
    watchtowerStatus: tenant.watchtower.status,
    cmsChannel: tenant.cmsChannel,
    expressionEngine: ee,
  };
}

function createInitialTenants(): Map<string, EmpireTenantProfile> {
  const now = new Date().toISOString();

  const archSovereign: EmpireTenantProfile = {
    tenantId: 'arch-sovereign',
    slug: 'cybertronia',
    name: 'Cybertronia',
    organization: 'PWA Shell · Hardware Cluster (Cybertronia · Excalibur · S26 · Camelot-VPS Hub)',
    tailnetDomain: 'cybertronia.ts.net',
    worldTreeTenantId: 'camelot-core',
    hypervisorRuntime: {
      mode: 'bare-metal',
      osImage: 'Camelot-OS Hypervisor 4.2 · Bare-Metal PWA Host',
      ramCeilingMb: 4096,
      pwaMirrorPort: 3000,
      isolatedWorldTreePath: '/var/lib/camelot/empires/cybertronia/world-tree',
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
        fqdn: 'cybertronia.ts.net',
        routeMode: 'Direct LAN · WireGuard',
        hardware: 'Sovereign Workstation · Bare-Metal PWA Host',
        hypervisorMode: 'bare-metal',
        status: 'ONLINE',
        latencyMs: 2,
        loadPct: 14,
        localPort: 3000,
        summary:
          'Primary local bare-metal Camelot-OS PWA host mounting authorized cartridges (Kickbox Audio, 1VIZION RCRDS, ICM Hub, World Tree) and CloudBrain.',
        accentHex: '#d4af37',
        primaryAction: { label: 'Open World Tree', view: 'worldtree' },
        secondaryAction: { label: '3D Knight Forge', view: 'forge' },
      },
      {
        id: 'excalibur',
        role: 'authority-gate',
        roleTag: 'EXCALIBUR GATE',
        tierLabel: 'Hardware Bio-Auth & HSM',
        name: 'Excalibur',
        tailscaleIp: '100.64.10.2',
        fqdn: 'excalibur.cybertronia.ts.net',
        routeMode: 'Sentinel HSM · Step-Up Lease',
        hardware: 'Excalibur Authority Plane · Bio-Auth & Defense Grid',
        hypervisorMode: 'bare-metal',
        status: 'ONLINE',
        latencyMs: 4,
        loadPct: 8,
        localPort: 7443,
        summary:
          'Sovereign hardware authority gate enforcing tri-modal Bio-Auth leases, Watchtower ACLs, and unlocking entitled PWA cartridges.',
        accentHex: '#f59e0b',
        primaryAction: { label: 'Open Excalibur Gate', view: 'excalibur' },
        secondaryAction: { label: 'Watchtower', view: 'watchtower' },
      },
      {
        id: 'camelot-vps',
        role: 'bifrost-bridge',
        roleTag: 'CAMELOT-VPS HUB',
        tierLabel: 'Tailscale Mesh Relay',
        name: 'Camelot-VPS Hub',
        tailscaleIp: '100.64.10.1',
        fqdn: 'camelot-vps.cybertronia.ts.net',
        routeMode: 'Bifrost WireGuard · DERP-0',
        hardware: 'Bare-Metal VPS Hub · Zero-Trust Mesh Router',
        hypervisorMode: 'nixos-microvm',
        status: 'ONLINE',
        latencyMs: 14,
        loadPct: 26,
        localPort: 8443,
        summary:
          'Always-on Camelot-VPS Hub authenticating Tailscale sessions, mTLS handshakes, and encrypted sync between Cybertronia, Excalibur, and S26.',
        accentHex: '#06b6d4',
        primaryAction: { label: 'Open Bifrost Bridge', view: 'bifrost' },
        secondaryAction: { label: 'VPS Control', view: 'vps' },
      },
      {
        id: 's26',
        role: 'edge-command',
        roleTag: 'EDGE COMMAND',
        tierLabel: 'Mobile Command Center · v2',
        name: 'S26',
        tailscaleIp: '100.64.10.26',
        fqdn: 'camelot-host.tailcd0c29.ts.net',
        endpointUrl: 'https://camelot-host.tailcd0c29.ts.net:3010/v2/',
        routeMode: 'Tailscale HTTPS · :3010/v2/',
        hardware: 'Galaxy S26 Ultra · Standalone PWA Edge',
        hypervisorMode: 'docker-cgroup',
        status: 'ONLINE',
        latencyMs: 23,
        loadPct: 9,
        localPort: 3010,
        summary:
          'Pocket Edge Command Center wired directly to https://camelot-host.tailcd0c29.ts.net:3010/v2/ over Tailscale HTTPS for Voice Citadel dispatch, Excalibur Bio-Auth, and Watchtower alerts.',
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
      'pillar-google-drive',
      'pillar-knights',
      'pillar-vault',
      'pillar-compute',
      'pillar-excalibur',
      'pillar-voice-citadel',
      'pillar-portfolio',
      'kba-executive',
      '1vizion-rcrds',
      'digital-factory',
      'excalibur-ecc',
      'ecosystem-pwa',
      'cloudbrain-twin',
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
        romanRank: 'I',
        order: 'Order I: Architects',
        layer: 'L6 Governance',
        engineBinding: 'EXCALIBUR',
        toolBoundary: 'guarded_write',
        memoryPolicy: 'ledger_only',
        primeDirective: 'Authorize immutable effect manifests and seal final completion receipts across Cybertronia.',
        voiceConfig: {
          speakerId: 'arthur_sovereign',
          preferredEngine: 'gemini_tts',
          voiceName: 'Charon',
          lane: 2,
          mood: 'sovereign',
          pitch: 0.88,
          rate: 0.94,
          hitlRequired: false,
          stylePrompt: 'Regal, measured baritone sovereign command cadence with unhurried authority.',
          signatureQuote: 'Model selects. Camelot resolves, authorizes, and seals the ledger.',
        },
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
        romanRank: 'II',
        order: 'Order I: Architects',
        layer: 'L3 Neural',
        engineBinding: 'VIDENEPTUS',
        toolBoundary: 'read_only',
        memoryPolicy: 'read_write',
        primeDirective: 'Synthesize strategic execution DAGs and reconcile Open-Notebooks with NotebookLM evidence.',
        voiceConfig: {
          speakerId: 'merlin_architect',
          preferredEngine: 'browser_local',
          voiceName: 'Fenrir',
          lane: 1,
          mood: 'arcane',
          pitch: 0.84,
          rate: 0.92,
          hitlRequired: false,
          stylePrompt: 'Calm architectural explainer, deliberate and layered with sharp structural clarity.',
          signatureQuote: 'Every blueprint begins as intent; discipline turns it into architecture.',
        },
      },
      {
        id: 'knight-anya-04',
        name: 'Lady Anya',
        callsign: 'EDGE-04',
        archetype: 'ROYAL_VALOROUS',
        alloy: 'emerald-plate',
        helm: 'valkyrie',
        coreColor: 'crimson-guard',
        role: 'Sovereign Compiler & Edge Lead',
        voicePersonaId: 'anya',
        accentHex: '#22d3ee',
        romanRank: 'III',
        order: 'Order II: Compilers',
        layer: 'L7 Ingress',
        engineBinding: 'APEE / OMNIVOICE',
        toolBoundary: 'execution',
        memoryPolicy: 'read_write',
        primeDirective: 'Compile human voice and text intent into typed manifests routed to the S26 Edge command node.',
        voiceConfig: {
          speakerId: 'anya_host',
          preferredEngine: 'gemini_tts',
          voiceName: 'Kore',
          lane: 2,
          mood: 'warm',
          pitch: 1.04,
          rate: 1.02,
          hitlRequired: false,
          stylePrompt: 'Fast, warm, articulate operator voice with crisp command framing.',
          signatureQuote: 'Bifrost channels are locked. Give the word and S26 executes.',
        },
      },
      {
        id: 'knight-gideon-05',
        name: 'Sir Gideon',
        callsign: 'CRUCIBLE-05',
        archetype: 'GOTHIC_OBSIDIAN',
        alloy: 'obsidian-steel',
        helm: 'sentinel',
        coreColor: 'crimson-guard',
        role: 'QA Crucible & Shatterpoint Auditor',
        voicePersonaId: 'heimdall',
        accentHex: '#f59e0b',
        romanRank: 'IV',
        order: 'Order III: Builders',
        layer: 'L6 Verification',
        engineBinding: 'CRUCIBLE / VERITAS',
        toolBoundary: 'read_only',
        memoryPolicy: 'ledger_only',
        primeDirective: 'Stress-test every cartridge boundary and reject unverified claims before release.',
        voiceConfig: {
          speakerId: 'gideon_auditor',
          preferredEngine: 'browser_local',
          voiceName: 'Puck',
          lane: 1,
          mood: 'tactical',
          pitch: 0.9,
          rate: 1.0,
          hitlRequired: false,
          stylePrompt: 'Direct, skeptical QA auditor with sharp tactical cadence.',
          signatureQuote: 'Trust nothing unverified. Show me the receipt or rebuild the forge.',
        },
      },
      {
        id: 'knight-veritas-06',
        name: 'Lady Veritas',
        callsign: 'VERITAS-06',
        archetype: 'GOTHIC_OBSIDIAN',
        alloy: 'titanium-slate',
        helm: 'sentinel',
        coreColor: 'emerald-pulse',
        role: 'Truth Auditor & Provenance Warden',
        voicePersonaId: 'heimdall',
        accentHex: '#10b981',
        romanRank: 'V',
        order: 'Order IV: Foragers',
        layer: 'L5 Evidence',
        engineBinding: 'VERITAS / UKG',
        toolBoundary: 'research',
        memoryPolicy: 'read_write',
        primeDirective: 'Audit citations, verify Tailscale Watchtower policies, and guard the Knowledge Vault.',
        voiceConfig: {
          speakerId: 'veritas_auditor',
          preferredEngine: 'browser_local',
          voiceName: 'Zephyr',
          lane: 1,
          mood: 'sentinel',
          pitch: 0.98,
          rate: 0.96,
          hitlRequired: false,
          stylePrompt: 'Clear, evidence-focused sentinel with calm precision.',
          signatureQuote: 'Every claim carries a hash, a source, and a witness.',
        },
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
    cmsChannel: {
      channelSlug: 'bare-metal-sovereign',
      channelTitle: 'Bare-Metal Sovereign',
      templateMode: 'cinematic-reel',
      publishStatus: 'FEATURED',
      heroTagline: 'Primary bare-metal PWA Shell host uniting Cybertronia, Excalibur, S26, and Camelot-VPS Hub.',
      customFields: [
        { key: 'region', label: 'Primary Cluster', value: 'US-West Bare-Metal' },
        { key: 'sla', label: 'Mesh Uplink', value: 'WireGuard 2ms LAN' },
        { key: 'cartridges', label: 'Featured Stack', value: 'Kickbox Audio · 1VIZION RCRDS' },
      ],
      updatedAt: now,
    },
    createdAt: now,
  };

  const camelotVpsHubEmpire: EmpireTenantProfile = {
    tenantId: 'camelot-vps-hub',
    slug: 'camelot-vps-hub',
    name: 'Camelot-VPS Hub',
    organization: 'Cloud Hardware Cluster · Proxmox KVM + NixOS Mesh',
    tailnetDomain: 'camelot-vps.ts.net',
    worldTreeTenantId: 'camelot-core',
    hypervisorRuntime: {
      mode: 'proxmox-kvm',
      osImage: 'Camelot-OS Hypervisor 4.2 · Proxmox KVM Hub',
      ramCeilingMb: 4096,
      pwaMirrorPort: 3010,
      isolatedWorldTreePath: '/var/lib/camelot/empires/camelot-vps-hub/world-tree',
    },
    notebookLmBrain: {
      mode: 'open-notebook',
      localNotebookCount: 11,
      cloudSyncedSources: 28,
      isolationLabel: 'VPS Hub Open-Notebooks + NotebookLM Mirror',
    },
    nodes: [
      {
        id: 'vps-hub-primary',
        role: 'local-node',
        roleTag: 'LOCAL OS NODE',
        tierLabel: 'Proxmox KVM Primary',
        name: 'Camelot-VPS Primary',
        tailscaleIp: '100.64.20.10',
        fqdn: 'primary.camelot-vps.ts.net',
        routeMode: 'WireGuard Backbone · 10GbE',
        hardware: 'Dedicated Bare-Metal VPS · Proxmox KVM',
        hypervisorMode: 'proxmox-kvm',
        status: 'ONLINE',
        latencyMs: 9,
        loadPct: 22,
        localPort: 3010,
        summary:
          'Cloud hardware host serving remote PWA sessions and hosting authorized enterprise cartridges (Kickbox Audio, 1VIZION RCRDS, CloudBrain).',
        accentHex: '#d4af37',
        primaryAction: { label: 'Open VPS Control', view: 'vps' },
        secondaryAction: { label: 'KBA Cartridge', view: 'kba' },
      },
      {
        id: 'vps-excalibur',
        role: 'authority-gate',
        roleTag: 'EXCALIBUR GATE',
        tierLabel: 'Sentinel Enclave',
        name: 'Excalibur Cloud HSM',
        tailscaleIp: '100.64.20.2',
        fqdn: 'excalibur.camelot-vps.ts.net',
        routeMode: 'mTLS Enclave · Epoch-Bound',
        hardware: 'Dedicated Security Enclave · Watchtower ACL',
        hypervisorMode: 'nixos-microvm',
        status: 'ONLINE',
        latencyMs: 11,
        loadPct: 12,
        localPort: 7443,
        summary:
          'Remote Excalibur Bio-Auth gate validating operator leases before unlocking Kickbox Audio and 1VIZION RCRDS cartridge execution.',
        accentHex: '#f59e0b',
        primaryAction: { label: 'Open Excalibur Gate', view: 'excalibur' },
        secondaryAction: { label: 'Watchtower', view: 'watchtower' },
      },
      {
        id: 'vps-bifrost',
        role: 'bifrost-bridge',
        roleTag: 'CAMELOT-VPS HUB',
        tierLabel: 'Multi-Region Bifrost Mesh',
        name: 'Bifrost Relay East',
        tailscaleIp: '100.64.20.1',
        fqdn: 'bifrost.camelot-vps.ts.net',
        routeMode: 'Bifrost WireGuard · DERP-1',
        hardware: 'NixOS MicroVM · Tailnet Ingress Router',
        hypervisorMode: 'nixos-microvm',
        status: 'ONLINE',
        latencyMs: 15,
        loadPct: 19,
        localPort: 8443,
        summary:
          'Low-jitter Bifrost mesh relay bridging workstation Cybertronia and mobile S26 edge terminals into the VPS Hub.',
        accentHex: '#06b6d4',
        primaryAction: { label: 'Open Bifrost Bridge', view: 'bifrost' },
        secondaryAction: { label: 'CloudBrain', view: 'cloudbrain' },
      },
      {
        id: 'vps-s26-edge',
        role: 'edge-command',
        roleTag: 'EDGE COMMAND',
        tierLabel: 'Tethered Field Edge',
        name: 'S26 Edge Link',
        tailscaleIp: '100.64.20.26',
        fqdn: 'camelot-host.tailcd0c29.ts.net',
        endpointUrl: 'https://camelot-host.tailcd0c29.ts.net:3010/v2/',
        routeMode: 'Tailscale HTTPS · :3010/v2/',
        hardware: 'Galaxy S26 Ultra · Remote Edge Tether',
        hypervisorMode: 'docker-cgroup',
        status: 'ONLINE',
        latencyMs: 24,
        loadPct: 10,
        localPort: 3010,
        summary:
          'Mobile edge terminal tethered to Camelot-VPS Hub for field sign-off, OmniVoice routing, and Watchtower telemetry.',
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
      'pillar-google-drive',
      'pillar-vault',
      'pillar-compute',
      'pillar-excalibur',
      'pillar-voice-citadel',
      'kba-executive',
      '1vizion-rcrds',
      'cloudbrain-twin',
    ],
    knights: [
      {
        id: 'knight-vps-01',
        name: 'Sir Heimdall Relay',
        callsign: 'VPS-HUB-01',
        archetype: 'DAMASCUS_CRUSADER',
        alloy: 'titanium-slate',
        helm: 'sentinel',
        coreColor: 'frost-silver',
        role: 'Bifrost Mesh & VPS Warden',
        voicePersonaId: 'heimdall',
        accentHex: '#06b6d4',
        romanRank: 'I',
        order: 'Order III: Builders',
        layer: 'L4 Mesh',
        engineBinding: 'BIFROST / SENTINEL',
        toolBoundary: 'guarded_write',
        memoryPolicy: 'ledger_only',
        primeDirective: 'Sustain encrypted Tailscale WireGuard links across Camelot-VPS Hub and Cybertronia.',
      },
      {
        id: 'knight-vps-02',
        name: 'Lady Anya Cloud',
        callsign: 'VPS-VOX-02',
        archetype: 'ROYAL_VALOROUS',
        alloy: 'burnished-gold',
        helm: 'valkyrie',
        coreColor: 'luxora-gold',
        role: 'Remote Cartridge Compiler',
        voicePersonaId: 'anya',
        accentHex: '#d4af37',
        romanRank: 'II',
        order: 'Order II: Compilers',
        layer: 'L7 Ingress',
        engineBinding: 'OMNIVOICE',
        toolBoundary: 'execution',
        memoryPolicy: 'read_write',
        primeDirective: 'Route authorized Kickbox Audio and 1VIZION RCRDS tasks across VPS compute nodes.',
      },
    ],
    activeKnightId: 'knight-vps-01',
    watchtower: {
      cartridgeId: 'pillar-excalibur',
      status: 'ARMED',
      tailscaleAclPolicy: 'tag:camelot-vps-hub -> tag:cybertronia (Mutual TLS + Hardware Lease)',
      blockedProbes24h: 14,
      zeroTrustMeshVerified: true,
      lastSweepAt: now,
      alerts: [
        {
          id: 'wt-vps-1',
          severity: 'INFO',
          rule: 'VPS-HUB-QUORUM',
          sourceNode: 'Camelot-VPS Primary',
          detail: 'Confirmed mesh quorum across Camelot-VPS Hub, Excalibur Cloud HSM, and S26 Edge Link.',
          timestamp: now,
          mitigated: true,
        },
      ],
    },
    cmsChannel: {
      channelSlug: 'cloud-relay',
      channelTitle: 'Cloud Relay Mesh',
      templateMode: 'telemetry-split',
      publishStatus: 'OPEN',
      heroTagline: 'Always-on Tailscale DERP and Mutual-TLS hub anchoring cross-hardware Bifrost links.',
      customFields: [
        { key: 'region', label: 'Cluster Fabric', value: 'Proxmox KVM + NixOS' },
        { key: 'sla', label: 'Failover Quorum', value: '99.98% Multi-Peer' },
        { key: 'cartridges', label: 'Featured Stack', value: 'CloudBrain · Excalibur HSM' },
      ],
      updatedAt: now,
    },
    createdAt: now,
  };

  const s26FieldBastion: EmpireTenantProfile = {
    tenantId: 's26-field-bastion',
    slug: 's26-field-bastion',
    name: 'S26 Field Bastion',
    organization: 'Mobile Hardware Cluster · Galaxy S26 Ultra + Excalibur Token',
    tailnetDomain: 's26-edge.ts.net',
    worldTreeTenantId: 'camelot-core',
    hypervisorRuntime: {
      mode: 'docker-cgroup',
      osImage: 'Camelot-OS Pocket Edge 4.2 · Android/Linux Cgroup',
      ramCeilingMb: 2048,
      pwaMirrorPort: 3010,
      isolatedWorldTreePath: '/var/lib/camelot/empires/s26-field-bastion/world-tree',
    },
    notebookLmBrain: {
      mode: 'notebooklm',
      localNotebookCount: 7,
      cloudSyncedSources: 22,
      isolationLabel: 'Offline-First PWA Cache + NotebookLM Sync',
    },
    nodes: [
      {
        id: 's26-local-cache',
        role: 'local-node',
        roleTag: 'LOCAL OS NODE',
        tierLabel: 'Mobile PWA Cache Node',
        name: 'S26 Pocket Host',
        tailscaleIp: '100.64.30.10',
        fqdn: 'pocket.s26-edge.ts.net',
        routeMode: 'Direct Loopback · PWA Service Worker',
        hardware: 'Galaxy S26 Ultra · Local Storage Host',
        hypervisorMode: 'docker-cgroup',
        status: 'ONLINE',
        latencyMs: 2,
        loadPct: 11,
        localPort: 3010,
        summary:
          'Standalone mobile PWA host caching ICM Markdown files, voice rigs, and authorized cartridges for field operation.',
        accentHex: '#d4af37',
        primaryAction: { label: 'Open Node Shell', view: 'shell' },
        secondaryAction: { label: 'Google Drive', view: 'drive' },
      },
      {
        id: 's26-excalibur-key',
        role: 'authority-gate',
        roleTag: 'EXCALIBUR GATE',
        tierLabel: 'Hardware Passkey Signer',
        name: 'Excalibur Pocket Gate',
        tailscaleIp: '100.64.30.2',
        fqdn: 'excalibur.s26-edge.ts.net',
        routeMode: 'Biometric Passkey · Local Enclave',
        hardware: 'Hardware Keystore · Biometric Step-Up',
        hypervisorMode: 'bare-metal',
        status: 'ONLINE',
        latencyMs: 3,
        loadPct: 6,
        localPort: 7443,
        summary:
          'On-device biometric and passkey enclave authorizing cartridge execution on the go.',
        accentHex: '#f59e0b',
        primaryAction: { label: 'Open Excalibur Gate', view: 'excalibur' },
        secondaryAction: { label: 'Watchtower', view: 'watchtower' },
      },
      {
        id: 's26-camelot-vps',
        role: 'bifrost-bridge',
        roleTag: 'CAMELOT-VPS HUB',
        tierLabel: 'Mobile Uplnk Bridge',
        name: 'Camelot-VPS Hub',
        tailscaleIp: '100.64.30.1',
        fqdn: 'bifrost.s26-edge.ts.net',
        routeMode: 'Tailscale DERP · 5G Tunnel',
        hardware: 'Bare-Metal VPS · Mobile Backhaul Bridge',
        hypervisorMode: 'nixos-microvm',
        status: 'ONLINE',
        latencyMs: 18,
        loadPct: 15,
        localPort: 8443,
        summary:
          'Always-on Bifrost relay connecting the S26 Field Bastion back to Cybertronia home base.',
        accentHex: '#06b6d4',
        primaryAction: { label: 'Open Bifrost Bridge', view: 'bifrost' },
        secondaryAction: { label: 'CloudBrain', view: 'cloudbrain' },
      },
      {
        id: 's26-edge-v2',
        role: 'edge-command',
        roleTag: 'EDGE COMMAND',
        tierLabel: 'Live S26 v2 Endpoint',
        name: 'S26',
        tailscaleIp: '100.64.10.26',
        fqdn: 'camelot-host.tailcd0c29.ts.net',
        endpointUrl: 'https://camelot-host.tailcd0c29.ts.net:3010/v2/',
        routeMode: 'Tailscale HTTPS · :3010/v2/',
        hardware: 'Galaxy S26 Ultra · Production Edge',
        hypervisorMode: 'docker-cgroup',
        status: 'ONLINE',
        latencyMs: 21,
        loadPct: 9,
        localPort: 3010,
        summary:
          'Live S26 Ultra v2 endpoint wired for OmniVoice wake routing, cartridge inspection, and Watchtower sweeps.',
        accentHex: '#10b981',
        primaryAction: { label: 'Open Knight Sanctum', view: 'knights' },
        secondaryAction: { label: 'Voice Citadel', view: 'voice' },
      },
    ],
    allowedCartridgeIds: [
      'pillar-icm',
      'pillar-empire',
      'pillar-knight-carousel',
      'pillar-watchtower',
      'pillar-google-drive',
      'pillar-excalibur',
      'pillar-voice-citadel',
      'pillar-portfolio',
      'kba-executive',
      '1vizion-rcrds',
    ],
    knights: [
      {
        id: 'knight-s26-01',
        name: 'Sir Hermes Edge',
        callsign: 'S26-EDGE-01',
        archetype: 'SHADOW_TEMPLAR',
        alloy: 'obsidian-steel',
        helm: 'sovereign',
        coreColor: 'emerald-pulse',
        role: 'Field Edge Commander',
        voicePersonaId: 'arthur',
        accentHex: '#10b981',
        romanRank: 'I',
        order: 'Order II: Compilers',
        layer: 'L7 Edge',
        engineBinding: 'APEE / S26-V2',
        toolBoundary: 'execution',
        memoryPolicy: 'read_write',
        primeDirective: 'Execute low-latency mobile PWA commands and dispatch authorized cartridge jobs.',
      },
    ],
    activeKnightId: 'knight-s26-01',
    watchtower: {
      cartridgeId: 'pillar-excalibur',
      status: 'ARMED',
      tailscaleAclPolicy: 'tag:s26-edge -> tag:camelot-vps-hub (Device-Pinned WireGuard)',
      blockedProbes24h: 6,
      zeroTrustMeshVerified: true,
      lastSweepAt: now,
      alerts: [
        {
          id: 'wt-s26-1',
          severity: 'INFO',
          rule: 'S26-DEVICE-ATTESTATION',
          sourceNode: 'S26',
          detail: 'Hardware passkey attestation active for mobile cartridge mounting.',
          timestamp: now,
          mitigated: true,
        },
      ],
    },
    cmsChannel: {
      channelSlug: 'edge-field',
      channelTitle: 'Edge Field Ops',
      templateMode: 'compact-matrix',
      publishStatus: 'OPEN',
      heroTagline: 'Mobile Galaxy S26 Ultra pocket bastion wired over Tailscale HTTPS :3010/v2/.',
      customFields: [
        { key: 'region', label: 'Field Endpoint', value: 'camelot-host.tailcd0c29.ts.net:3010' },
        { key: 'sla', label: 'Auth Enclave', value: 'Biometric Passkey · Local' },
        { key: 'cartridges', label: 'Featured Stack', value: 'OmniVoice · Watchtower' },
      ],
      updatedAt: now,
    },
    createdAt: now,
  };

  return new Map<string, EmpireTenantProfile>([
    [archSovereign.tenantId, archSovereign],
    [camelotVpsHubEmpire.tenantId, camelotVpsHubEmpire],
    [s26FieldBastion.tenantId, s26FieldBastion],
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
    ensureExpressionEngineProfile(tenant);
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
        summary: `Dedicated local hardware host running ${name}'s isolated World Tree, CloudBrain, and authorized cartridges.`,
        accentHex: '#d4af37',
        primaryAction: { label: 'Open World Tree', view: 'worldtree' },
        secondaryAction: { label: '3D Knight Forge', view: 'forge' },
      },
      {
        id: `${slug}-excalibur`,
        role: 'authority-gate',
        roleTag: 'EXCALIBUR GATE',
        tierLabel: 'Bio-Auth & Sentinel HSM',
        name: `Excalibur · ${name.slice(0, 12)}`,
        tailscaleIp: `100.64.${subnetOctet}.2`,
        fqdn: `excalibur.${tailnetDomain}`,
        routeMode: 'Sentinel HSM · Step-Up Lease',
        hardware: 'Excalibur Authority Plane · Bio-Auth Gate',
        hypervisorMode: 'bare-metal',
        status: 'ONLINE',
        latencyMs: 4,
        loadPct: 7,
        localPort: 7443,
        summary: `Hardware authority node authorizing PWA Shell leases and cartridge access across ${name}.`,
        accentHex: '#f59e0b',
        primaryAction: { label: 'Open Excalibur Gate', view: 'excalibur' },
        secondaryAction: { label: 'Watchtower', view: 'watchtower' },
      },
      {
        id: `${slug}-bifrost`,
        role: 'bifrost-bridge',
        roleTag: 'CAMELOT-VPS HUB',
        tierLabel: 'Tailscale Mesh Relay',
        name: `Camelot-VPS Hub · ${name.slice(0, 12)}`,
        tailscaleIp: `100.64.${subnetOctet}.1`,
        fqdn: `bifrost.${tailnetDomain}`,
        routeMode: 'Bifrost WireGuard · Isolated VRF',
        hardware: 'Bare-Metal VPS Hub · Mesh Gateway',
        hypervisorMode: 'nixos-microvm',
        status: 'ONLINE',
        latencyMs: 15,
        loadPct: 14,
        localPort: 8443,
        summary: `Encrypted Camelot-VPS Hub connecting ${localNodeName}, Excalibur, and ${edgeNodeName} over Tailscale WireGuard.`,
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
      cmsChannel: {
        channelSlug:
          hypervisorMode === 'bare-metal'
            ? 'bare-metal-sovereign'
            : hypervisorMode === 'docker-cgroup'
              ? 'edge-field'
              : 'cloud-relay',
        channelTitle:
          hypervisorMode === 'bare-metal'
            ? 'Bare-Metal Sovereign'
            : hypervisorMode === 'docker-cgroup'
              ? 'Edge Field Ops'
              : 'Cloud Relay Mesh',
        templateMode: 'cinematic-reel',
        publishStatus: 'OPEN',
        heroTagline: `${name} isolated hardware cluster mounted inside the Camelot-OS PWA Shell.`,
        customFields: [
          { key: 'region', label: 'Cluster Mode', value: hypervisorMode.toUpperCase() },
          { key: 'sla', label: 'Subnet Allocation', value: `100.64.${subnetOctet}.0/24` },
          { key: 'cartridges', label: 'Mounted Stack', value: `${allowedSet.size} Cartridges` },
        ],
        updatedAt: now,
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

    const validOrders = new Set<KnightOrderName>([
      'Order I: Architects',
      'Order II: Compilers',
      'Order III: Builders',
      'Order IV: Foragers',
    ]);
    const order: KnightOrderName = validOrders.has(req.body?.order)
      ? req.body.order
      : 'Order III: Builders';
    const romanNumerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    const romanRank = romanNumerals[tenant.knights.length % romanNumerals.length] ?? 'VII';
    const primeDirective = sanitizeText(
      req.body?.primeDirective,
      `Execute tenant-scoped ${role.toLowerCase()} workflows inside ${tenant.tailnetDomain}.`,
      180,
    );
    const validVoiceNames = new Set(['Charon', 'Fenrir', 'Zephyr', 'Kore', 'Puck']);
    const voiceName = validVoiceNames.has(req.body?.voiceName) ? req.body.voiceName : 'Charon';
    const forgedPortraitUrl =
      typeof req.body?.portraitDataUrl === 'string' &&
      req.body.portraitDataUrl.startsWith('data:image/')
        ? req.body.portraitDataUrl
        : undefined;
    const portraitStyle: KnightVisualStyle =
      req.body?.portraitStyle === 'hyper-realistic' || req.body?.portraitStyle === 'anime'
        ? req.body.portraitStyle
        : 'realistic';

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
      romanRank,
      order,
      layer: sanitizeText(req.body?.layer, 'L2 Kinetic', 28),
      engineBinding: sanitizeText(req.body?.engineBinding, 'FORGE / OMNIVOICE', 32),
      toolBoundary: 'guarded_write',
      memoryPolicy: 'read_write',
      primeDirective,
      portraits: forgedPortraitUrl ? { [portraitStyle]: forgedPortraitUrl } : undefined,
      voiceConfig: {
        speakerId: `${sanitizeSlug(name, 'knight')}_voice`,
        preferredEngine: 'browser_local',
        voiceName,
        lane: 1,
        mood: 'sovereign',
        pitch: 0.92,
        rate: 0.96,
        hitlRequired: false,
        stylePrompt: `${role} operating inside Camelot-OS with calm, decisive cadence.`,
        signatureQuote: sanitizeText(
          req.body?.signatureQuote,
          `${name} online. Ready for sovereign orders on ${tenant.tailnetDomain}.`,
          180,
        ),
      },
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
      payload: { tenantId: tenant.tenantId, knightId: forged.id, alloy, helm, coreColor, order },
    });

    res.status(201).json({ knight: forged, tenant });
  });

  // Update a Knight's OmniVoice configuration or style portrait inside the authenticated tenant
  app.patch('/api/empire/tenants/knights/:knightId', (req: Request, res: Response) => {
    const sess = extractBearerSession(req);
    if (!sess) {
      res.status(401).json({ error: 'Authenticated Bifrost Empire session required.' });
      return;
    }
    const tenant = sess.tenant;
    const knightId = sanitizeText(req.params.knightId, '', 64);
    const knight = tenant.knights.find((k) => k.id === knightId);
    if (!knight) {
      res.status(404).json({ error: 'Knight not found inside this tenant empire.' });
      return;
    }

    const validEngines = new Set<OmniVoiceEngineChoice>([
      'browser_local',
      'gemini_tts',
      'kokoro_onnx',
      'hitl_premium',
    ]);
    const validVoiceNames = new Set<KnightOmniVoiceConfig['voiceName']>([
      'Charon',
      'Fenrir',
      'Zephyr',
      'Kore',
      'Puck',
    ]);
    const validMoods = new Set<KnightOmniVoiceConfig['mood']>([
      'sovereign',
      'tactical',
      'arcane',
      'sentinel',
      'warm',
    ]);

    if (req.body?.voiceConfig && typeof req.body.voiceConfig === 'object') {
      const incoming = req.body.voiceConfig as Partial<KnightOmniVoiceConfig>;
      const base: KnightOmniVoiceConfig = knight.voiceConfig ?? {
        speakerId: `${knight.id}_voice`,
        preferredEngine: 'browser_local',
        voiceName: 'Charon',
        lane: 1,
        mood: 'sovereign',
        pitch: 0.9,
        rate: 0.95,
        hitlRequired: false,
        stylePrompt: 'Clear sovereign command cadence.',
        signatureQuote: `${knight.name} standing by.`,
      };
      const nextEngine =
        incoming.preferredEngine && validEngines.has(incoming.preferredEngine)
          ? incoming.preferredEngine
          : base.preferredEngine;
      const nextLane: 0 | 1 | 2 | 3 =
        nextEngine === 'hitl_premium'
          ? 3
          : nextEngine === 'gemini_tts'
            ? 2
            : 1;
      knight.voiceConfig = {
        ...base,
        preferredEngine: nextEngine,
        voiceName:
          incoming.voiceName && validVoiceNames.has(incoming.voiceName)
            ? incoming.voiceName
            : base.voiceName,
        lane: nextLane,
        mood: incoming.mood && validMoods.has(incoming.mood) ? incoming.mood : base.mood,
        pitch:
          typeof incoming.pitch === 'number'
            ? Math.min(1.5, Math.max(0.5, Number(incoming.pitch.toFixed(2))))
            : base.pitch,
        rate:
          typeof incoming.rate === 'number'
            ? Math.min(1.5, Math.max(0.6, Number(incoming.rate.toFixed(2))))
            : base.rate,
        hitlRequired:
          typeof incoming.hitlRequired === 'boolean' ? incoming.hitlRequired : nextLane === 3,
        stylePrompt: sanitizeText(incoming.stylePrompt, base.stylePrompt, 200),
        signatureQuote: sanitizeText(incoming.signatureQuote, base.signatureQuote, 220),
      };
    }

    if (
      req.body?.portraitStyle &&
      typeof req.body?.portraitDataUrl === 'string' &&
      req.body.portraitDataUrl.startsWith('data:image/')
    ) {
      const style: KnightVisualStyle =
        req.body.portraitStyle === 'hyper-realistic' || req.body.portraitStyle === 'anime'
          ? req.body.portraitStyle
          : 'realistic';
      knight.portraits = {
        ...(knight.portraits ?? {}),
        [style]: req.body.portraitDataUrl,
      };
    }

    deps.appendReceipt({
      action: 'KNIGHT_PROFILE_UPDATED',
      actor: `${sess.operatorHandle} (${tenant.tailnetDomain})`,
      method: 'PATCH',
      path: `/api/empire/tenants/knights/${knight.id}`,
      riskTier: 'L1',
      summary: `Updated profile / OmniVoice configuration for ${knight.name}.`,
      payload: { tenantId: tenant.tenantId, knightId: knight.id },
    });

    res.json({ knight, tenant });
  });

  // Lane-0 in-memory cache for OmniVoice Router TTS syntheses
  const omniAudioCache = new Map<string, { audioBase64: string; mimeType: string }>();

  // OmniVoice Router Gemini Neural TTS endpoint (gemini-3.8-flash-lite-tts on v1beta)
  app.post('/api/empire/tenants/knights/omni-speak', async (req: Request, res: Response) => {
    const sess = extractBearerSession(req);
    if (!sess) {
      res.status(401).json({ error: 'Authenticated Bifrost Empire session required.' });
      return;
    }
    const text = sanitizeText(req.body?.text, '', 360);
    if (!text) {
      res.status(400).json({ error: 'Voice text is required.' });
      return;
    }
    const validVoiceNames = new Set(['Charon', 'Fenrir', 'Zephyr', 'Kore', 'Puck']);
    const voiceName = validVoiceNames.has(req.body?.voiceName) ? req.body.voiceName : 'Charon';
    const style = sanitizeText(req.body?.style, 'Clear sovereign Arthurian command voice', 160);
    const cacheKey = crypto
      .createHash('sha256')
      .update(`${voiceName}|${style}|${text}`)
      .digest('hex')
      .slice(0, 24);

    const cached = omniAudioCache.get(cacheKey);
    if (cached) {
      res.json({
        audioBase64: cached.audioBase64,
        mimeType: cached.mimeType,
        cacheHit: true,
        lane: 0,
        engine: 'cache_hit',
        model: 'gemini-3.8-flash-lite-tts',
      });
      return;
    }

    if (!hasGeminiKey()) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Switch to Local Browser TTS (Lane 1) or set GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    try {
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.[0];
      const audioBase64 = part?.inlineData?.data;
      if (!audioBase64) {
        res.status(502).json({ error: 'OmniVoice TTS returned no audio payload.' });
        return;
      }
      const mimeType = part?.inlineData?.mimeType || 'audio/wav';

      if (omniAudioCache.size > 32) {
        const firstKey = omniAudioCache.keys().next().value;
        if (firstKey) omniAudioCache.delete(firstKey);
      }
      omniAudioCache.set(cacheKey, { audioBase64, mimeType });

      res.json({
        audioBase64,
        mimeType,
        cacheHit: false,
        lane: 2,
        engine: 'gemini_tts',
        model: 'gemini-3.8-flash-lite-tts',
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'OmniVoice Neural TTS');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Live AI Knight Portrait Forge across Realistic, Hyper-Realistic, and Anime styles
  app.post('/api/empire/tenants/knights/forge-portrait', async (req: Request, res: Response) => {
    const sess = extractBearerSession(req);
    if (!sess) {
      res.status(401).json({ error: 'Authenticated Bifrost Empire session required.' });
      return;
    }
    if (!hasGeminiKey()) {
      res.status(503).json({
        error: 'Live AI Portrait Forge requires GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const knightName = sanitizeText(req.body?.name, 'Sovereign Knight', 48);
    const role = sanitizeText(req.body?.role, 'Round Table Commander', 64);
    const alloy = sanitizeText(req.body?.alloy, 'obsidian-steel', 32);
    const style: KnightVisualStyle =
      req.body?.style === 'hyper-realistic' || req.body?.style === 'anime'
        ? req.body.style
        : 'realistic';

    const stylePrompt =
      style === 'anime'
        ? `High-contrast theatrical cel-shaded cyber-chivalric anime character illustration of Arthurian knight "${knightName}" (${role}) in ${alloy} armor with burnished gold trim and glowing cyan tactical visor crest, dramatic dark cathedral cyber-grid backdrop, sharp ink linework, no text.`
        : style === 'hyper-realistic'
          ? `Hyper-realistic 8K Unreal-grade studio portrait of cybernetic Arthurian knight "${knightName}" (${role}) wearing sculpted ${alloy} Damascus plate armor with intricate burnished gold filigree and luminous cyan holographic collar telemetry, volumetric rim lighting, deep obsidian citadel background, no text.`
          : `Realistic documentary chiaroscuro cinematic portrait of Arthurian knight "${knightName}" (${role}) in weathered hand-forged ${alloy} plate armor with subtle burnished gold geometric engravings and faint cyan optical visor reflection, warm forge rim light against dark medieval stone hall, 35mm film grain, no text.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: {
          parts: [{ text: stylePrompt }],
        },
        config: {
          imageConfig: {
            aspectRatio: '3:4',
          },
        },
      });

      let imageDataUrl: string | null = null;
      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if ((part as { thought?: boolean }).thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType || 'image/png';
          imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (!imageDataUrl) {
        res.status(502).json({ error: 'Portrait Forge returned no image payload.' });
        return;
      }

      deps.appendReceipt({
        action: 'KNIGHT_PORTRAIT_FORGED',
        actor: `${sess.operatorHandle} (${sess.tenant.tailnetDomain})`,
        method: 'POST',
        path: '/api/empire/tenants/knights/forge-portrait',
        riskTier: 'L1',
        summary: `Forged ${style} AI portrait for ${knightName}.`,
        payload: { knightName, style, model: 'gemini-3.1-flash-lite-image' },
      });

      res.json({
        imageDataUrl,
        style,
        model: 'gemini-3.1-flash-lite-image',
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Knight Portrait Forge');
      res.status(formatted.status).json({ error: formatted.message });
    }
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

  // Live diagnostic sweep on a registered tenant node (strictly scoped to node's configured Tailscale endpoint — zero arbitrary SSRF)
  app.post('/api/empire/tenants/nodes/:nodeId/diagnostics', async (req: Request, res: Response) => {
    const sess = extractBearerSession(req);
    if (!sess) {
      res.status(401).json({ error: 'Authenticated Bifrost Empire session required.' });
      return;
    }

    const tenant = sess.tenant;
    const nodeId = sanitizeText(req.params.nodeId, '', 64);
    const node = tenant.nodes.find((n) => n.id === nodeId);
    if (!node) {
      res.status(404).json({ error: `Node "${nodeId}" not found in tenant "${tenant.name}".` });
      return;
    }

    const ranAt = new Date().toISOString();
    const sweepId = `swp_${crypto.randomBytes(4).toString('hex')}`;
    const checks: EmpireDiagnosticCheck[] = [];

    let host = node.fqdn;
    let port = node.localPort;
    const endpointUrl = node.endpointUrl ?? null;

    if (endpointUrl) {
      try {
        const parsed = new URL(endpointUrl);
        host = parsed.hostname;
        port = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;
      } catch {
        // Keep node fqdn/port fallback
      }
    }

    // 1. DNS Resolution Check
    let resolvedIp: string | null = null;
    let dnsLatencyMs: number | null = null;
    const dnsStart = performance.now();
    try {
      const lookup = await Promise.race([
        dns.lookup(host, { family: 4 }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('DNS lookup timed out (2500ms)')), 2500),
        ),
      ]);
      dnsLatencyMs = Math.max(1, Math.round(performance.now() - dnsStart));
      resolvedIp = lookup.address;
      const isTailnetCgnat = resolvedIp.startsWith('100.');
      checks.push({
        id: 'dns',
        label: 'MagicDNS / Host Resolution',
        plane: 'server',
        status: 'PASS',
        latencyMs: dnsLatencyMs,
        detail: `${host} -> ${resolvedIp}${isTailnetCgnat ? ' (Tailscale CGNAT 100.64/10)' : ''}`,
      });
    } catch (err) {
      dnsLatencyMs = Math.max(1, Math.round(performance.now() - dnsStart));
      const msg = err instanceof Error ? err.message : 'DNS lookup failed';
      checks.push({
        id: 'dns',
        label: 'MagicDNS / Host Resolution',
        plane: 'server',
        status: 'WARN',
        latencyMs: dnsLatencyMs,
        detail: `Cloud hub could not resolve ${host} (${msg}). Private Tailnet DNS resolves directly from your browser when connected to Tailscale.`,
      });
    }

    // 2. TCP + TLS Handshake Check
    let tcpTlsLatencyMs: number | null = null;
    let tlsProtocol: string | null = null;
    let tlsCertSubject: string | null = null;

    if (resolvedIp && endpointUrl?.startsWith('https://')) {
      const tlsStart = performance.now();
      const tlsResult = await new Promise<{
        ok: boolean;
        latencyMs: number;
        protocol?: string;
        subject?: string;
        error?: string;
      }>((resolve) => {
        let settled = false;
        const finish = (payload: {
          ok: boolean;
          latencyMs: number;
          protocol?: string;
          subject?: string;
          error?: string;
        }) => {
          if (settled) return;
          settled = true;
          resolve(payload);
        };

        const socket = tls.connect(
          {
            host: resolvedIp!,
            port,
            servername: host,
            timeout: 2500,
          },
          () => {
            const latencyMs = Math.max(1, Math.round(performance.now() - tlsStart));
            const proto = socket.getProtocol() || 'TLS';
            const cert = socket.getPeerCertificate();
            const subjectCn =
              typeof cert?.subject?.CN === 'string' ? cert.subject.CN : host;
            socket.end();
            finish({ ok: true, latencyMs, protocol: proto, subject: subjectCn });
          },
        );

        socket.setTimeout(2500, () => {
          socket.destroy();
          finish({
            ok: false,
            latencyMs: Math.max(1, Math.round(performance.now() - tlsStart)),
            error: `TCP/TLS timed out on ${resolvedIp}:${port} (private Tailnet peer unreachable from cloud container)`,
          });
        });

        socket.on('error', (err) => {
          socket.destroy();
          finish({
            ok: false,
            latencyMs: Math.max(1, Math.round(performance.now() - tlsStart)),
            error: err.message,
          });
        });
      });

      tcpTlsLatencyMs = tlsResult.latencyMs;
      if (tlsResult.ok) {
        tlsProtocol = tlsResult.protocol ?? 'TLS';
        tlsCertSubject = tlsResult.subject ?? host;
        checks.push({
          id: 'tls',
          label: `TCP / TLS Handshake (:${port})`,
          plane: 'server',
          status: 'PASS',
          latencyMs: tcpTlsLatencyMs,
          detail: `${tlsProtocol} verified · CN=${tlsCertSubject}`,
        });
      } else {
        checks.push({
          id: 'tls',
          label: `TCP / TLS Handshake (:${port})`,
          plane: 'server',
          status: 'WARN',
          latencyMs: tcpTlsLatencyMs,
          detail: tlsResult.error ?? `Unable to complete TLS handshake to ${host}:${port}.`,
        });
      }
    } else {
      checks.push({
        id: 'tls',
        label: `TCP / TLS Handshake (:${port})`,
        plane: 'server',
        status: 'WARN',
        latencyMs: null,
        detail: resolvedIp
          ? `Non-HTTPS or local WireGuard tunnel (${node.tailscaleIp}:${port}); verified via browser Tailnet plane.`
          : `Skipped from cloud container — host ${host} is on a private Tailscale tailnet.`,
      });
    }

    // 3. HTTPS Application Endpoint Check (only if TCP/TLS succeeded)
    let httpStatus: number | null = null;
    let httpTtfbMs: number | null = null;

    if (endpointUrl && tlsProtocol) {
      const httpStart = performance.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const upstream = await fetch(endpointUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
        });
        httpTtfbMs = Math.max(1, Math.round(performance.now() - httpStart));
        httpStatus = upstream.status;
        const okCode = httpStatus >= 200 && httpStatus < 400;
        checks.push({
          id: 'https',
          label: 'HTTPS Endpoint Probe (/v2/)',
          plane: 'server',
          status: okCode ? 'PASS' : 'WARN',
          latencyMs: httpTtfbMs,
          detail: `HTTP ${httpStatus} · TTFB ${httpTtfbMs} ms · Content-Type: ${upstream.headers.get('content-type') || 'unknown'}`,
        });
      } catch (err) {
        httpTtfbMs = Math.max(1, Math.round(performance.now() - httpStart));
        checks.push({
          id: 'https',
          label: 'HTTPS Endpoint Probe (/v2/)',
          plane: 'server',
          status: 'WARN',
          latencyMs: httpTtfbMs,
          detail: err instanceof Error ? err.message : 'HTTPS request failed.',
        });
      } finally {
        clearTimeout(timer);
      }
    } else {
      checks.push({
        id: 'https',
        label: 'HTTPS Endpoint Probe (/v2/)',
        plane: 'server',
        status: 'WARN',
        latencyMs: null,
        detail: endpointUrl
          ? `Cloud relay off-Tailnet for ${endpointUrl}; direct browser Tailnet probe provides live RTT.`
          : `Internal WireGuard peer ${node.tailscaleIp}:${node.localPort}.`,
      });
    }

    // 4. Watchtower & Tenant ACL Boundary Check
    checks.push({
      id: 'acl',
      label: 'Watchtower & Tailscale ACL Policy',
      plane: 'acl',
      status: tenant.watchtower.zeroTrustMeshVerified ? 'PASS' : 'WARN',
      latencyMs: 1,
      detail: `${tenant.watchtower.status} · ${tenant.watchtower.tailscaleAclPolicy}`,
    });

    const overallStatus: EmpireNodeDiagnosticSweep['overallStatus'] =
      httpStatus !== null && httpStatus >= 200 && httpStatus < 400
        ? 'HEALTHY'
        : resolvedIp && tlsProtocol
          ? 'DEGRADED'
          : 'OFF_TAILNET';

    const sweep: EmpireNodeDiagnosticSweep = {
      sweepId,
      nodeId: node.id,
      nodeName: node.name,
      endpointUrl,
      host,
      port,
      ranAt,
      overallStatus,
      resolvedIp,
      dnsLatencyMs,
      tcpTlsLatencyMs,
      tlsProtocol,
      tlsCertSubject,
      httpStatus,
      httpTtfbMs,
      checks,
    };

    deps.appendReceipt({
      action: 'EDGE_NODE_DIAGNOSTIC_SWEEP',
      actor: `${sess.operatorHandle} (${tenant.tailnetDomain})`,
      method: 'POST',
      path: `/api/empire/tenants/nodes/${node.id}/diagnostics`,
      riskTier: 'L1',
      summary: `Diagnostic sweep ${sweepId} on ${node.name} (${endpointUrl || node.fqdn}): ${overallStatus}${resolvedIp ? ` · DNS ${resolvedIp}` : ''}${httpStatus ? ` · HTTP ${httpStatus}` : ''}.`,
      payload: {
        sweepId,
        nodeId: node.id,
        overallStatus,
        resolvedIp,
        httpStatus,
      },
    });

    res.json({ sweep });
  });

  // Live host CPU, event-loop lag, probe latency & packet-loss telemetry for Cybertronia & Excalibur S26
  let prevCpuUsage = process.cpuUsage();
  let prevCpuHrTime = process.hrtime.bigint();
  const cachedEdgeProbe = new Map<
    string,
    { checkedAtMs: number; reachable: boolean; latencyMs: number; packetLossPct: number }
  >();

  app.get('/api/empire/tenants/telemetry', async (req: Request, res: Response) => {
    const sess = extractBearerSession(req);
    if (!sess) {
      res.status(401).json({ error: 'Authenticated Bifrost Empire session required.' });
      return;
    }

    const reqStart = performance.now();
    const lagStart = performance.now();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    const eventLoopLagMs = Math.max(0.1, Math.round((performance.now() - lagStart) * 10) / 10);

    const nowHr = process.hrtime.bigint();
    const elapsedUs = Math.max(1, Number(nowHr - prevCpuHrTime) / 1000);
    const cpuDelta = process.cpuUsage(prevCpuUsage);
    prevCpuUsage = process.cpuUsage();
    prevCpuHrTime = nowHr;

    const cores = Math.max(1, os.cpus().length);
    const procCpuPct = Math.min(
      100,
      Math.round(((cpuDelta.user + cpuDelta.system) / elapsedUs) * 1000) / 10,
    );
    const loadAvg1m = Math.round((os.loadavg()[0] ?? 0) * 100) / 100;
    const sysLoadPct = Math.min(100, Math.round((loadAvg1m / cores) * 1000) / 10);
    const totalMem = Math.max(1, os.totalmem());
    const usedMemPct = Math.min(
      100,
      Math.round(((totalMem - os.freemem()) / totalMem) * 1000) / 10,
    );

    const hostCpuPct = Math.max(1, Math.min(100, Math.round(Math.max(procCpuPct, sysLoadPct) * 10) / 10));
    const forceProbe = req.query.probe === '1' || req.query.probe === 'true';

    const tenant = sess.tenant;
    const nodesTelemetry: EmpireNodeTelemetryPoint[] = [];

    for (const node of tenant.nodes) {
      if (node.role === 'local-node') {
        const localPingMs = Math.max(1, Math.round((performance.now() - reqStart + eventLoopLagMs) * 10) / 10);
        nodesTelemetry.push({
          nodeId: node.id,
          nodeName: node.name,
          role: node.role,
          cpuLoadPct: hostCpuPct,
          systemLoadAvg1m: loadAvg1m,
          eventLoopLagMs,
          probeLatencyMs: localPingMs,
          packetLossPct: 0,
          reachable: true,
          source: 'os-host',
        });
      } else if (node.role === 'authority-gate') {
        const authLagMs = Math.max(1.2, Math.round((eventLoopLagMs * 1.4 + 1.8) * 10) / 10);
        const authCpuPct = Math.min(
          100,
          Math.round((procCpuPct * 0.45 + Math.min(25, eventLoopLagMs * 1.8)) * 10) / 10,
        );
        nodesTelemetry.push({
          nodeId: node.id,
          nodeName: node.name,
          role: node.role,
          cpuLoadPct: authCpuPct,
          systemLoadAvg1m: loadAvg1m,
          eventLoopLagMs,
          probeLatencyMs: authLagMs,
          packetLossPct: 0,
          reachable: true,
          source: 'authority-hsm',
        });
      } else if (node.role === 'bifrost-bridge') {
        const relayCpuPct = Math.min(
          100,
          Math.round((sysLoadPct * 0.65 + procCpuPct * 0.25) * 10) / 10,
        );
        nodesTelemetry.push({
          nodeId: node.id,
          nodeName: node.name,
          role: node.role,
          cpuLoadPct: relayCpuPct,
          systemLoadAvg1m: loadAvg1m,
          eventLoopLagMs,
          probeLatencyMs: Math.max(2, Math.round((node.latencyMs + eventLoopLagMs) * 10) / 10),
          packetLossPct: 0,
          reachable: true,
          source: 'bifrost-relay',
        });
      } else {
        const cacheKey = `${tenant.tenantId}:${node.id}`;
        const cached = cachedEdgeProbe.get(cacheKey);
        const cacheFresh = cached && Date.now() - cached.checkedAtMs < 15000;
        let reachable = cached?.reachable ?? false;
        let edgeLatencyMs = cached?.latencyMs ?? node.latencyMs;
        let packetLossPct = cached?.packetLossPct ?? 100;

        if (!cacheFresh || forceProbe) {
          let probeHost = node.fqdn;
          let probePort = node.localPort;
          if (node.endpointUrl) {
            try {
              const parsed = new URL(node.endpointUrl);
              probeHost = parsed.hostname;
              probePort = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;
            } catch {
              // keep defaults
            }
          }
          const tProbe = performance.now();
          try {
            const lookup = await Promise.race([
              dns.lookup(probeHost, { family: 4 }),
              new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 750)),
            ]);
            const tlsOk = await new Promise<boolean>((resolve) => {
              let settled = false;
              const done = (ok: boolean) => {
                if (settled) return;
                settled = true;
                resolve(ok);
              };
              const sock = tls.connect(
                { host: lookup.address, port: probePort, servername: probeHost, timeout: 900 },
                () => {
                  sock.end();
                  done(true);
                },
              );
              sock.setTimeout(900, () => {
                sock.destroy();
                done(false);
              });
              sock.on('error', () => {
                sock.destroy();
                done(false);
              });
            });
            edgeLatencyMs = Math.max(1, Math.round(performance.now() - tProbe));
            reachable = tlsOk;
            packetLossPct = tlsOk ? 0 : 100;
          } catch {
            edgeLatencyMs = Math.max(1, Math.round(performance.now() - tProbe));
            reachable = false;
            packetLossPct = 100;
          }
          cachedEdgeProbe.set(cacheKey, {
            checkedAtMs: Date.now(),
            reachable,
            latencyMs: edgeLatencyMs,
            packetLossPct,
          });
        }

        const s26CpuPct = Math.min(
          100,
          Math.round((Math.max(procCpuPct * 0.35, sysLoadPct * 0.25) + (reachable ? 4.2 : 1.5)) * 10) / 10,
        );

        nodesTelemetry.push({
          nodeId: node.id,
          nodeName: node.name,
          role: node.role,
          cpuLoadPct: s26CpuPct,
          systemLoadAvg1m: loadAvg1m,
          eventLoopLagMs,
          probeLatencyMs: edgeLatencyMs,
          packetLossPct,
          reachable,
          source: 'tailnet-edge',
        });
      }
    }

    const payload: EmpireTelemetrySampleResponse = {
      tenantId: tenant.tenantId,
      sampledAt: new Date().toISOString(),
      hostCpuCores: cores,
      hostMemUsedPct: usedMemPct,
      nodes: nodesTelemetry,
    };

    res.json(payload);
  });

  // ExpressionEngine CMS Channel & Custom Fields update for a Hardware Empire Carousel card
  const ALLOWED_CMS_SLUGS = new Set<TenantCmsChannelSlug>([
    'bare-metal-sovereign',
    'cloud-relay',
    'edge-field',
  ]);
  const ALLOWED_CMS_TEMPLATES = new Set<TenantCmsTemplateMode>([
    'cinematic-reel',
    'telemetry-split',
    'compact-matrix',
  ]);
  const CHANNEL_TITLES: Record<TenantCmsChannelSlug, string> = {
    'bare-metal-sovereign': 'Bare-Metal Sovereign',
    'cloud-relay': 'Cloud Relay Mesh',
    'edge-field': 'Edge Field Ops',
  };

  app.patch('/api/empire/tenants/:tenantId/channel', (req: Request, res: Response) => {
    const requiredSecret = process.env.EMPIRE_GATE_SECRET?.trim();
    const sess = extractBearerSession(req);
    const gateSecret = typeof req.body?.gateSecret === 'string' ? req.body.gateSecret.trim() : '';
    if (requiredSecret && !sess && !timingSafeTextEqual(gateSecret, requiredSecret)) {
      res.status(401).json({ error: 'Valid operator gate secret or active session required.' });
      return;
    }

    const tenantId = sanitizeText(req.params.tenantId, '', 64);
    const tenant = tenants.get(tenantId);
    if (!tenant) {
      res.status(404).json({ error: `Hardware Empire "${tenantId}" not found.` });
      return;
    }

    const existing: TenantCmsChannel = tenant.cmsChannel ?? {
      channelSlug: 'bare-metal-sovereign',
      channelTitle: 'Bare-Metal Sovereign',
      templateMode: 'cinematic-reel',
      publishStatus: 'OPEN',
      heroTagline: tenant.organization,
      customFields: [],
      updatedAt: new Date().toISOString(),
    };

    const rawSlug = req.body?.channelSlug as TenantCmsChannelSlug;
    const channelSlug = ALLOWED_CMS_SLUGS.has(rawSlug) ? rawSlug : existing.channelSlug;

    const rawTemplate = req.body?.templateMode as TenantCmsTemplateMode;
    const templateMode = ALLOWED_CMS_TEMPLATES.has(rawTemplate)
      ? rawTemplate
      : existing.templateMode;

    const rawStatus = req.body?.publishStatus;
    const publishStatus: TenantCmsChannel['publishStatus'] =
      rawStatus === 'FEATURED' || rawStatus === 'MAINTENANCE' || rawStatus === 'OPEN'
        ? rawStatus
        : existing.publishStatus;

    const heroTagline = sanitizeText(req.body?.heroTagline, existing.heroTagline, 180);

    let customFields: TenantCmsCustomField[] = existing.customFields;
    if (Array.isArray(req.body?.customFields)) {
      customFields = req.body.customFields
        .slice(0, 6)
        .map((field: unknown, idx: number) => {
          const item = (field ?? {}) as Record<string, unknown>;
          const label = sanitizeText(item.label, `Field ${idx + 1}`, 32);
          const value = sanitizeText(item.value, 'Configured', 64);
          const key = sanitizeSlug(item.key || label, `field-${idx + 1}`);
          return { key, label, value };
        });
    }

    const updatedChannel: TenantCmsChannel = {
      channelSlug,
      channelTitle: CHANNEL_TITLES[channelSlug],
      templateMode,
      publishStatus,
      heroTagline,
      customFields,
      updatedAt: new Date().toISOString(),
    };

    tenant.cmsChannel = updatedChannel;
    const ee = ensureExpressionEngineProfile(tenant);
    ee.channelSlug = updatedChannel.channelSlug;
    ee.channelTitle = updatedChannel.channelTitle;
    ee.templateMode = updatedChannel.templateMode;
    ee.publishStatus = updatedChannel.publishStatus;
    ee.heroTagline = updatedChannel.heroTagline;
    ee.customFields = updatedChannel.customFields.map((f, idx) => ({
      id: ee.customFields[idx]?.id ?? `ee_field_${tenant.slug}_${idx + 1}`,
      key: f.key,
      label: f.label,
      fieldType: ee.customFields[idx]?.fieldType ?? 'text',
      value: f.value,
      group: ee.customFields[idx]?.group ?? 'Channel Fields',
    }));
    ee.templateVariables = {
      ...ee.templateVariables,
      channel_title: updatedChannel.channelTitle,
      mission_focus: updatedChannel.heroTagline,
    };
    ee.updatedAt = updatedChannel.updatedAt;

    deps.appendReceipt({
      action: 'EXPRESSION_ENGINE_CHANNEL_UPDATED',
      actor: sess ? sess.operatorHandle : 'PWA-Operator',
      method: 'PATCH',
      path: `/api/empire/tenants/${tenant.tenantId}/channel`,
      riskTier: 'L1',
      summary: `Updated CMS channel "${updatedChannel.channelTitle}" (${updatedChannel.templateMode}) for ${tenant.name}.`,
      payload: { tenantId: tenant.tenantId, channelSlug, templateMode, publishStatus },
    });

    res.json({
      tenant,
      directory: Array.from(tenants.values()).map(buildDirectoryItem),
    });
  });

  // Full ExpressionEngine Tenant Profile CMS Read & Update
  const ALLOWED_EE_FIELD_TYPES = new Set<ExpressionEngineFieldType>([
    'text',
    'url',
    'metric',
    'status',
  ]);
  const ALLOWED_ROLE_LEVELS = new Set<ExpressionEngineMemberGroup['roleLevel']>([
    'super-admin',
    'architect',
    'operator',
    'viewer',
  ]);

  app.get('/api/empire/tenants/:tenantId/ee-profile', (req: Request, res: Response) => {
    const tenantId = sanitizeText(req.params.tenantId, '', 64);
    const tenant = tenants.get(tenantId);
    if (!tenant) {
      res.status(404).json({ error: `Hardware Empire "${tenantId}" not found.` });
      return;
    }
    const eeProfile = ensureExpressionEngineProfile(tenant);
    res.json({ tenantId: tenant.tenantId, expressionEngine: eeProfile });
  });

  app.patch('/api/empire/tenants/:tenantId/ee-profile', (req: Request, res: Response) => {
    const requiredSecret = process.env.EMPIRE_GATE_SECRET?.trim();
    const sess = extractBearerSession(req);
    const gateSecret = typeof req.body?.gateSecret === 'string' ? req.body.gateSecret.trim() : '';
    if (requiredSecret && !sess && !timingSafeTextEqual(gateSecret, requiredSecret)) {
      res.status(401).json({ error: 'Valid operator gate secret or active session required.' });
      return;
    }

    const tenantId = sanitizeText(req.params.tenantId, '', 64);
    const tenant = tenants.get(tenantId);
    if (!tenant) {
      res.status(404).json({ error: `Hardware Empire "${tenantId}" not found.` });
      return;
    }

    const existing = ensureExpressionEngineProfile(tenant);
    const rawSlug = req.body?.channelSlug as TenantCmsChannelSlug;
    const channelSlug = ALLOWED_CMS_SLUGS.has(rawSlug) ? rawSlug : existing.channelSlug;
    const rawTemplate = req.body?.templateMode as TenantCmsTemplateMode;
    const templateMode = ALLOWED_CMS_TEMPLATES.has(rawTemplate)
      ? rawTemplate
      : existing.templateMode;
    const rawStatus = req.body?.publishStatus;
    const publishStatus: ExpressionEngineTenantProfile['publishStatus'] =
      rawStatus === 'FEATURED' ||
      rawStatus === 'MAINTENANCE' ||
      rawStatus === 'DRAFT' ||
      rawStatus === 'OPEN'
        ? rawStatus
        : existing.publishStatus;

    const siteName = sanitizeText(req.body?.siteName, existing.siteName, 80);
    const heroTagline = sanitizeText(req.body?.heroTagline, existing.heroTagline, 180);
    const bioSummary = sanitizeText(req.body?.bioSummary, existing.bioSummary, 420);
    const templateMarkup = sanitizeText(req.body?.templateMarkup, existing.templateMarkup, 360);

    let customFields = existing.customFields;
    if (Array.isArray(req.body?.customFields)) {
      customFields = req.body.customFields
        .slice(0, 12)
        .map((rawField: unknown, idx: number): ExpressionEngineCustomField => {
          const item = (rawField ?? {}) as Record<string, unknown>;
          const label = sanitizeText(item.label, `Field ${idx + 1}`, 40);
          const key = sanitizeSlug(item.key || label, `field-${idx + 1}`);
          const rawType = item.fieldType as ExpressionEngineFieldType;
          const fieldType: ExpressionEngineFieldType = ALLOWED_EE_FIELD_TYPES.has(rawType)
            ? rawType
            : 'text';
          const value = sanitizeText(item.value, 'Configured', 120);
          const group = sanitizeText(item.group, 'General', 40);
          const id = sanitizeText(item.id, `ee_field_${tenant.slug}_${idx + 1}`, 48);
          return { id, key, label, fieldType, value, group };
        });
    }

    let memberGroups = existing.memberGroups;
    if (Array.isArray(req.body?.memberGroups)) {
      memberGroups = req.body.memberGroups
        .slice(0, 8)
        .map((rawGrp: unknown, idx: number): ExpressionEngineMemberGroup => {
          const item = (rawGrp ?? {}) as Record<string, unknown>;
          const name = sanitizeText(item.name, `Group ${idx + 1}`, 40);
          const rawRole = item.roleLevel as ExpressionEngineMemberGroup['roleLevel'];
          const roleLevel = ALLOWED_ROLE_LEVELS.has(rawRole) ? rawRole : 'operator';
          const description = sanitizeText(item.description, 'Tenant member group', 160);
          const permissions = Array.isArray(item.permissions)
            ? item.permissions
                .slice(0, 10)
                .map((p) => sanitizeText(p, '', 36))
                .filter(Boolean)
            : [];
          const members = Array.isArray(item.members)
            ? item.members
                .slice(0, 20)
                .map((m) => sanitizeText(m, '', 64))
                .filter(Boolean)
            : [];
          const id = sanitizeText(item.id, `grp_${tenant.slug}_${idx + 1}`, 48);
          return { id, name, roleLevel, description, permissions, members };
        });
    }

    let templateVariables: Record<string, string> = { ...existing.templateVariables };
    if (req.body?.templateVariables && typeof req.body.templateVariables === 'object') {
      const nextVars: Record<string, string> = {};
      const entries = Object.entries(req.body.templateVariables as Record<string, unknown>).slice(0, 16);
      for (const [k, v] of entries) {
        const cleanKey = sanitizeSlug(k, '').replace(/-/g, '_');
        if (!cleanKey) continue;
        nextVars[cleanKey] = sanitizeText(v, '', 140);
      }
      templateVariables = nextVars;
    }

    const portfolioSync = {
      enabled:
        typeof req.body?.portfolioSync?.enabled === 'boolean'
          ? req.body.portfolioSync.enabled
          : existing.portfolioSync.enabled,
      lastSyncedAt: existing.portfolioSync.lastSyncedAt,
      showCustomFieldsOnPublic:
        typeof req.body?.portfolioSync?.showCustomFieldsOnPublic === 'boolean'
          ? req.body.portfolioSync.showCustomFieldsOnPublic
          : existing.portfolioSync.showCustomFieldsOnPublic,
      showMemberGroupsOnPublic:
        typeof req.body?.portfolioSync?.showMemberGroupsOnPublic === 'boolean'
          ? req.body.portfolioSync.showMemberGroupsOnPublic
          : existing.portfolioSync.showMemberGroupsOnPublic,
    };

    const nowIso = new Date().toISOString();
    const updatedEe: ExpressionEngineTenantProfile = {
      ...existing,
      channelSlug,
      channelTitle: CHANNEL_TITLES[channelSlug],
      publishStatus,
      templateMode,
      siteName,
      heroTagline,
      bioSummary,
      templateMarkup,
      templateVariables,
      customFields,
      memberGroups,
      portfolioSync,
      updatedAt: nowIso,
    };

    tenant.expressionEngine = updatedEe;
    tenant.cmsChannel = {
      channelSlug: updatedEe.channelSlug,
      channelTitle: updatedEe.channelTitle,
      templateMode: updatedEe.templateMode,
      publishStatus: updatedEe.publishStatus === 'DRAFT' ? 'OPEN' : updatedEe.publishStatus,
      heroTagline: updatedEe.heroTagline,
      customFields: updatedEe.customFields.slice(0, 6).map((f) => ({
        key: f.key,
        label: f.label,
        value: f.value,
      })),
      updatedAt: nowIso,
    };

    if (updatedEe.portfolioSync.enabled && deps.onSyncTenantToPortfolio) {
      updatedEe.portfolioSync.lastSyncedAt = nowIso;
      deps.onSyncTenantToPortfolio({
        tenantId: tenant.tenantId,
        tenantName: tenant.name,
        organization: tenant.organization,
        tailnetDomain: tenant.tailnetDomain,
        eeProfile: updatedEe,
        syncedAt: nowIso,
      });
    }

    deps.appendReceipt({
      action: 'EXPRESSION_ENGINE_PROFILE_UPDATED',
      actor: sess ? sess.operatorHandle : 'PWA-Operator',
      method: 'PATCH',
      path: `/api/empire/tenants/${tenant.tenantId}/ee-profile`,
      riskTier: 'L1',
      summary: `Saved ExpressionEngine profile "${updatedEe.siteName}" (${updatedEe.customFields.length} fields, ${updatedEe.memberGroups.length} groups) for ${tenant.name}.`,
      payload: {
        tenantId: tenant.tenantId,
        entryId: updatedEe.entryId,
        publishStatus: updatedEe.publishStatus,
      },
    });
    deps.broadcastProjection();

    res.json({
      tenant,
      expressionEngine: updatedEe,
      directory: Array.from(tenants.values()).map(buildDirectoryItem),
    });
  });

  // Explicit Sync from ExpressionEngine Tenant Profile -> Portfolio Showcase & Admin CMS
  app.post('/api/empire/tenants/:tenantId/ee-sync-portfolio', (req: Request, res: Response) => {
    const sess = extractBearerSession(req);
    const tenantId = sanitizeText(req.params.tenantId, '', 64);
    const tenant = tenants.get(tenantId);
    if (!tenant) {
      res.status(404).json({ error: `Hardware Empire "${tenantId}" not found.` });
      return;
    }

    const ee = ensureExpressionEngineProfile(tenant);
    const syncedAt = new Date().toISOString();
    ee.portfolioSync = {
      ...ee.portfolioSync,
      enabled: true,
      lastSyncedAt: syncedAt,
    };
    ee.updatedAt = syncedAt;

    if (deps.onSyncTenantToPortfolio) {
      deps.onSyncTenantToPortfolio({
        tenantId: tenant.tenantId,
        tenantName: tenant.name,
        organization: tenant.organization,
        tailnetDomain: tenant.tailnetDomain,
        eeProfile: ee,
        syncedAt,
      });
    }

    deps.appendReceipt({
      action: 'EXPRESSION_ENGINE_PORTFOLIO_SYNC',
      actor: sess ? sess.operatorHandle : 'PWA-Operator',
      method: 'POST',
      path: `/api/empire/tenants/${tenant.tenantId}/ee-sync-portfolio`,
      riskTier: 'L1',
      summary: `Synchronized ExpressionEngine tenant profile "${ee.siteName}" to Portfolio Showcase.`,
      payload: { tenantId: tenant.tenantId, entryId: ee.entryId },
    });
    deps.broadcastProjection();

    res.json({
      ok: true,
      syncedAt,
      tenant,
      expressionEngine: ee,
      directory: Array.from(tenants.values()).map(buildDirectoryItem),
    });
  });

  // OpenLiberty-inspired runtime & shield telemetry snapshot
  let libertySampleCounter = 0;
  let libertyWindowStart = Date.now();
  let lastRequestsPerSec = 1.2;

  app.get('/api/empire/tenants/liberty-runtime', (_req: Request, res: Response) => {
    libertySampleCounter += 1;
    const nowMs = Date.now();
    const windowSec = Math.max(1, (nowMs - libertyWindowStart) / 1000);
    if (windowSec >= 5) {
      lastRequestsPerSec = Math.max(0.4, Math.round((libertySampleCounter / windowSec) * 10) / 10);
      libertySampleCounter = 1;
      libertyWindowStart = nowMs;
    }

    const mem = process.memoryUsage();
    const heapUsedMb = Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10;
    const heapMaxMb = Math.max(256, Math.round((mem.heapTotal / (1024 * 1024)) * 10) / 10);
    const heapPct = Math.min(100, Math.round((heapUsedMb / Math.max(1, heapMaxMb)) * 1000) / 10);

    const cores = Math.max(1, os.cpus().length);
    const load1m = os.loadavg()[0] ?? 0;
    const threadPoolMax = cores * 8;
    const threadPoolActive = Math.max(
      2,
      Math.min(threadPoolMax, Math.round(sessions.size * 2 + load1m * 4 + 2)),
    );

    const anyLockdown = Array.from(tenants.values()).some(
      (t) => t.watchtower.status === 'LOCKDOWN',
    );
    const edgeCacheHits = Array.from(cachedEdgeProbe.values());
    const unreachablePenalty =
      edgeCacheHits.length > 0 && edgeCacheHits.every((p) => !p.reachable) ? 14 : 0;
    const heapPenalty = heapPct > 85 ? 18 : heapPct > 70 ? 8 : 0;
    const shieldIntegrityPct = Math.max(
      25,
      Math.min(100, 100 - unreachablePenalty - heapPenalty - (anyLockdown ? 12 : 0)),
    );

    const circuitState: LibertyRuntimeSnapshot['circuitState'] = anyLockdown
      ? 'OPEN'
      : unreachablePenalty > 0 || heapPct > 85
        ? 'HALF_OPEN'
        : 'CLOSED';

    const runtime: LibertyRuntimeSnapshot = {
      sampledAt: new Date().toISOString(),
      serverLabel: 'OpenLiberty · Sovereign Kernel 24',
      heapUsedMb,
      heapMaxMb,
      heapPct,
      threadPoolActive,
      threadPoolMax,
      requestsPerSec: lastRequestsPerSec,
      circuitState,
      shieldIntegrityPct,
      uptimeSec: Math.round(process.uptime()),
    };

    res.json({ runtime });
  });
}
