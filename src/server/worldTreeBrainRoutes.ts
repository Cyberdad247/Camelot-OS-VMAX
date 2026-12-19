import crypto from 'crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type { Express, Request, Response } from 'express';
import { ai, formatGeminiError, hasGeminiKey, ttsAi } from './geminiClients.ts';
import type {
  CartridgeId,
  NodeRecord,
  WorldTreeCloudBrainPayload,
  WorldTreeIsolationPolicy,
  WorldTreeLevelId,
  WorldTreeLevelNode,
  WorldTreeNodeHost,
  WorldTreeNodeHostStatus,
  WorldTreeNodeSyncMode,
  WorldTreeRepoOrigin,
  WorldTreeRepository,
  WorldTreeTenant,
  WorldTreeTenantSummary,
} from '../shared/types.ts';

export interface WorldTreeReceiptInput {
  tenant: string;
  actor: string;
  action: string;
  path: string;
  status: 'SUCCESS' | 'FAILURE';
  durationMs: number;
  summary: string;
  payload?: Record<string, unknown>;
}

export interface WorldTreeBrainDeps {
  extractVerifiedLease: (req: Request) => { operator: string; leaseId: string } | null;
  getNodes: () => NodeRecord[];
  getAuthorityEpoch: () => number;
  appendReceipt: (input: WorldTreeReceiptInput) => unknown;
  broadcastProjection: (reason: string) => void;
}

const VALID_LEVELS: WorldTreeLevelId[] = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'];

function shortHash(seed: string): string {
  return crypto.createHash('sha256').update(seed).digest('hex').slice(0, 10);
}

function nowIso(): string {
  return new Date().toISOString();
}

function isPrivateIpAddress(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) {
    return true;
  }
  if (lower.startsWith('::ffff:')) {
    return isPrivateIpAddress(lower.slice(7));
  }
  const parts = lower.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only public http:// or https:// URLs are supported.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Private or loopback hostnames are not permitted.');
  }
  if (net.isIP(host) && isPrivateIpAddress(host)) {
    throw new Error('Private or loopback IP addresses are not permitted.');
  }
  try {
    const resolved = await dns.lookup(host, { all: true });
    if (resolved.some((r) => isPrivateIpAddress(r.address))) {
      throw new Error('Target URL resolves to a restricted private network address.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('restricted')) {
      throw err;
    }
  }
  return parsed;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function extractReadableMarkdownFromHtml(html: string, sourceUrl: string): { title: string; markdown: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawTitle = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : '';

  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1')
    .replace(/<\/(p|div|section|article|blockquote|tr)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const text = decodeHtmlEntities(cleaned)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 18000);

  const host = (() => {
    try {
      return new URL(sourceUrl).hostname;
    } catch {
      return 'web-source';
    }
  })();

  const finalTitle = rawTitle || `Imported Source (${host})`;
  const markdown = `# ${finalTitle}\n\n- **Origin URL**: ${sourceUrl}\n- **Captured**: ${nowIso()}\n\n---\n\n${text || '(No readable text extracted from target document.)'}`;
  return { title: finalTitle, markdown };
}

function buildTenantLevels(
  tenantSlug: string,
  tenantName: string,
  primaryNodeId: string,
  isolationPolicy: WorldTreeIsolationPolicy,
  customRepos?: Partial<Record<WorldTreeLevelId, WorldTreeRepository[]>>,
): WorldTreeLevelNode[] {
  const ts = nowIso();
  const baseCommit = (tag: string) => shortHash(`${tenantSlug}:${tag}:init`);
  const defaultSync: WorldTreeRepository['syncState'] =
    isolationPolicy === 'AIR_GAPPED' ? 'LOCAL_ONLY' : 'SYNCED';

  const defaults: Record<WorldTreeLevelId, WorldTreeRepository[]> = {
    L7: [
      {
        id: `repo-${tenantSlug}-nblm-skills`,
        slug: `${tenantSlug}/notebooklm-skills-notebook`,
        name: 'NotebookLM Skills Notebook',
        description:
          'Curated NotebookLM Skills Notebook containing Grill With Me, Apple Design HIG Craft, Camelot-OS UI Audit Baseline, and imported Drive or pasted skill cartridges.',
        origin: 'notebooklm',
        branch: 'main',
        branches: ['main', 'apple-hig', 'grill-verdicts'],
        commitHash: baseCommit('L7-skills'),
        syncState: isolationPolicy === 'AIR_GAPPED' ? 'FENCED' : 'SYNCED',
        notebookRef: `nblm://${tenantSlug}/skills-notebook`,
        updatedAt: ts,
        files: [
          {
            id: `f-${tenantSlug}-skill-grill-me`,
            path: 'skills/grill-me.md',
            title: 'Grill With Me — Adversarial Design Interview Skill',
            kind: 'notebook',
            language: 'markdown',
            sizeBytes: 1294,
            updatedAt: ts,
            content: `# Grill With Me — Adversarial Design & Architecture Interview Skill

## Prime Objective
Relentlessly interview the product owner about a feature, interface, or architectural plan until every ambiguity is resolved and a crisp, testable decision tree is reached.

## Operating Protocol
1. **Walk Every Branch**: Map the hidden decision tree—user flow, edge states, information hierarchy, security/auth posture, responsive ergonomics, and failure modes.
2. **One Sharp Question Per Turn**: Never dump a wall of 10 generic questions. Ask the single highest-leverage question that unlocks downstream decisions.
3. **Provide a Recommended Answer**: Always offer 2–3 concrete, opinionated options and explicitly mark the strongest recommendation with a concise rationale.
4. **Challenge Weak Assumptions**: If a design feels crowded, redundant, or fragile, name the exact friction point directly and ask whether to cut, merge, or elevate it.
5. **Explore the Codebase First**: Ground every question in the real live screens and constraints rather than abstract theory.
6. **Compile the Verdict**: Once branches resolve, synthesize a concise **Decision Tree Verdict** listing confirmed choices, deferred trade-offs, and exact next actions.`,
          },
          {
            id: `f-${tenantSlug}-skill-apple-design`,
            path: 'skills/apple-design.md',
            title: 'Apple Design Skill — Human Interface Guidelines Craft',
            kind: 'notebook',
            language: 'markdown',
            sizeBytes: 1580,
            updatedAt: ts,
            content: `# Apple Design Skill — Human Interface Guidelines (HIG) Craft

## Three Foundational Pillars
- **Clarity**: Text is legible at every size, icons are precise and lucid, adornments are subtle and purposeful, and visual hierarchy immediately reveals what matters most.
- **Deference**: Fluid motion and a quiet, translucent interface help people understand and interact with content without ever competing with it. Full-screen imagery and primary workflows lead; chrome steps back.
- **Depth**: Distinct translucent visual layers, hairline specular borders, and realistic motion convey spatial hierarchy and make transitions feel physically grounded.

## Dark Vibrancy & Material Craft
- **Translucent Vibrancy Surfaces**: Use rich dark frosted glass (\`backdrop-filter: saturate(180%) blur(24px)\`) paired with translucent obsidian fills (\`rgba(12, 17, 26, 0.74)\`).
- **Specular Hairline Edges**: Replace heavy solid frames with \`1px\` translucent hairlines (\`rgba(255, 255, 255, 0.10)\`) and subtle top-edge light catch (\`inset 0 1px 0 rgba(255, 255, 255, 0.09)\`).
- **Continuous Squircle Geometry**: Favor smooth continuous corner radii (\`12px–18px\` on sheets and cards, \`8px–10px\` on controls and segmented tracks) over harsh 0px boxes.
- **Single-Elevation Discipline**: Never nest bordered cards inside bordered cards; separate regions with quiet hairline dividers and generous whitespace.

## Typography, Ergonomics & Spring Motion
- **Optical Rendering**: Antialiased typography, balanced display headlines (\`text-wrap: balance\`), strict \`tabular-nums\` on every numeric metric or timestamp, and calm line-heights (\`1.55–1.65\`).
- **Segmented Controls & Touch Targets**: Minimum \`36px–44px\` interactive hit targets, clear active states, and tactile spring press (\`active:scale-[0.985]\`).
- **Spring Deceleration**: Smooth GPU-composited easing (\`cubic-bezier(0.22, 1, 0.36, 1)\`), zero jitter, and full \`prefers-reduced-motion\` compliance.`,
          },
          {
            id: `f-${tenantSlug}-skill-camelot-audit`,
            path: 'skills/camelot-ui-audit.md',
            title: 'Camelot-OS Full-Screen UI Critique Baseline',
            kind: 'notebook',
            language: 'markdown',
            sizeBytes: 1218,
            updatedAt: ts,
            content: `# Camelot-OS Full-Screen UI Critique Baseline

## Three-Stage Operator Journey
1. **Stage 1 — Sword & Stone Full-Screen Gate**:
   - Edge-to-edge full-screen cinematic canvas with 6 selectable realm backdrops, interactive hotspot triggers, CSS rune bursts, floating Username & Password Credentials Table + Operator Registry, Google Sign-In, Phone QR Face-ID, and bottom-left Gate Context HUD.
   - Approved authentication launches a 420ms portal surge into the full-screen MP4 transition video with a subtle corner Skip Intro overlay.
2. **Stage 2 — Bifrost Bridge 3D Heraldic Sigil Carousel**:
   - Full-screen empire backdrop framing 3D rotating heraldic medallions over an illuminated center pedestal, ExpressionEngine channel filters, Profile CMS drawer, and Bifrost Context Strip.
   - Locking a Tenant ID routes directly into the Camelot Castle workspace.
3. **Stage 3 — Camelot Castle Full-Screen Workspace**:
   - Edge-to-edge workspace with collapsible navigation rail, Full Screen toggle, live Sovereign Context Ribbon, 5 Camelot Pillars, and the World Tree Library + NotebookLM Skills Studio.

## Active Critique Focus Areas
- Reducing visual chrome competition around full-screen cinematic artwork (Deference).
- Replacing rigid flat dark boxes with cohesive Apple dark vibrancy, continuous radii, and hairline specular edges (Depth).
- Tightening information density and control rhythm inside floating tables, headers, and multi-pane studios (Clarity).`,
          },
        ],
      },
      {
        id: `repo-${tenantSlug}-nblm-crown`,
        slug: `${tenantSlug}/gemini-notebooklm-crown`,
        name: `${tenantName} NotebookLM Synthesis Crown`,
        description:
          'External NotebookLM study guides, audio overview dialogue scripts, and cross-repository Q&A briefings (authority: false).',
        origin: 'notebooklm',
        branch: 'main',
        branches: ['main', 'audio-overview', 'synthesis-draft'],
        commitHash: baseCommit('L7-nblm'),
        syncState: isolationPolicy === 'AIR_GAPPED' ? 'FENCED' : 'SYNCED',
        notebookRef: `nblm://${tenantSlug}/crown-synthesis`,
        updatedAt: ts,
        files: [
          {
            id: `f-${tenantSlug}-l7-1`,
            path: 'briefings/EXECUTIVE_SYNTHESIS.md',
            title: 'Executive Synthesis Blueprint',
            kind: 'notebook',
            language: 'markdown',
            sizeBytes: 642,
            updatedAt: ts,
            content: `# ${tenantName} — NotebookLM Crown Synthesis\n\n- **Tenant**: \`${tenantSlug}\`\n- **Mind 1 Role**: External synthesis, study guides, and dual-host audio briefings (\`authority: false\`).\n- **Promotion Rule**: All external claims must pass L5 Gideon digest verification before landing in Mind 2 Open-Notebooks.\n- **Primary Local Host**: \`${primaryNodeId}\``,
          },
          {
            id: `f-${tenantSlug}-l7-2`,
            path: 'audio/AUDIO_OVERVIEW_TEMPLATE.md',
            title: 'Dual-Host Audio Overview Script Format',
            kind: 'markdown',
            language: 'markdown',
            sizeBytes: 418,
            updatedAt: ts,
            content: `# Dual-Host Briefing Protocol\n\nSpeaker 1 (Merlin): Architectural synthesis and source citations.\nSpeaker 2 (Anya): Risk tiering, epoch fencing checks, and operational next steps.\n\nUse the Synthesis Workbench below to compile grounded dialogue and pipe directly to Camelot Dual-Host TTS.`,
          },
        ],
      },
    ],
    L6: [
      {
        id: `repo-${tenantSlug}-excalibur-policy`,
        slug: `${tenantSlug}/excalibur-authority-policy`,
        name: 'Excalibur Authority & Policy Manifests',
        description:
          'Sentinel capability leases, Tri-Modal Bio-Auth boundaries, and tenant Pillar Cartridge entitlement rules.',
        origin: 'local-icm',
        branch: 'main',
        branches: ['main', 'policy-hardening'],
        commitHash: baseCommit('L6-policy'),
        syncState: defaultSync,
        notebookRef: `open-nb://${tenantSlug}/sentinel-policies`,
        updatedAt: ts,
        files: [
          {
            id: `f-${tenantSlug}-l6-1`,
            path: 'manifests/TENANT_POLICY.yaml',
            title: 'Tenant Authority Policy',
            kind: 'manifest',
            language: 'yaml',
            sizeBytes: 512,
            updatedAt: ts,
            content: `tenant: ${tenantSlug}\nisolation_policy: ${isolationPolicy}\nprimary_node: ${primaryNodeId}\nstep_up_levels:\n  - L5\n  - L6\n  - L7\nrequire_lease_for_pillar_eject: true\nreceipt_algorithm: SHA-256`,
          },
        ],
      },
    ],
    L5: [
      {
        id: `repo-${tenantSlug}-gideon-evidence`,
        slug: `${tenantSlug}/gideon-evidence-quarantine`,
        name: 'Gideon Verification & NotebookLM Evidence Gate',
        description:
          'Quarantine repository for incoming NotebookLM packets awaiting digest check and epoch-fenced promotion into Open-Notebooks.',
        origin: 'notebooklm',
        branch: 'quarantine',
        branches: ['quarantine', 'verified-epoch'],
        commitHash: baseCommit('L5-gideon'),
        syncState: isolationPolicy === 'AIR_GAPPED' ? 'FENCED' : 'PENDING_PROMOTION',
        notebookRef: `nblm://${tenantSlug}/quarantine-gate`,
        updatedAt: ts,
        files: [
          {
            id: `f-${tenantSlug}-l5-1`,
            path: 'packets/EVIDENCE_CHECKLIST.md',
            title: 'Gideon Evidence Promotion Checklist',
            kind: 'markdown',
            language: 'markdown',
            sizeBytes: 478,
            updatedAt: ts,
            content: `# Gideon Evidence Gate (${tenantName})\n\n1. Verify packet Authority Epoch matches current tenant epoch.\n2. Strip prompt-injection directives from external citations.\n3. Require Excalibur Bio-Auth lease for L5 promotion into Mind 2 Open-Notebooks.\n4. Emit SHA-256 receipt bound to hosting node \`${primaryNodeId}\`.`,
          },
        ],
      },
    ],
    L4: [
      {
        id: `repo-${tenantSlug}-bifrost-mesh`,
        slug: `${tenantSlug}/bifrost-cartridge-mesh`,
        name: 'Bifrost Sync & Pillar Cartridge Mesh',
        description:
          'Cross-node local replication manifests, Twin-Brain active engine routing, and mounted Pillar Cartridge bindings.',
        origin: 'github',
        branch: 'main',
        branches: ['main', 'local-node-sync'],
        commitHash: baseCommit('L4-bifrost'),
        syncState: defaultSync,
        notebookRef: `open-nb://${tenantSlug}/bifrost-mesh`,
        updatedAt: ts,
        files: [
          {
            id: `f-${tenantSlug}-l4-1`,
            path: 'mesh/NODE_REPLICATION.json',
            title: 'Local Node Replication Contract',
            kind: 'manifest',
            language: 'json',
            sizeBytes: 392,
            updatedAt: ts,
            content: JSON.stringify(
              {
                tenant: tenantSlug,
                primaryNodeId,
                pinnedPillars: ['pillar-icm', 'pillar-excalibur'],
                localHostProtocol: 'worldtree-local/v1',
                isolationPolicy,
              },
              null,
              2,
            ),
          },
        ],
      },
    ],
    L3: [
      {
        id: `repo-${tenantSlug}-icm-sources`,
        slug: `${tenantSlug}/icm-context-shelves`,
        name: `${tenantName} ICM & Source Repositories`,
        description:
          'Layered ICM context files, AGENTS.md specifications, and indexed source documents feeding both minds.',
        origin: 'local-icm',
        branch: 'main',
        branches: ['main', 'context-staging'],
        commitHash: baseCommit('L3-icm'),
        syncState: defaultSync,
        notebookRef: `open-nb://${tenantSlug}/icm-shelves`,
        updatedAt: ts,
        files: [
          {
            id: `f-${tenantSlug}-l3-1`,
            path: 'AGENTS.md',
            title: 'Tenant AGENTS.md Routing Index',
            kind: 'markdown',
            language: 'markdown',
            sizeBytes: 530,
            updatedAt: ts,
            content: `# AGENTS.md — ${tenantName}\n\n- **Scope**: Tenant \`${tenantSlug}\` mounted on local node \`${primaryNodeId}\`.\n- **Stage 01**: Load local Open-Notebooks vault (L2) and source shelves (L3).\n- **Stage 02**: Reconcile Twin-Brain packets across L4 Bifrost Mesh.\n- **Stage 03**: Promote verified citations through L5 Gideon Gate before L7 synthesis.`,
          },
        ],
      },
    ],
    L2: [
      {
        id: `repo-${tenantSlug}-open-notebooks`,
        slug: `${tenantSlug}/open-notebooks-vault`,
        name: `${tenantName} Open-Notebooks Sovereign Brain`,
        description:
          'Mind 2 authoritative local research notebooks, WorldTree memory capsules, and offline-first notes governed by Lady Mnemosyne.',
        origin: 'open-notebook',
        branch: 'main',
        branches: ['main', 'research-notes', 'capsules'],
        commitHash: baseCommit('L2-open-nb'),
        syncState: 'LOCAL_ONLY',
        notebookRef: `open-nb://${tenantSlug}/sovereign-vault`,
        updatedAt: ts,
        files: [
          {
            id: `f-${tenantSlug}-l2-1`,
            path: 'notebooks/SOVEREIGN_MEMORY.md',
            title: 'Open-Notebooks Sovereign Memory Capsule',
            kind: 'notebook',
            language: 'markdown',
            sizeBytes: 584,
            updatedAt: ts,
            content: `# Open-Notebooks Sovereign Research Capsule\n\n- **Tenant**: \`${tenantSlug}\`\n- **Authority**: \`true\` (Primary System of Record)\n- **Local Node Persistence**: Replicated locally on \`${primaryNodeId}\` with browser offline mirror fallback.\n- **Notes**: Add research notes, architecture specs, or promoted NotebookLM citations directly into this branch.`,
          },
        ],
      },
    ],
    L1: [
      {
        id: `repo-${tenantSlug}-roots-ledger`,
        slug: `${tenantSlug}/provenance-roots-ledger`,
        name: 'Sovereign Roots & SHA-256 Receipt Chain',
        description:
          'Immutable hash-linked provenance roots, tenant genesis digests, and per-node local attestation anchors.',
        origin: 'open-notebook',
        branch: 'genesis',
        branches: ['genesis'],
        commitHash: baseCommit('L1-roots'),
        syncState: 'LOCAL_ONLY',
        notebookRef: `open-nb://${tenantSlug}/roots-ledger`,
        updatedAt: ts,
        files: [
          {
            id: `f-${tenantSlug}-l1-1`,
            path: 'ledger/GENESIS_ANCHOR.json',
            title: 'Tenant Genesis Hash Anchor',
            kind: 'receipt',
            language: 'json',
            sizeBytes: 344,
            updatedAt: ts,
            content: JSON.stringify(
              {
                schema: 'camelot-worldtree-genesis/1',
                tenant: tenantSlug,
                primaryNodeId,
                genesisHash: `sha256:${shortHash(tenantSlug + ':genesis')}`,
                createdAt: ts,
              },
              null,
              2,
            ),
          },
        ],
      },
    ],
  };

  const merged = (lvl: WorldTreeLevelId) => customRepos?.[lvl] ?? defaults[lvl];

  return [
    {
      levelId: 'L7',
      tierOrder: 7,
      name: 'Gemini NotebookLM Synthesis Crown',
      subtitle: 'Study guides, Cross-Repo Q&A, Architecture Briefs & Dual-Host Audio Overviews',
      stratum: 'Crown',
      mind: 'NotebookLM',
      guardianKnight: 'Scribe Anya',
      lockState: isolationPolicy === 'AIR_GAPPED' ? 'EXCALIBUR_SEALED' : 'OPEN',
      requiresExcaliburLease: true,
      boundCartridgeIds: ['pillar-knights', 'pillar-vault'],
      repositories: merged('L7'),
      recentEvents: [
        {
          id: `evt-${tenantSlug}-l7`,
          timestamp: ts,
          actor: 'Scribe Anya',
          action: 'CROWN_INITIALIZED',
          summary: `Bound Gemini NotebookLM synthesis crown for ${tenantName}`,
          nodeId: primaryNodeId,
        },
      ],
    },
    {
      levelId: 'L6',
      tierOrder: 6,
      name: 'Sentinel Policy & Excalibur Authority Gate',
      subtitle: 'Tenant isolation rules, level sealing, and Pillar Cartridge entitlements',
      stratum: 'Canopy',
      mind: 'Excalibur',
      guardianKnight: 'Sir Sentinel',
      lockState: 'EXCALIBUR_SEALED',
      requiresExcaliburLease: true,
      boundCartridgeIds: ['pillar-excalibur', 'excalibur-ecc'],
      repositories: merged('L6'),
      recentEvents: [
        {
          id: `evt-${tenantSlug}-l6`,
          timestamp: ts,
          actor: 'Sir Sentinel',
          action: 'POLICY_SEALED',
          summary: `Excalibur L6 authority boundary sealed for ${tenantSlug}`,
          nodeId: primaryNodeId,
        },
      ],
    },
    {
      levelId: 'L5',
      tierOrder: 5,
      name: 'Gideon Verification & NotebookLM Evidence Gate',
      subtitle: 'Quarantine external evidence, verify digests, and promote to Open-Notebooks',
      stratum: 'Canopy',
      mind: 'NotebookLM',
      guardianKnight: 'Sir Gideon',
      lockState: 'FENCED',
      requiresExcaliburLease: true,
      boundCartridgeIds: ['pillar-vault', 'cloudbrain-twin'],
      repositories: merged('L5'),
      recentEvents: [
        {
          id: `evt-${tenantSlug}-l5`,
          timestamp: ts,
          actor: 'Sir Gideon',
          action: 'EVIDENCE_FENCED',
          summary: `External NotebookLM evidence gate fenced at tenant epoch`,
          nodeId: primaryNodeId,
        },
      ],
    },
    {
      levelId: 'L4',
      tierOrder: 4,
      name: 'Bifrost Sync & Pillar Cartridge Mesh',
      subtitle: 'Cross-node local replication, active-brain toggle, and mounted Pillar slots',
      stratum: 'Trunk',
      mind: 'Twin-Bridge',
      guardianKnight: 'Sir Heimdall',
      lockState: 'OPEN',
      requiresExcaliburLease: false,
      boundCartridgeIds: ['pillar-compute', 'ecosystem-pwa'],
      repositories: merged('L4'),
      recentEvents: [
        {
          id: `evt-${tenantSlug}-l4`,
          timestamp: ts,
          actor: 'Sir Heimdall',
          action: 'MESH_BOUND',
          summary: `Synchronized local node host ${primaryNodeId} with Bifrost mesh`,
          nodeId: primaryNodeId,
        },
      ],
    },
    {
      levelId: 'L3',
      tierOrder: 3,
      name: 'Repository Sources & ICM Context Shelves',
      subtitle: 'Git repositories, branches, AGENTS.md routing, and structured source documents',
      stratum: 'Trunk',
      mind: 'Twin-Bridge',
      guardianKnight: 'Sir Codex',
      lockState: 'OPEN',
      requiresExcaliburLease: false,
      boundCartridgeIds: ['pillar-icm', 'digital-factory'],
      repositories: merged('L3'),
      recentEvents: [
        {
          id: `evt-${tenantSlug}-l3`,
          timestamp: ts,
          actor: 'Sir Codex',
          action: 'SHELVES_INDEXED',
          summary: `Indexed ICM context shelves and repository branches`,
          nodeId: primaryNodeId,
        },
      ],
    },
    {
      levelId: 'L2',
      tierOrder: 2,
      name: 'Open-Notebooks Vault & Memory Capsules',
      subtitle: 'Sovereign Mind 2 local research notebooks and offline-first memory capsules',
      stratum: 'Roots',
      mind: 'Open-Notebooks',
      guardianKnight: 'Lady Mnemosyne',
      lockState: 'OPEN',
      requiresExcaliburLease: false,
      boundCartridgeIds: ['pillar-portfolio', 'kba-executive'],
      repositories: merged('L2'),
      recentEvents: [
        {
          id: `evt-${tenantSlug}-l2`,
          timestamp: ts,
          actor: 'Lady Mnemosyne',
          action: 'VAULT_MOUNTED',
          summary: `Mounted Open-Notebooks local sovereign vault for ${tenantName}`,
          nodeId: primaryNodeId,
        },
      ],
    },
    {
      levelId: 'L1',
      tierOrder: 1,
      name: 'Sovereign Roots & Provenance Ledger',
      subtitle: 'SHA-256 receipt roots, tenant genesis anchors, and local node audit digests',
      stratum: 'Roots',
      mind: 'Open-Notebooks',
      guardianKnight: 'King Arthur',
      lockState: 'OPEN',
      requiresExcaliburLease: false,
      boundCartridgeIds: ['pillar-icm', '1vizion-rcrds'],
      repositories: merged('L1'),
      recentEvents: [
        {
          id: `evt-${tenantSlug}-l1`,
          timestamp: ts,
          actor: 'King Arthur',
          action: 'GENESIS_ANCHORED',
          summary: `Anchored cryptographic root ledger for tenant ${tenantSlug}`,
          nodeId: primaryNodeId,
        },
      ],
    },
  ];
}

function summarizeTenant(tenant: WorldTreeTenant): WorldTreeTenantSummary {
  const repoCount = tenant.levels.reduce((sum, l) => sum + l.repositories.length, 0);
  const sourceCount = tenant.levels.reduce(
    (sum, l) => sum + l.repositories.reduce((rSum, r) => rSum + r.files.length, 0),
    0,
  );
  const sealedLevelsCount = tenant.levels.filter((l) => l.lockState === 'EXCALIBUR_SEALED').length;
  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    organization: tenant.organization,
    isolationPolicy: tenant.isolationPolicy,
    primaryNodeId: tenant.primaryNodeId,
    ramQuotaMb: tenant.ramQuotaMb,
    activeBrain: tenant.activeBrain,
    authorityEpoch: tenant.authorityEpoch,
    entitledCartridgeIds: tenant.entitledCartridgeIds,
    repoCount,
    sourceCount,
    sealedLevelsCount,
    createdAt: tenant.createdAt,
  };
}

export function registerWorldTreeBrainRoutes(app: Express, deps: WorldTreeBrainDeps) {
  const createdAt = nowIso();
  const tenants = new Map<string, WorldTreeTenant>();
  const nodeHosts = new Map<string, WorldTreeNodeHost>();

  // Seed 3 Sovereign Tenants with domain-specific repositories
  const coreTenant: WorldTreeTenant = {
    id: 'camelot-core',
    name: 'Camelot Core & Invisioned',
    slug: 'camelot-core',
    organization: 'Invisioned Marketing Inc.',
    isolationPolicy: 'HYBRID_NOTEBOOKLM',
    primaryNodeId: 'vps-hub-cybertronia',
    ramQuotaMb: 1024,
    activeBrain: 'open-notebook',
    authorityEpoch: deps.getAuthorityEpoch(),
    entitledCartridgeIds: [
      'pillar-icm',
      'pillar-portfolio',
      'pillar-knights',
      'pillar-excalibur',
      'pillar-compute',
      'pillar-vault',
    ],
    repoCount: 0,
    sourceCount: 0,
    sealedLevelsCount: 0,
    createdAt,
    levels: buildTenantLevels('camelot-core', 'Camelot Core', 'vps-hub-cybertronia', 'HYBRID_NOTEBOOKLM', {
      L3: [
        {
          id: 'repo-core-icm-architect',
          slug: 'RinDig/icm-architect',
          name: 'ICM Architect Context Engine',
          description:
            'Interpreted Context Methodology folder specification, AGENTS.md router, and stage pipelines.',
          origin: 'github',
          branch: 'main',
          branches: ['main', 'camelot-integration', 'walk-test-v2'],
          commitHash: shortHash('icm-architect:main'),
          syncState: 'SYNCED',
          notebookRef: 'open-nb://camelot-core/icm-architect',
          sourceUrl: 'https://github.com/RinDig/icm-architect',
          updatedAt: createdAt,
          files: [
            {
              id: 'f-core-icm-1',
              path: 'AGENTS.md',
              title: 'Master ICM AGENTS.md',
              kind: 'markdown',
              language: 'markdown',
              sizeBytes: 742,
              updatedAt: createdAt,
              content: `# Camelot-OS ICM Architecture\n\n- **Layer 0**: Workspace routing table (AGENTS.md)\n- **Layer 1**: Stage briefs and deterministic walk-test checklists\n- **Layer 2**: Domain brand voice, client context shelves, and Open-Notebooks memory capsules\n- **Layer 3**: Pillar Cartridge manifests mapped onto World Tree strata L1–L7`,
            },
            {
              id: 'f-core-icm-2',
              path: 'stages/04-worldtree-cartridges.md',
              title: 'Stage 04: Pillar-as-Cartridge Spec',
              kind: 'markdown',
              language: 'markdown',
              sizeBytes: 618,
              updatedAt: createdAt,
              content: `# Pillar-as-Cartridge Specification\n\nEvery top-level Camelot-OS pillar mounts in the live Cartridge Rack:\n- SLOT-01 ICM Folder Hub (Pinned Core · 44 MB)\n- SLOT-02 Portfolio & Brand (Hot-Swap · 52 MB)\n- SLOT-03 Knights & 3D Studio (Hot-Swap · 128 MB)\n- SLOT-04 Excalibur Command (Pinned Core · 64 MB)\n- SLOT-05 Compute & Mesh (Hot-Swap · 76 MB)\n- SLOT-06 Vault & Memory (Hot-Swap · 88 MB)`,
            },
          ],
        },
        {
          id: 'repo-core-open-notebook-bridge',
          slug: 'camelot-os/open-notebook-bridge',
          name: 'Open-Notebook ↔ Gemini NotebookLM Bridge',
          description:
            'Two-mind reconciliation adapters, notebooklm-mcp-cli connector schema, and Epoch Fencer contracts.',
          origin: 'open-notebook',
          branch: 'main',
          branches: ['main', 'epoch-fencing'],
          commitHash: shortHash('open-notebook-bridge:main'),
          syncState: 'SYNCED',
          notebookRef: 'open-nb://camelot-core/twin-bridge',
          updatedAt: createdAt,
          files: [
            {
              id: 'f-core-nb-1',
              path: 'bridge/TWIN_BRAIN_CONTRACT.md',
              title: 'Twin-Brain Authority Contract',
              kind: 'notebook',
              language: 'markdown',
              sizeBytes: 580,
              updatedAt: createdAt,
              content: `# Twin-Brain Authority Contract\n\n- **Mind 1 (Gemini NotebookLM)**: External provider (\`authority: false\`). Great for rapid multi-source study guides, cross-repo Q&A, and audio briefings.\n- **Mind 2 (Open-Notebooks)**: Sovereign local brain (\`authority: true\`). Hosted locally per node and strictly partitioned per tenant.`,
            },
          ],
        },
      ],
    }),
  };

  const kbaTenant: WorldTreeTenant = {
    id: 'info@kickboxaudio.com',
    name: 'Kickbox Audio Mastering',
    slug: 'kickbox-audio',
    organization: 'Kickbox Audio LLC',
    isolationPolicy: 'STRICT_LOCAL',
    primaryNodeId: 'edge-rust-dsp',
    ramQuotaMb: 512,
    activeBrain: 'open-notebook',
    authorityEpoch: deps.getAuthorityEpoch(),
    entitledCartridgeIds: ['pillar-icm', 'pillar-excalibur', 'pillar-compute', 'pillar-vault'],
    repoCount: 0,
    sourceCount: 0,
    sealedLevelsCount: 0,
    createdAt,
    levels: buildTenantLevels('kickbox-audio', 'Kickbox Audio', 'edge-rust-dsp', 'STRICT_LOCAL', {
      L2: [
        {
          id: 'repo-kba-mastering-vault',
          slug: 'kickbox-audio/mastering-notebooks',
          name: 'Kickbox Audio DSP & Mastering Notebooks',
          description:
            'Tenant-isolated 24-bit loudness verification notes, LUFS calibration curves, and encrypted audio envelope manifests.',
          origin: 'open-notebook',
          branch: 'main',
          branches: ['main', 'lufs-calibration', 'client-stems'],
          commitHash: shortHash('kba-mastering:main'),
          syncState: 'LOCAL_ONLY',
          notebookRef: 'open-nb://kickbox-audio/dsp-vault',
          updatedAt: createdAt,
          files: [
            {
              id: 'f-kba-l2-1',
              path: 'mastering/LUFS_SPEC.md',
              title: '24-Bit Mastering Envelope Specification',
              kind: 'notebook',
              language: 'markdown',
              sizeBytes: 540,
              updatedAt: createdAt,
              content: `# Kickbox Audio — Local Node Mastering Spec\n\n- **Target Node**: \`edge-rust-dsp\` (10.0.0.2 · Local Port 7402)\n- **True Peak Ceiling**: -1.0 dBTP\n- **Integrated Loudness**: -14.0 LUFS Streaming / -9.0 LUFS Club Master\n- **Isolation**: Strictly hosted inside the Kickbox Audio tenant boundary; never shared with external tenants.`,
            },
          ],
        },
      ],
    }),
  };

  const vizionTenant: WorldTreeTenant = {
    id: '1vizion-rcrds',
    name: '1VIZION RCRDS Distribution',
    slug: '1vizion-rcrds',
    organization: '1VIZION RCRDS',
    isolationPolicy: 'HYBRID_NOTEBOOKLM',
    primaryNodeId: 'auth-go-gateway',
    ramQuotaMb: 512,
    activeBrain: 'open-notebook',
    authorityEpoch: deps.getAuthorityEpoch(),
    entitledCartridgeIds: ['pillar-icm', 'pillar-portfolio', 'pillar-knights', 'pillar-excalibur', 'pillar-vault'],
    repoCount: 0,
    sourceCount: 0,
    sealedLevelsCount: 0,
    createdAt,
    levels: buildTenantLevels('1vizion-rcrds', '1VIZION RCRDS', 'auth-go-gateway', 'HYBRID_NOTEBOOKLM', {
      L3: [
        {
          id: 'repo-vizion-catalog',
          slug: '1vizion-rcrds/release-catalog-isrc',
          name: '1VIZION Release Catalog & ISRC Registry',
          description:
            'UPC/ISRC code assignments, 3000×3000 cover art verification checklists, and distributor split sheets.',
          origin: 'local-icm',
          branch: 'main',
          branches: ['main', 'q4-releases'],
          commitHash: shortHash('1vizion-catalog:main'),
          syncState: 'SYNCED',
          notebookRef: 'open-nb://1vizion-rcrds/release-catalog',
          updatedAt: createdAt,
          files: [
            {
              id: 'f-vizion-l3-1',
              path: 'releases/RELEASE_GATE.md',
              title: 'UPC / ISRC Release Gate',
              kind: 'markdown',
              language: 'markdown',
              sizeBytes: 495,
              updatedAt: createdAt,
              content: `# 1VIZION RCRDS Release Verification\n\n- **Artwork**: 3000×3000 sRGB PNG/JPG verified with SHA-256 digest.\n- **Audio Masters**: 48kHz / 24-bit WAV anchored via Kickbox Edge verifier.\n- **Distribution Metadata**: Split sheets stored inside 1VIZION tenant Open-Notebooks (L2).`,
            },
          ],
        },
      ],
    }),
  };

  for (const t of [coreTenant, kbaTenant, vizionTenant]) {
    Object.assign(t, summarizeTenant(t));
    tenants.set(t.id, t);
  }

  // Ensure every registered node in Camelot-OS has a synced WorldTreeNodeHost entry
  function syncNodeHostsFromInventory(): WorldTreeNodeHost[] {
    const liveNodes = deps.getNodes();
    let nextPort = 7401 + nodeHosts.size;
    const defaultPortMap: Record<string, number> = {
      'vps-hub-cybertronia': 7401,
      'edge-rust-dsp': 7402,
      'auth-go-gateway': 7403,
    };

    for (const node of liveNodes) {
      const existing = nodeHosts.get(node.id);
      if (existing) {
        existing.nodeName = node.name;
        existing.nodeRole = node.role;
        existing.nodeIp = node.ip;
      } else {
        const port = defaultPortMap[node.id] ?? nextPort++;
        const isDsp = node.id === 'edge-rust-dsp';
        const isHub = node.id === 'vps-hub-cybertronia';
        const hosted = isHub
          ? ['camelot-core', 'info@kickboxaudio.com', '1vizion-rcrds']
          : isDsp
            ? ['info@kickboxaudio.com', 'camelot-core']
            : ['1vizion-rcrds', 'camelot-core'];
        const replicatedEpochs: Record<string, number> = {};
        for (const tid of hosted) {
          replicatedEpochs[tid] = tenants.get(tid)?.authorityEpoch ?? deps.getAuthorityEpoch();
        }
        nodeHosts.set(node.id, {
          nodeId: node.id,
          nodeName: node.name,
          nodeRole: node.role,
          nodeIp: node.ip,
          hostStatus: isDsp ? 'AIR_GAPPED' : 'HOSTING',
          localPort: port,
          localEndpoint: `http://127.0.0.1:${port}/worldtree`,
          syncMode: isDsp ? 'AIR_GAPPED_LOCAL' : isHub ? 'LIVE_MESH' : 'EPOCH_PULL',
          hostedTenantIds: hosted,
          replicatedEpochs,
          storageUsedMb: isHub ? 142 : isDsp ? 68 : 84,
          ramBudgetMb: isHub ? 1024 : 512,
          lastReplicatedAt: createdAt,
        });
      }
    }
    return Array.from(nodeHosts.values());
  }

  function buildPayload(requestedTenantId?: string, requestedNodeId?: string): WorldTreeCloudBrainPayload {
    const hosts = syncNodeHostsFromInventory();
    const tenant =
      (requestedTenantId && tenants.get(requestedTenantId)) ||
      tenants.get('camelot-core') ||
      Array.from(tenants.values())[0];

    Object.assign(tenant, summarizeTenant(tenant));

    const activeNodeHost =
      (requestedNodeId && nodeHosts.get(requestedNodeId)) ||
      nodeHosts.get(tenant.primaryNodeId) ||
      hosts[0];

    const effectiveAirGapped =
      tenant.isolationPolicy === 'AIR_GAPPED' || activeNodeHost.hostStatus === 'AIR_GAPPED';

    return {
      activeTenant: tenant,
      tenants: Array.from(tenants.values()).map(summarizeTenant),
      activeNodeHost,
      nodeHosts: hosts,
      effectiveAirGapped,
      serverTime: nowIso(),
    };
  }

  // 1. GET full tenant + local node host World Tree state
  app.get('/api/worldtree-brain/state', (req: Request, res: Response) => {
    const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined;
    const nodeId = typeof req.query.nodeId === 'string' ? req.query.nodeId : undefined;
    res.json(buildPayload(tenantId, nodeId));
  });

  // 2. POST forge a new isolated World Tree tenant (Excalibur Bio-Auth required)
  app.post('/api/worldtree-brain/tenants', (req: Request, res: Response) => {
    const start = Date.now();
    const lease = deps.extractVerifiedLease(req);
    if (!lease) {
      res.status(403).json({
        error: 'Excalibur Bio-Auth lease required to provision a new World Tree Tenant.',
        stepUpRequired: true,
      });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const organization =
      typeof req.body?.organization === 'string' && req.body.organization.trim().length > 0
        ? req.body.organization.trim()
        : name;
    const rawSlug =
      typeof req.body?.slug === 'string' && req.body.slug.trim().length > 0
        ? req.body.slug.trim().toLowerCase()
        : name.toLowerCase().replace(/[^a-z0-9@._-]+/g, '-').replace(/^-|-$/g, '');
    const isolationPolicy: WorldTreeIsolationPolicy =
      req.body?.isolationPolicy === 'AIR_GAPPED' || req.body?.isolationPolicy === 'STRICT_LOCAL'
        ? req.body.isolationPolicy
        : 'HYBRID_NOTEBOOKLM';
    const ramQuotaMb =
      typeof req.body?.ramQuotaMb === 'number' && req.body.ramQuotaMb >= 128 && req.body.ramQuotaMb <= 2048
        ? Math.round(req.body.ramQuotaMb)
        : 512;

    if (name.length < 2 || rawSlug.length < 2) {
      res.status(400).json({ error: 'Tenant name and valid slug (at least 2 chars) are required.' });
      return;
    }
    if (tenants.has(rawSlug)) {
      res.status(409).json({ error: `Tenant "${rawSlug}" already exists.` });
      return;
    }

    const hosts = syncNodeHostsFromInventory();
    const requestedNode = typeof req.body?.primaryNodeId === 'string' ? req.body.primaryNodeId : '';
    const primaryHost = nodeHosts.get(requestedNode) ?? hosts[0];

    const rawEntitled = Array.isArray(req.body?.entitledCartridgeIds)
      ? (req.body.entitledCartridgeIds as CartridgeId[])
      : (['pillar-icm', 'pillar-excalibur', 'pillar-vault'] as CartridgeId[]);
    const entitledSet = new Set<CartridgeId>(['pillar-icm', 'pillar-excalibur', ...rawEntitled]);

    const newTenant: WorldTreeTenant = {
      id: rawSlug,
      name,
      slug: rawSlug,
      organization,
      isolationPolicy,
      primaryNodeId: primaryHost.nodeId,
      ramQuotaMb,
      activeBrain: 'open-notebook',
      authorityEpoch: deps.getAuthorityEpoch(),
      entitledCartridgeIds: Array.from(entitledSet),
      repoCount: 0,
      sourceCount: 0,
      sealedLevelsCount: 0,
      createdAt: nowIso(),
      levels: buildTenantLevels(rawSlug, name, primaryHost.nodeId, isolationPolicy),
    };
    Object.assign(newTenant, summarizeTenant(newTenant));
    tenants.set(newTenant.id, newTenant);

    if (!primaryHost.hostedTenantIds.includes(newTenant.id)) {
      primaryHost.hostedTenantIds.push(newTenant.id);
    }
    primaryHost.replicatedEpochs[newTenant.id] = newTenant.authorityEpoch;
    primaryHost.storageUsedMb += 28;
    primaryHost.lastReplicatedAt = nowIso();

    const receipt = deps.appendReceipt({
      tenant: newTenant.id,
      actor: `Excalibur (${lease.operator})`,
      action: 'WORLDTREE_TENANT_FORGED',
      path: '/api/worldtree-brain/tenants',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Forged isolated World Tree Tenant "${newTenant.name}" (${newTenant.isolationPolicy}) hosted on ${primaryHost.nodeName}`,
      payload: {
        tenantId: newTenant.id,
        isolationPolicy,
        primaryNodeId: primaryHost.nodeId,
        ramQuotaMb,
      },
    });
    deps.broadcastProjection('WORLDTREE_TENANT_FORGED');
    res.status(201).json({
      ...buildPayload(newTenant.id, primaryHost.nodeId),
      receipt,
    });
  });

  // 3. PATCH update tenant isolation policy / quota / entitled cartridges (Excalibur lease required)
  app.patch('/api/worldtree-brain/tenants/:tenantId/policy', (req: Request, res: Response) => {
    const start = Date.now();
    const lease = deps.extractVerifiedLease(req);
    if (!lease) {
      res.status(403).json({
        error: 'Excalibur Bio-Auth lease required to change tenant isolation policy.',
        stepUpRequired: true,
      });
      return;
    }
    const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
    const tenant = tenantId ? tenants.get(tenantId) : undefined;
    if (!tenant) {
      res.status(404).json({ error: 'World Tree tenant not found.' });
      return;
    }

    if (
      req.body?.isolationPolicy === 'HYBRID_NOTEBOOKLM' ||
      req.body?.isolationPolicy === 'STRICT_LOCAL' ||
      req.body?.isolationPolicy === 'AIR_GAPPED'
    ) {
      tenant.isolationPolicy = req.body.isolationPolicy;
      if (tenant.isolationPolicy === 'AIR_GAPPED') {
        tenant.activeBrain = 'open-notebook';
        const crown = tenant.levels.find((l) => l.levelId === 'L7');
        if (crown) crown.lockState = 'EXCALIBUR_SEALED';
      }
    }
    if (typeof req.body?.ramQuotaMb === 'number' && req.body.ramQuotaMb >= 128 && req.body.ramQuotaMb <= 2048) {
      tenant.ramQuotaMb = Math.round(req.body.ramQuotaMb);
    }
    if (Array.isArray(req.body?.entitledCartridgeIds)) {
      const next = new Set<CartridgeId>([
        'pillar-icm',
        'pillar-excalibur',
        ...(req.body.entitledCartridgeIds as CartridgeId[]),
      ]);
      tenant.entitledCartridgeIds = Array.from(next);
    }

    const receipt = deps.appendReceipt({
      tenant: tenant.id,
      actor: `Excalibur (${lease.operator})`,
      action: 'WORLDTREE_TENANT_POLICY_UPDATED',
      path: `/api/worldtree-brain/tenants/${tenant.id}/policy`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated tenant "${tenant.name}" isolation policy to ${tenant.isolationPolicy} (${tenant.ramQuotaMb} MB quota)`,
      payload: { tenantId: tenant.id, isolationPolicy: tenant.isolationPolicy, ramQuotaMb: tenant.ramQuotaMb },
    });
    deps.broadcastProjection('WORLDTREE_TENANT_UPDATED');
    res.json({ ...buildPayload(tenant.id, req.body?.nodeId), receipt });
  });

  // 4. POST switch active brain for tenant (enforces Air-Gapped local-only policy)
  app.post('/api/worldtree-brain/tenants/:tenantId/brain-switch', (req: Request, res: Response) => {
    const start = Date.now();
    const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
    const tenant = tenantId ? tenants.get(tenantId) : undefined;
    if (!tenant) {
      res.status(404).json({ error: 'World Tree tenant not found.' });
      return;
    }

    const targetBrain = req.body?.activeBrain === 'notebooklm' ? 'notebooklm' : 'open-notebook';
    const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : tenant.primaryNodeId;
    syncNodeHostsFromInventory();
    const host = nodeHosts.get(nodeId);

    if (targetBrain === 'notebooklm' && (tenant.isolationPolicy === 'AIR_GAPPED' || host?.hostStatus === 'AIR_GAPPED')) {
      res.status(403).json({
        error: `Air-Gapped policy active on ${tenant.isolationPolicy === 'AIR_GAPPED' ? `tenant "${tenant.name}"` : `node "${host?.nodeName}"`}. External Gemini NotebookLM cognition is blocked; Mind 2 Open-Notebooks remains active locally.`,
      });
      return;
    }

    tenant.activeBrain = targetBrain;
    const l4 = tenant.levels.find((l) => l.levelId === 'L4');
    if (l4) {
      l4.recentEvents.unshift({
        id: `evt-${Date.now().toString(36)}`,
        timestamp: nowIso(),
        actor: 'Twin-Brain Router',
        action: 'BRAIN_SWITCHED',
        summary: `Switched active cognition engine to ${targetBrain === 'open-notebook' ? 'Mind 2 · Open-Notebooks' : 'Mind 1 · Gemini NotebookLM'}`,
        nodeId: host?.nodeId ?? tenant.primaryNodeId,
      });
    }

    const receipt = deps.appendReceipt({
      tenant: tenant.id,
      actor: 'WorldTree Router',
      action: 'WORLDTREE_BRAIN_SWITCHED',
      path: `/api/worldtree-brain/tenants/${tenant.id}/brain-switch`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Switched tenant "${tenant.name}" active brain to ${targetBrain} on node ${host?.nodeId ?? tenant.primaryNodeId}`,
      payload: { tenantId: tenant.id, activeBrain: targetBrain, nodeId },
    });
    deps.broadcastProjection('WORLDTREE_BRAIN_SWITCHED');
    res.json({ ...buildPayload(tenant.id, nodeId), receipt });
  });

  // 5. POST mount a new repository onto a World Tree level (L1..L7)
  app.post('/api/worldtree-brain/tenants/:tenantId/repos', (req: Request, res: Response) => {
    const start = Date.now();
    const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
    const tenant = tenantId ? tenants.get(tenantId) : undefined;
    if (!tenant) {
      res.status(404).json({ error: 'World Tree tenant not found.' });
      return;
    }

    const levelId = req.body?.levelId as WorldTreeLevelId;
    const level = VALID_LEVELS.includes(levelId)
      ? tenant.levels.find((l) => l.levelId === levelId)
      : undefined;
    if (!level) {
      res.status(400).json({ error: 'Valid World Tree levelId (L1..L7) is required.' });
      return;
    }

    if (level.lockState === 'EXCALIBUR_SEALED') {
      const lease = deps.extractVerifiedLease(req);
      if (!lease) {
        res.status(403).json({
          error: `Level ${level.levelId} is Excalibur Sealed. Unseal or step up with Bio-Auth lease before mounting repositories.`,
          stepUpRequired: true,
        });
        return;
      }
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawSlug =
      typeof req.body?.slug === 'string' && req.body.slug.trim().length > 0
        ? req.body.slug.trim()
        : `${tenant.slug}/${name.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}`;
    const origin: WorldTreeRepoOrigin =
      req.body?.origin === 'notebooklm' ||
      req.body?.origin === 'github' ||
      req.body?.origin === 'local-icm'
        ? req.body.origin
        : 'open-notebook';
    const branch =
      typeof req.body?.branch === 'string' && req.body.branch.trim().length > 0
        ? req.body.branch.trim()
        : 'main';
    const description =
      typeof req.body?.description === 'string' && req.body.description.trim().length > 0
        ? req.body.description.trim()
        : `Mounted ${origin} repository inside ${level.levelId} (${level.name}).`;
    const sourceUrl = typeof req.body?.sourceUrl === 'string' ? req.body.sourceUrl.trim() : undefined;

    if (name.length < 2) {
      res.status(400).json({ error: 'Repository name must be at least 2 characters.' });
      return;
    }

    const ts = nowIso();
    const repoId = `repo-${tenant.slug}-${Date.now().toString(36)}`;
    const initialContent = `# ${name}\n\n- **Slug**: \`${rawSlug}\`\n- **World Tree Level**: ${level.levelId} · ${level.name}\n- **Origin**: ${origin}\n- **Branch**: \`${branch}\`\n${sourceUrl ? `- **Source URL**: ${sourceUrl}\n` : ''}\n${description}`;
    const repo: WorldTreeRepository = {
      id: repoId,
      slug: rawSlug,
      name,
      description,
      origin,
      branch,
      branches: [branch],
      commitHash: shortHash(`${repoId}:${branch}:${ts}`),
      syncState: tenant.isolationPolicy === 'AIR_GAPPED' ? 'LOCAL_ONLY' : 'SYNCED',
      notebookRef: `${origin === 'notebooklm' ? 'nblm' : 'open-nb'}://${rawSlug}`,
      sourceUrl,
      updatedAt: ts,
      files: [
        {
          id: `f-${Date.now().toString(36)}`,
          path: 'README.md',
          title: `${name} Overview`,
          kind: origin === 'notebooklm' ? 'notebook' : 'markdown',
          language: 'markdown',
          sizeBytes: Buffer.byteLength(initialContent, 'utf8'),
          updatedAt: ts,
          content: initialContent,
        },
      ],
    };

    level.repositories.unshift(repo);
    const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : tenant.primaryNodeId;
    level.recentEvents.unshift({
      id: `evt-${Date.now().toString(36)}`,
      timestamp: ts,
      actor: level.guardianKnight,
      action: 'REPO_MOUNTED',
      summary: `Mounted repository "${repo.slug}" on ${level.levelId} (branch ${branch})`,
      nodeId,
    });

    const receipt = deps.appendReceipt({
      tenant: tenant.id,
      actor: level.guardianKnight,
      action: 'WORLDTREE_REPO_MOUNTED',
      path: `/api/worldtree-brain/tenants/${tenant.id}/repos`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Mounted repository "${repo.slug}" at ${level.levelId} for tenant "${tenant.name}"`,
      payload: { tenantId: tenant.id, levelId: level.levelId, repoId: repo.id, origin },
    });
    deps.broadcastProjection('WORLDTREE_REPO_MOUNTED');
    res.status(201).json({ ...buildPayload(tenant.id, nodeId), repo, receipt });
  });

  // 6. POST switch or create branch on a repository
  app.post('/api/worldtree-brain/tenants/:tenantId/repos/:repoId/branch', (req: Request, res: Response) => {
    const start = Date.now();
    const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
    const repoId = Array.isArray(req.params.repoId) ? req.params.repoId[0] : req.params.repoId;
    const tenant = tenantId ? tenants.get(tenantId) : undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Tenant not found.' });
      return;
    }

    const branchName = typeof req.body?.branch === 'string' ? req.body.branch.trim() : '';
    if (!/^[a-zA-Z0-9._/-]{2,48}$/.test(branchName)) {
      res.status(400).json({ error: 'Valid branch name (2–48 chars) is required.' });
      return;
    }

    let foundLevel: WorldTreeLevelNode | undefined;
    let foundRepo: WorldTreeRepository | undefined;
    for (const lvl of tenant.levels) {
      const r = lvl.repositories.find((item) => item.id === repoId);
      if (r) {
        foundLevel = lvl;
        foundRepo = r;
        break;
      }
    }
    if (!foundRepo || !foundLevel) {
      res.status(404).json({ error: 'Repository not found in tenant World Tree.' });
      return;
    }

    const created = !foundRepo.branches.includes(branchName);
    if (created) foundRepo.branches.push(branchName);
    foundRepo.branch = branchName;
    foundRepo.commitHash = shortHash(`${foundRepo.id}:${branchName}:${Date.now()}`);
    foundRepo.updatedAt = nowIso();

    const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : tenant.primaryNodeId;
    foundLevel.recentEvents.unshift({
      id: `evt-${Date.now().toString(36)}`,
      timestamp: foundRepo.updatedAt,
      actor: foundLevel.guardianKnight,
      action: created ? 'BRANCH_CREATED' : 'BRANCH_SWITCHED',
      summary: `${created ? 'Created' : 'Checked out'} branch "${branchName}" on ${foundRepo.slug}`,
      nodeId,
    });

    const receipt = deps.appendReceipt({
      tenant: tenant.id,
      actor: foundLevel.guardianKnight,
      action: created ? 'WORLDTREE_BRANCH_CREATED' : 'WORLDTREE_BRANCH_SWITCHED',
      path: `/api/worldtree-brain/tenants/${tenant.id}/repos/${repoId}/branch`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${created ? 'Created' : 'Switched to'} branch "${branchName}" in ${foundRepo.slug} (${foundLevel.levelId})`,
      payload: { tenantId: tenant.id, repoId, branch: branchName },
    });
    res.json({ ...buildPayload(tenant.id, nodeId), receipt });
  });

  // 7. POST add a source file / notebook entry to a repository
  app.post('/api/worldtree-brain/tenants/:tenantId/repos/:repoId/sources', (req: Request, res: Response) => {
    const start = Date.now();
    const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
    const repoId = Array.isArray(req.params.repoId) ? req.params.repoId[0] : req.params.repoId;
    const tenant = tenantId ? tenants.get(tenantId) : undefined;
    if (!tenant) {
      res.status(404).json({ error: 'Tenant not found.' });
      return;
    }

    let foundLevel: WorldTreeLevelNode | undefined;
    let foundRepo: WorldTreeRepository | undefined;
    for (const lvl of tenant.levels) {
      const r = lvl.repositories.find((item) => item.id === repoId);
      if (r) {
        foundLevel = lvl;
        foundRepo = r;
        break;
      }
    }
    if (!foundRepo || !foundLevel) {
      res.status(404).json({ error: 'Repository not found.' });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const filePath =
      typeof req.body?.path === 'string' && req.body.path.trim().length > 0
        ? req.body.path.trim()
        : `sources/${title.toLowerCase().replace(/[^a-z0-9-]+/g, '-')}.md`;
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    if (title.length < 2 || content.length < 4) {
      res.status(400).json({ error: 'Source title and content are required.' });
      return;
    }

    const ts = nowIso();
    const newFile = {
      id: `f-${Date.now().toString(36)}`,
      path: filePath,
      title,
      kind: (req.body?.kind === 'notebook' || req.body?.kind === 'manifest' || req.body?.kind === 'source'
        ? req.body.kind
        : 'markdown') as 'markdown' | 'source' | 'notebook' | 'manifest' | 'receipt',
      language: filePath.endsWith('.json') ? 'json' : filePath.endsWith('.yaml') ? 'yaml' : 'markdown',
      sizeBytes: Buffer.byteLength(content, 'utf8'),
      updatedAt: ts,
      content,
    };

    foundRepo.files.unshift(newFile);
    foundRepo.commitHash = shortHash(`${foundRepo.commitHash}:${newFile.id}:${content.length}`);
    foundRepo.updatedAt = ts;

    const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : tenant.primaryNodeId;
    foundLevel.recentEvents.unshift({
      id: `evt-${Date.now().toString(36)}`,
      timestamp: ts,
      actor: foundLevel.guardianKnight,
      action: 'SOURCE_COMMITTED',
      summary: `Committed ${newFile.path} to ${foundRepo.slug}@${foundRepo.branch} (${foundRepo.commitHash})`,
      nodeId,
    });

    const receipt = deps.appendReceipt({
      tenant: tenant.id,
      actor: foundLevel.guardianKnight,
      action: 'WORLDTREE_SOURCE_COMMITTED',
      path: `/api/worldtree-brain/tenants/${tenant.id}/repos/${repoId}/sources`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Committed "${newFile.path}" to ${foundRepo.slug} (${foundRepo.commitHash})`,
      payload: { tenantId: tenant.id, repoId, fileId: newFile.id, commitHash: foundRepo.commitHash },
    });
    res.status(201).json({ ...buildPayload(tenant.id, nodeId), file: newFile, receipt });
  });

  // 7b. PATCH update an existing source / notebook note (Live Note Editor)
  app.patch(
    '/api/worldtree-brain/tenants/:tenantId/repos/:repoId/sources/:sourceId',
    (req: Request, res: Response) => {
      const start = Date.now();
      const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
      const repoId = Array.isArray(req.params.repoId) ? req.params.repoId[0] : req.params.repoId;
      const sourceId = Array.isArray(req.params.sourceId) ? req.params.sourceId[0] : req.params.sourceId;

      const tenant = tenantId ? tenants.get(tenantId) : undefined;
      if (!tenant) {
        res.status(404).json({ error: 'Tenant not found.' });
        return;
      }

      let foundLevel: WorldTreeLevelNode | undefined;
      let foundRepo: WorldTreeRepository | undefined;
      for (const lvl of tenant.levels) {
        const r = lvl.repositories.find((item) => item.id === repoId);
        if (r) {
          foundLevel = lvl;
          foundRepo = r;
          break;
        }
      }
      if (!foundRepo || !foundLevel) {
        res.status(404).json({ error: 'Repository not found.' });
        return;
      }

      const file = foundRepo.files.find((f) => f.id === sourceId);
      if (!file) {
        res.status(404).json({ error: 'Source or notebook entry not found.' });
        return;
      }

      const nextTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : file.title;
      const nextContent = typeof req.body?.content === 'string' ? req.body.content : file.content;
      const nextKind =
        req.body?.kind === 'notebook' ||
        req.body?.kind === 'manifest' ||
        req.body?.kind === 'source' ||
        req.body?.kind === 'markdown'
          ? req.body.kind
          : file.kind;

      if (nextTitle.length < 2) {
        res.status(400).json({ error: 'Note title must be at least 2 characters.' });
        return;
      }

      const ts = nowIso();
      file.title = nextTitle;
      file.content = nextContent;
      file.kind = nextKind;
      file.sizeBytes = Buffer.byteLength(nextContent, 'utf8');
      file.updatedAt = ts;

      foundRepo.commitHash = shortHash(`${foundRepo.commitHash}:${file.id}:${nextContent.length}:${ts}`);
      foundRepo.updatedAt = ts;

      const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : tenant.primaryNodeId;
      foundLevel.recentEvents.unshift({
        id: `evt-${Date.now().toString(36)}`,
        timestamp: ts,
        actor: foundLevel.guardianKnight,
        action: 'NOTE_UPDATED',
        summary: `Saved edits to ${file.path} in ${foundRepo.slug} (${foundRepo.commitHash})`,
        nodeId,
      });

      const receipt = deps.appendReceipt({
        tenant: tenant.id,
        actor: foundLevel.guardianKnight,
        action: 'WORLDTREE_SOURCE_UPDATED',
        path: `/api/worldtree-brain/tenants/${tenant.id}/repos/${repoId}/sources/${sourceId}`,
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Saved note "${file.title}" (${file.sizeBytes} B) in ${foundRepo.slug}`,
        payload: { tenantId: tenant.id, repoId, fileId: file.id, commitHash: foundRepo.commitHash },
      });
      deps.broadcastProjection('WORLDTREE_SOURCE_UPDATED');
      res.json({ ...buildPayload(tenant.id, nodeId), file, receipt });
    },
  );

  // 7c. DELETE remove a source / notebook entry from a repository
  app.delete(
    '/api/worldtree-brain/tenants/:tenantId/repos/:repoId/sources/:sourceId',
    (req: Request, res: Response) => {
      const start = Date.now();
      const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
      const repoId = Array.isArray(req.params.repoId) ? req.params.repoId[0] : req.params.repoId;
      const sourceId = Array.isArray(req.params.sourceId) ? req.params.sourceId[0] : req.params.sourceId;

      const tenant = tenantId ? tenants.get(tenantId) : undefined;
      if (!tenant) {
        res.status(404).json({ error: 'Tenant not found.' });
        return;
      }

      let foundLevel: WorldTreeLevelNode | undefined;
      let foundRepo: WorldTreeRepository | undefined;
      for (const lvl of tenant.levels) {
        const r = lvl.repositories.find((item) => item.id === repoId);
        if (r) {
          foundLevel = lvl;
          foundRepo = r;
          break;
        }
      }
      if (!foundRepo || !foundLevel) {
        res.status(404).json({ error: 'Repository not found.' });
        return;
      }

      const idx = foundRepo.files.findIndex((f) => f.id === sourceId);
      if (idx === -1) {
        res.status(404).json({ error: 'Source file not found.' });
        return;
      }

      const [removed] = foundRepo.files.splice(idx, 1);
      const ts = nowIso();
      foundRepo.commitHash = shortHash(`${foundRepo.commitHash}:del:${removed.id}:${ts}`);
      foundRepo.updatedAt = ts;

      const nodeId = typeof req.query.nodeId === 'string' ? req.query.nodeId : tenant.primaryNodeId;
      const receipt = deps.appendReceipt({
        tenant: tenant.id,
        actor: foundLevel.guardianKnight,
        action: 'WORLDTREE_SOURCE_REMOVED',
        path: `/api/worldtree-brain/tenants/${tenant.id}/repos/${repoId}/sources/${sourceId}`,
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Removed "${removed.path}" from ${foundRepo.slug}`,
        payload: { tenantId: tenant.id, repoId, fileId: removed.id },
      });
      deps.broadcastProjection('WORLDTREE_SOURCE_REMOVED');
      res.json({ ...buildPayload(tenant.id, nodeId), removedId: removed.id, receipt });
    },
  );

  // 7d. POST ingest a public web URL into a repository shelf
  app.post(
    '/api/worldtree-brain/tenants/:tenantId/repos/:repoId/ingest-url',
    async (req: Request, res: Response) => {
      const start = Date.now();
      const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
      const repoId = Array.isArray(req.params.repoId) ? req.params.repoId[0] : req.params.repoId;
      const tenant = tenantId ? tenants.get(tenantId) : undefined;
      if (!tenant) {
        res.status(404).json({ error: 'Tenant not found.' });
        return;
      }

      syncNodeHostsFromInventory();
      const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : tenant.primaryNodeId;
      const host = nodeHosts.get(nodeId);
      if (tenant.isolationPolicy === 'AIR_GAPPED' || host?.hostStatus === 'AIR_GAPPED') {
        res.status(403).json({
          error: 'Air-Gapped Local Mode blocks outbound URL fetching. Switch to local Text or Document upload.',
        });
        return;
      }

      let foundLevel: WorldTreeLevelNode | undefined;
      let foundRepo: WorldTreeRepository | undefined;
      for (const lvl of tenant.levels) {
        const r = lvl.repositories.find((item) => item.id === repoId);
        if (r) {
          foundLevel = lvl;
          foundRepo = r;
          break;
        }
      }
      if (!foundRepo || !foundLevel) {
        res.status(404).json({ error: 'Repository not found.' });
        return;
      }

      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const customTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';

      let targetUrl: URL;
      try {
        targetUrl = await assertPublicHttpUrl(rawUrl);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid URL provided.' });
        return;
      }

      try {
        const upstream = await fetch(targetUrl.toString(), {
          headers: {
            'User-Agent': 'Camelot-OpenNotebook-Ingestor/1.0',
            Accept: 'text/html, text/markdown, text/plain, application/json;q=0.9',
          },
          signal: AbortSignal.timeout(10_000),
        });
        if (!upstream.ok) {
          res.status(502).json({ error: `Target URL returned HTTP ${upstream.status}.` });
          return;
        }
        const contentType = upstream.headers.get('content-type') || '';
        const rawBody = await upstream.text();
        let title = customTitle;
        let markdown = '';

        if (contentType.includes('text/html') || rawBody.trim().startsWith('<')) {
          const extracted = extractReadableMarkdownFromHtml(rawBody, targetUrl.toString());
          title = customTitle || extracted.title;
          markdown = extracted.markdown;
        } else {
          title = customTitle || `${targetUrl.hostname}${targetUrl.pathname.slice(0, 32)}`;
          markdown = `# ${title}\n\n- **Origin URL**: ${targetUrl.toString()}\n- **Captured**: ${nowIso()}\n\n---\n\n${rawBody.slice(0, 18000)}`;
        }

        const ts = nowIso();
        const safeSlug = title.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 42) || 'web-source';
        const newFile = {
          id: `f-url-${Date.now().toString(36)}`,
          path: `web/${safeSlug}.md`,
          title,
          kind: 'source' as const,
          language: 'markdown',
          sizeBytes: Buffer.byteLength(markdown, 'utf8'),
          updatedAt: ts,
          content: markdown,
          sourceUrl: targetUrl.toString(),
          sourceType: 'url' as const,
        };

        foundRepo.files.unshift(newFile);
        foundRepo.commitHash = shortHash(`${foundRepo.commitHash}:${newFile.id}:${ts}`);
        foundRepo.updatedAt = ts;

        foundLevel.recentEvents.unshift({
          id: `evt-${Date.now().toString(36)}`,
          timestamp: ts,
          actor: foundLevel.guardianKnight,
          action: 'URL_INGESTED',
          summary: `Ingested URL ${targetUrl.hostname} into ${foundRepo.slug} (${newFile.sizeBytes} B)`,
          nodeId,
        });

        const receipt = deps.appendReceipt({
          tenant: tenant.id,
          actor: foundLevel.guardianKnight,
          action: 'WORLDTREE_URL_INGESTED',
          path: `/api/worldtree-brain/tenants/${tenant.id}/repos/${repoId}/ingest-url`,
          status: 'SUCCESS',
          durationMs: Date.now() - start,
          summary: `Ingested web source "${title}" from ${targetUrl.hostname}`,
          payload: { tenantId: tenant.id, repoId, fileId: newFile.id, sourceUrl: targetUrl.toString() },
        });
        deps.broadcastProjection('WORLDTREE_URL_INGESTED');
        res.status(201).json({ ...buildPayload(tenant.id, nodeId), file: newFile, receipt });
      } catch (err) {
        res.status(502).json({
          error: `Could not fetch target URL: ${err instanceof Error ? err.message : 'Network error'}`,
        });
      }
    },
  );

  // 7e. POST ingest an uploaded document (.md, .txt, .json, .csv, .pdf)
  app.post(
    '/api/worldtree-brain/tenants/:tenantId/repos/:repoId/ingest-document',
    async (req: Request, res: Response) => {
      const start = Date.now();
      const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
      const repoId = Array.isArray(req.params.repoId) ? req.params.repoId[0] : req.params.repoId;
      const tenant = tenantId ? tenants.get(tenantId) : undefined;
      if (!tenant) {
        res.status(404).json({ error: 'Tenant not found.' });
        return;
      }

      let foundLevel: WorldTreeLevelNode | undefined;
      let foundRepo: WorldTreeRepository | undefined;
      for (const lvl of tenant.levels) {
        const r = lvl.repositories.find((item) => item.id === repoId);
        if (r) {
          foundLevel = lvl;
          foundRepo = r;
          break;
        }
      }
      if (!foundRepo || !foundLevel) {
        res.status(404).json({ error: 'Repository not found.' });
        return;
      }

      const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : 'document.txt';
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'text/plain';
      const customTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const textContent = typeof req.body?.textContent === 'string' ? req.body.textContent : '';
      const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
      const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : tenant.primaryNodeId;

      const cleanTitle =
        customTitle || fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Uploaded Document';

      let finalMarkdown = '';

      if (mimeType === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf')) {
        syncNodeHostsFromInventory();
        const host = nodeHosts.get(nodeId);
        if (tenant.isolationPolicy === 'AIR_GAPPED' || host?.hostStatus === 'AIR_GAPPED') {
          res.status(403).json({
            error: 'Air-Gapped Local Mode blocks external Gemini PDF parsing. Paste extracted Markdown text directly.',
          });
          return;
        }
        if (!hasGeminiKey()) {
          res.status(503).json({
            error: 'PDF document extraction requires GEMINI_API_KEY in Settings > Secrets.',
          });
          return;
        }
        const cleanedBase64 = base64Data.replace(/^data:[^;]+;base64,/, '');
        if (!cleanedBase64 || cleanedBase64.length > 10_000_000) {
          res.status(400).json({ error: 'PDF payload is empty or exceeds the 7 MB upload limit.' });
          return;
        }
        try {
          const interaction = await ai.interactions.create({
            model: 'gemini-4-hydrogen',
            input: [
              {
                type: 'document',
                mime_type: 'application/pdf',
                data: cleanedBase64,
              },
              {
                type: 'text',
                text: `Extract the full structured contents, section headings, key tables, and technical takeaways from "${fileName}" as clean Markdown.`,
              },
            ],
            store: false,
          } as never);
          const extracted = (interaction.output_text ?? '').trim();
          finalMarkdown = `# ${cleanTitle}\n\n- **Source Document**: \`${fileName}\` (PDF)\n- **Ingested**: ${nowIso()}\n\n---\n\n${extracted || '(Empty PDF extraction result.)'}`;
        } catch (err) {
          const formatted = formatGeminiError(err, 'PDF Document Extraction');
          res.status(formatted.status).json({ error: formatted.message });
          return;
        }
      } else {
        const trimmed = textContent.trim();
        if (trimmed.length < 2) {
          res.status(400).json({ error: 'Uploaded file contains no readable text content.' });
          return;
        }
        finalMarkdown = trimmed.slice(0, 32000);
      }

      const ts = nowIso();
      const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]+/g, '-');
      const newFile = {
        id: `f-doc-${Date.now().toString(36)}`,
        path: `documents/${safeFileName}`,
        title: cleanTitle,
        kind: 'source' as const,
        language: fileName.endsWith('.json') ? 'json' : fileName.endsWith('.yaml') ? 'yaml' : 'markdown',
        sizeBytes: Buffer.byteLength(finalMarkdown, 'utf8'),
        updatedAt: ts,
        content: finalMarkdown,
        sourceType: 'document' as const,
      };

      foundRepo.files.unshift(newFile);
      foundRepo.commitHash = shortHash(`${foundRepo.commitHash}:${newFile.id}:${ts}`);
      foundRepo.updatedAt = ts;

      foundLevel.recentEvents.unshift({
        id: `evt-${Date.now().toString(36)}`,
        timestamp: ts,
        actor: foundLevel.guardianKnight,
        action: 'DOCUMENT_INGESTED',
        summary: `Ingested document "${fileName}" into ${foundRepo.slug} (${newFile.sizeBytes} B)`,
        nodeId,
      });

      const receipt = deps.appendReceipt({
        tenant: tenant.id,
        actor: foundLevel.guardianKnight,
        action: 'WORLDTREE_DOCUMENT_INGESTED',
        path: `/api/worldtree-brain/tenants/${tenant.id}/repos/${repoId}/ingest-document`,
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Ingested document "${fileName}" into ${foundRepo.slug}`,
        payload: { tenantId: tenant.id, repoId, fileId: newFile.id, fileName },
      });
      deps.broadcastProjection('WORLDTREE_DOCUMENT_INGESTED');
      res.status(201).json({ ...buildPayload(tenant.id, nodeId), file: newFile, receipt });
    },
  );

  // 8. POST execute Excalibur level command (L5-L7 privileged actions & seals require Bio-Auth lease -> 403)
  app.post('/api/worldtree-brain/tenants/:tenantId/levels/:levelId/command', (req: Request, res: Response) => {
    const start = Date.now();
    const tenantId = Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId;
    const levelId = (Array.isArray(req.params.levelId) ? req.params.levelId[0] : req.params.levelId) as WorldTreeLevelId;
    const command = typeof req.body?.command === 'string' ? req.body.command : '';
    const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : undefined;

    const tenant = tenantId ? tenants.get(tenantId) : undefined;
    if (!tenant) {
      res.status(404).json({ error: 'World Tree tenant not found.' });
      return;
    }
    const level = VALID_LEVELS.includes(levelId)
      ? tenant.levels.find((l) => l.levelId === levelId)
      : undefined;
    if (!level) {
      res.status(404).json({ error: 'World Tree level not found.' });
      return;
    }

    const isPrivilegedCommand =
      command === 'seal_level' ||
      command === 'unseal_level' ||
      (level.requiresExcaliburLease && command === 'promote_to_open_notebook');

    const lease = deps.extractVerifiedLease(req);
    if (isPrivilegedCommand && !lease) {
      res.status(403).json({
        error: `Excalibur Tri-Modal Bio-Auth lease required to execute "${command}" on ${level.levelId} (${level.name}).`,
        stepUpRequired: true,
      });
      return;
    }

    const actor = lease ? `Excalibur (${lease.operator})` : level.guardianKnight;
    const ts = nowIso();
    let summary = '';

    switch (command) {
      case 'seal_level':
        level.lockState = 'EXCALIBUR_SEALED';
        summary = `Sealed ${level.levelId} (${level.name}) under Excalibur Bio-Auth for tenant "${tenant.name}"`;
        break;
      case 'unseal_level':
        level.lockState = 'OPEN';
        summary = `Unsealed ${level.levelId} (${level.name}) to OPEN state for tenant "${tenant.name}"`;
        break;
      case 'fence_stale_evidence':
        level.lockState = 'FENCED';
        tenant.authorityEpoch += 1;
        for (const r of level.repositories) {
          if (r.origin === 'notebooklm') r.syncState = 'FENCED';
        }
        summary = `Fenced stale external evidence on ${level.levelId} and advanced tenant epoch to Epoch ${tenant.authorityEpoch}`;
        break;
      case 'promote_to_open_notebook': {
        for (const r of level.repositories) {
          r.syncState = 'SYNCED';
          r.updatedAt = ts;
        }
        const l2 = tenant.levels.find((l) => l.levelId === 'L2');
        const l2Repo = l2?.repositories[0];
        if (l2Repo) {
          const promoContent = `# Promoted Evidence from ${level.levelId} (${level.name})\n\n- **Authorized By**: ${actor}\n- **Tenant Epoch**: ${tenant.authorityEpoch}\n- **Verified At**: ${ts}\n- **Source Repositories**: ${level.repositories.map((r) => r.slug).join(', ') || 'None'}`;
          l2Repo.files.unshift({
            id: `f-promo-${Date.now().toString(36)}`,
            path: `promoted/${level.levelId.toLowerCase()}-epoch-${tenant.authorityEpoch}.md`,
            title: `Promoted ${level.levelId} Brief (Epoch ${tenant.authorityEpoch})`,
            kind: 'notebook',
            language: 'markdown',
            sizeBytes: Buffer.byteLength(promoContent, 'utf8'),
            updatedAt: ts,
            content: promoContent,
          });
          l2Repo.commitHash = shortHash(`${l2Repo.id}:promo:${ts}`);
          l2Repo.updatedAt = ts;
        }
        summary = `Promoted verified ${level.levelId} evidence into L2 Open-Notebooks Vault (Epoch ${tenant.authorityEpoch})`;
        break;
      }
      case 'sync_level':
      default:
        for (const r of level.repositories) {
          r.syncState = tenant.isolationPolicy === 'AIR_GAPPED' ? 'LOCAL_ONLY' : 'SYNCED';
          r.updatedAt = ts;
        }
        summary = `Synchronized ${level.repositories.length} repositories on ${level.levelId} (${level.name})`;
        break;
    }

    level.recentEvents.unshift({
      id: `evt-${Date.now().toString(36)}`,
      timestamp: ts,
      actor,
      action: command.toUpperCase(),
      summary,
      nodeId: nodeId ?? tenant.primaryNodeId,
    });

    const receipt = deps.appendReceipt({
      tenant: tenant.id,
      actor,
      action: `WORLDTREE_${command.toUpperCase()}`,
      path: `/api/worldtree-brain/tenants/${tenant.id}/levels/${level.levelId}/command`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary,
      payload: { tenantId: tenant.id, levelId: level.levelId, command, lockState: level.lockState },
    });
    deps.broadcastProjection('WORLDTREE_LEVEL_COMMAND');
    res.json({ ...buildPayload(tenant.id, nodeId), summary, receipt });
  });

  // 9. POST update Per-Node Local Host settings (toggle HOSTING / STANDBY / AIR_GAPPED, syncMode, tenant binding)
  app.post('/api/worldtree-brain/nodes/:nodeId/host', (req: Request, res: Response) => {
    const start = Date.now();
    const nodeId = Array.isArray(req.params.nodeId) ? req.params.nodeId[0] : req.params.nodeId;
    syncNodeHostsFromInventory();
    const host = nodeId ? nodeHosts.get(nodeId) : undefined;
    if (!host) {
      res.status(404).json({ error: 'Node local host record not found.' });
      return;
    }

    const nextStatus = req.body?.hostStatus as WorldTreeNodeHostStatus | undefined;
    const togglingAirGap =
      nextStatus === 'AIR_GAPPED' || (host.hostStatus === 'AIR_GAPPED' && Boolean(nextStatus));
    if (togglingAirGap) {
      const lease = deps.extractVerifiedLease(req);
      if (!lease) {
        res.status(403).json({
          error: `Excalibur Bio-Auth lease required to toggle Air-Gapped isolation on ${host.nodeName}.`,
          stepUpRequired: true,
        });
        return;
      }
    }

    if (nextStatus === 'HOSTING' || nextStatus === 'STANDBY' || nextStatus === 'AIR_GAPPED') {
      host.hostStatus = nextStatus;
      if (nextStatus === 'AIR_GAPPED') {
        host.syncMode = 'AIR_GAPPED_LOCAL';
      } else if (host.syncMode === 'AIR_GAPPED_LOCAL') {
        host.syncMode = 'EPOCH_PULL';
      }
    }

    const nextSyncMode = req.body?.syncMode as WorldTreeNodeSyncMode | undefined;
    if (nextSyncMode === 'LIVE_MESH' || nextSyncMode === 'EPOCH_PULL' || nextSyncMode === 'AIR_GAPPED_LOCAL') {
      host.syncMode = nextSyncMode;
    }

    if (typeof req.body?.localPort === 'number' && req.body.localPort >= 1024 && req.body.localPort <= 65535) {
      host.localPort = Math.round(req.body.localPort);
      host.localEndpoint = `http://127.0.0.1:${host.localPort}/worldtree`;
    }

    const attachTenantId = typeof req.body?.attachTenantId === 'string' ? req.body.attachTenantId : undefined;
    if (attachTenantId && tenants.has(attachTenantId) && !host.hostedTenantIds.includes(attachTenantId)) {
      host.hostedTenantIds.push(attachTenantId);
      host.replicatedEpochs[attachTenantId] = tenants.get(attachTenantId)!.authorityEpoch;
      host.storageUsedMb += 24;
    }

    const detachTenantId = typeof req.body?.detachTenantId === 'string' ? req.body.detachTenantId : undefined;
    if (detachTenantId && host.hostedTenantIds.includes(detachTenantId)) {
      host.hostedTenantIds = host.hostedTenantIds.filter((id) => id !== detachTenantId);
      delete host.replicatedEpochs[detachTenantId];
      host.storageUsedMb = Math.max(16, host.storageUsedMb - 24);
    }

    host.lastReplicatedAt = nowIso();
    const activeTenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId : host.hostedTenantIds[0] || 'camelot-core';

    const receipt = deps.appendReceipt({
      tenant: activeTenantId,
      actor: `Node Host (${host.nodeName})`,
      action: 'WORLDTREE_NODE_HOST_UPDATED',
      path: `/api/worldtree-brain/nodes/${host.nodeId}/host`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Configured local World Tree host on ${host.nodeName} -> ${host.hostStatus} (${host.localEndpoint}, ${host.syncMode})`,
      payload: { nodeId: host.nodeId, hostStatus: host.hostStatus, localPort: host.localPort, syncMode: host.syncMode },
    });
    deps.broadcastProjection('WORLDTREE_NODE_HOST_UPDATED');
    res.json({ ...buildPayload(activeTenantId, host.nodeId), receipt });
  });

  // 10. POST replicate a tenant's World Tree snapshot onto a specific local node
  app.post('/api/worldtree-brain/nodes/:nodeId/replicate', (req: Request, res: Response) => {
    const start = Date.now();
    const nodeId = Array.isArray(req.params.nodeId) ? req.params.nodeId[0] : req.params.nodeId;
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId : 'camelot-core';
    syncNodeHostsFromInventory();
    const host = nodeId ? nodeHosts.get(nodeId) : undefined;
    const tenant = tenants.get(tenantId);
    if (!host || !tenant) {
      res.status(404).json({ error: 'Target node host or tenant not found.' });
      return;
    }

    if (!host.hostedTenantIds.includes(tenant.id)) {
      host.hostedTenantIds.push(tenant.id);
      host.storageUsedMb += 26;
    }
    host.replicatedEpochs[tenant.id] = tenant.authorityEpoch;
    host.lastReplicatedAt = nowIso();
    if (host.hostStatus === 'STANDBY') host.hostStatus = 'HOSTING';

    const l4 = tenant.levels.find((l) => l.levelId === 'L4');
    if (l4) {
      l4.recentEvents.unshift({
        id: `evt-rep-${Date.now().toString(36)}`,
        timestamp: host.lastReplicatedAt,
        actor: `Local Replica (${host.nodeName})`,
        action: 'TENANT_REPLICATED',
        summary: `Replicated tenant "${tenant.name}" (Epoch ${tenant.authorityEpoch}) to ${host.localEndpoint}`,
        nodeId: host.nodeId,
      });
    }

    const receipt = deps.appendReceipt({
      tenant: tenant.id,
      actor: host.nodeName,
      action: 'WORLDTREE_NODE_REPLICATED',
      path: `/api/worldtree-brain/nodes/${host.nodeId}/replicate`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Replicated "${tenant.name}" World Tree (Epoch ${tenant.authorityEpoch}) locally to ${host.nodeName} (${host.localEndpoint})`,
      payload: { nodeId: host.nodeId, tenantId: tenant.id, epoch: tenant.authorityEpoch },
    });
    deps.broadcastProjection('WORLDTREE_NODE_REPLICATED');
    res.json({ ...buildPayload(tenant.id, host.nodeId), receipt });
  });

  // 11. GET portable local-host node deployment bundle for standalone offline node boot
  app.get('/api/worldtree-brain/nodes/:nodeId/bundle', (req: Request, res: Response) => {
    const nodeId = Array.isArray(req.params.nodeId) ? req.params.nodeId[0] : req.params.nodeId;
    const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : 'camelot-core';
    syncNodeHostsFromInventory();
    const host = nodeId ? nodeHosts.get(nodeId) : undefined;
    const tenant = tenants.get(tenantId);
    if (!host || !tenant) {
      res.status(404).json({ error: 'Target node host or tenant not found.' });
      return;
    }

    const exportedAt = nowIso();
    const bundleCore = {
      schema: 'camelot-worldtree-local-node-bundle/1',
      exportedAt,
      nodeHost: host,
      localRuntimeCommand: `WORLDTREE_TENANT=${tenant.id} WORLDTREE_NODE=${host.nodeId} PORT=${host.localPort} AIR_GAPPED=${host.hostStatus === 'AIR_GAPPED' ? '1' : '0'} npx tsx server.ts`,
      tenantSnapshot: tenant,
    };
    const checksum = crypto.createHash('sha256').update(JSON.stringify(bundleCore)).digest('hex');
    res.json({
      ...bundleCore,
      sha256: checksum,
    });
  });

  // 12. POST grounded NotebookLM / Open-Notebook synthesis via real server-side @google/genai Interactions API
  app.post('/api/worldtree-brain/synthesize', async (req: Request, res: Response) => {
    const start = Date.now();
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId : 'camelot-core';
    const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : undefined;
    const levelId = req.body?.levelId as WorldTreeLevelId;
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'study_guide';
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const sourceIds = Array.isArray(req.body?.sourceIds) ? (req.body.sourceIds as string[]) : [];

    syncNodeHostsFromInventory();
    const tenant = tenants.get(tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'World Tree tenant not found.' });
      return;
    }
    const host = (nodeId && nodeHosts.get(nodeId)) || nodeHosts.get(tenant.primaryNodeId);

    if (tenant.isolationPolicy === 'AIR_GAPPED' || host?.hostStatus === 'AIR_GAPPED') {
      res.status(403).json({
        error: `Air-Gapped Local Mode is enforced on ${tenant.isolationPolicy === 'AIR_GAPPED' ? `tenant "${tenant.name}"` : `node "${host?.nodeName}"`}. External Gemini NotebookLM synthesis is blocked to guarantee zero cognitive egress.`,
      });
      return;
    }

    if (!hasGeminiKey()) {
      res.status(503).json({
        error:
          'World Tree Gemini NotebookLM synthesis requires GEMINI_API_KEY. Configure it in Settings > Secrets and restart the server.',
      });
      return;
    }

    const level = tenant.levels.find((l) => l.levelId === levelId) ?? tenant.levels[0];
    const allFiles = tenant.levels.flatMap((lvl) =>
      lvl.repositories.flatMap((r) =>
        r.files.map((f) => ({ repoId: r.id, repoSlug: r.slug, branch: r.branch, levelId: lvl.levelId, ...f })),
      ),
    );
    const levelScopedFiles = level.repositories.flatMap((r) =>
      r.files.map((f) => ({ repoId: r.id, repoSlug: r.slug, branch: r.branch, levelId: level.levelId, ...f })),
    );
    const chosenFiles =
      sourceIds.length > 0
        ? allFiles.filter((f) => sourceIds.includes(f.id))
        : levelScopedFiles.slice(0, 6);

    const contextBlock = chosenFiles
      .map(
        (f, idx) =>
          `[Source ${idx + 1}: ${f.title} (${f.repoSlug}@${f.branch} :: ${f.path})]\n${f.content.slice(0, 1800)}`,
      )
      .join('\n\n---\n\n');

    const modeInstructions: Record<string, string> = {
      study_guide:
        'Produce a crisp, structured Study Guide with Key Architecture Concepts, Verification Invariants, and 3 Operator Review Questions grounded strictly in the provided sources. Cite inline using exact tokens like [Source 1] or [Source 2].',
      qa: 'Answer the operator question directly using only grounded citations from the provided repository sources. Cite inline using exact tokens like [Source 1], [Source 2].',
      architecture_brief:
        'Produce a concise Executive Architecture Brief covering System Boundaries, Risk Controls, Dependencies, and Recommended Next Actions. Cite inline using exact tokens like [Source 1], [Source 2].',
      audio_overview:
        'Write a crisp, natural 6-turn Dual-Host Audio Overview dialogue between "Merlin" and "Anya" discussing the provided repository sources. Format EVERY line strictly as "Merlin: ..." or "Anya: ..." with no markdown headings or bullet points so it can be sent directly to Dual-Host TTS.',
    };

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Tenant: ${tenant.name} (${tenant.slug})\nLocal Host Node: ${host?.nodeName ?? tenant.primaryNodeId}\nWorld Tree Level: ${level.levelId} — ${level.name}\n\nRepository Sources:\n${contextBlock || '(No files selected on this level.)'}\n\nOperator Prompt: ${prompt || 'Synthesize the active repository sources for this World Tree stratum.'}`,
        system_instruction: `You are the Camelot-OS World Tree Cloud-Brain synthesizer bridging Mind 1 (Gemini NotebookLM, authority: false) and Mind 2 (Open-Notebooks, sovereign local truth). ${modeInstructions[mode] ?? modeInstructions.study_guide}`,
        store: false,
      });

      const output = (interaction.output_text ?? '').trim();
      const receipt = deps.appendReceipt({
        tenant: tenant.id,
        actor: `Gemini NotebookLM (${level.levelId})`,
        action: 'WORLDTREE_SYNTHESIS_COMPLETED',
        path: '/api/worldtree-brain/synthesize',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Synthesized ${mode} for "${tenant.name}" ${level.levelId} from ${chosenFiles.length} repository sources`,
        payload: { tenantId: tenant.id, levelId: level.levelId, mode, sources: chosenFiles.length },
      });

      res.json({
        model: 'gemini-4-hydrogen',
        mode,
        levelId: level.levelId,
        tenantId: tenant.id,
        nodeId: host?.nodeId ?? tenant.primaryNodeId,
        sourcesUsed: chosenFiles.map((f, idx) => ({
          citationIndex: idx + 1,
          id: f.id,
          title: f.title,
          path: f.path,
          repoId: f.repoId,
          repoSlug: f.repoSlug,
          levelId: f.levelId,
        })),
        output,
        receipt,
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'World Tree Gemini NotebookLM Synthesis');
      deps.appendReceipt({
        tenant: tenant.id,
        actor: `Gemini NotebookLM (${level.levelId})`,
        action: 'WORLDTREE_SYNTHESIS_FAILED',
        path: '/api/worldtree-brain/synthesize',
        status: 'FAILURE',
        durationMs: Date.now() - start,
        summary: formatted.message,
        payload: { tenantId: tenant.id, levelId: level.levelId, mode },
      });
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 13. POST generate Dual-Host Audio Overview WAV directly from World Tree sources or an existing script
  app.post('/api/worldtree-brain/audio-overview', async (req: Request, res: Response) => {
    const start = Date.now();
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId : 'camelot-core';
    const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : undefined;
    const levelId = req.body?.levelId as WorldTreeLevelId;
    const sourceIds = Array.isArray(req.body?.sourceIds) ? (req.body.sourceIds as string[]) : [];
    const providedScript = typeof req.body?.scriptText === 'string' ? req.body.scriptText.trim() : '';
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';

    syncNodeHostsFromInventory();
    const tenant = tenants.get(tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'World Tree tenant not found.' });
      return;
    }
    const host = (nodeId && nodeHosts.get(nodeId)) || nodeHosts.get(tenant.primaryNodeId);
    if (tenant.isolationPolicy === 'AIR_GAPPED' || host?.hostStatus === 'AIR_GAPPED') {
      res.status(403).json({
        error: 'Air-Gapped Local Mode is enforced. Cloud Dual-Host Audio Overview generation is blocked.',
      });
      return;
    }
    if (!hasGeminiKey()) {
      res.status(503).json({
        error: 'Audio Overview synthesis requires GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const level = tenant.levels.find((l) => l.levelId === levelId) ?? tenant.levels[0];
    const allFiles = tenant.levels.flatMap((lvl) =>
      lvl.repositories.flatMap((r) =>
        r.files.map((f) => ({ repoId: r.id, repoSlug: r.slug, branch: r.branch, levelId: lvl.levelId, ...f })),
      ),
    );
    const levelScopedFiles = level.repositories.flatMap((r) =>
      r.files.map((f) => ({ repoId: r.id, repoSlug: r.slug, branch: r.branch, levelId: level.levelId, ...f })),
    );
    const chosenFiles =
      sourceIds.length > 0
        ? allFiles.filter((f) => sourceIds.includes(f.id))
        : levelScopedFiles.slice(0, 6);

    try {
      let scriptText: string = providedScript;
      if (!scriptText) {
        const contextBlock = chosenFiles
          .map(
            (f, idx) =>
              `[Source ${idx + 1}: ${f.title} (${f.repoSlug} :: ${f.path})]\n${f.content.slice(0, 1400)}`,
          )
          .join('\n\n---\n\n');

        const scriptInteraction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: `Tenant: ${tenant.name}\nStratum: ${level.levelId} — ${level.name}\n\nSources:\n${contextBlock || '(General World Tree workspace overview)'}\n\nFocus: ${prompt || 'Summarize the key takeaways, architecture contracts, and notable details cleanly.'}`,
          system_instruction:
            'Write a crisp, natural 6-turn Dual-Host Audio Overview podcast script between "Merlin" and "Anya" discussing the provided notebook sources. Format EVERY line strictly as "Merlin: ..." or "Anya: ..." with 1-2 engaging sentences per turn and no markdown formatting.',
          store: false,
        });
        scriptText = String(
          (scriptInteraction as { output_text?: string }).output_text ?? '',
        ).trim();
      }

      const turns: Array<{ speaker: string; text: string }> = scriptText
        .split('\n')
        .map((line: string) => line.trim())
        .filter((line: string) => line.includes(':'))
        .slice(0, 8)
        .map((line: string, idx: number) => {
          const colon = line.indexOf(':');
          const rawSpeaker = line.slice(0, colon).trim().toLowerCase();
          const speaker = rawSpeaker.includes('anya')
            ? 'Anya'
            : rawSpeaker.includes('merlin')
              ? 'Merlin'
              : idx % 2 === 0
                ? 'Merlin'
                : 'Anya';
          const text = line.slice(colon + 1).replace(/[*_`#]/g, '').trim();
          return { speaker, text };
        })
        .filter((t) => t.text.length > 0);

      if (turns.length === 0) {
        res.status(422).json({ error: 'Could not extract speaker dialogue turns for Audio Overview.' });
        return;
      }

      const inputBlocks = turns.map((turn) => ({
        type: 'text' as const,
        text: `${turn.speaker}: ${turn.text}`,
        annotations: [
          {
            type: 'speech_metadata' as const,
            speaker: turn.speaker,
            style:
              turn.speaker === 'Merlin'
                ? 'Clear, warm analytical host presenting research insights'
                : 'Sharp, engaged co-host highlighting architecture takeaways',
          },
        ],
      }));

      const ttsInteraction = await ttsAi.interactions.create({
        model: 'gemini-3.8-flash-tts',
        input: inputBlocks,
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: {
            speakers: [
              { speaker: 'Merlin', voice: 'Charon' },
              { speaker: 'Anya', voice: 'Aoede' },
            ],
          },
        },
        store: false,
      } as never);

      const audioObj = (ttsInteraction as { output_audio?: { data?: string; mime_type?: string } }).output_audio;
      const audioBase64 = audioObj?.data || '';
      const mimeType = audioObj?.mime_type || 'audio/wav';

      if (!audioBase64) {
        res.status(502).json({ error: 'Gemini Dual-Host TTS did not return an audio waveform.' });
        return;
      }

      const receipt = deps.appendReceipt({
        tenant: tenant.id,
        actor: 'Merlin & Anya (Audio Overview)',
        action: 'WORLDTREE_AUDIO_OVERVIEW_SYNTHESIZED',
        path: '/api/worldtree-brain/audio-overview',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Generated Dual-Host Audio Overview (${turns.length} turns) for "${tenant.name}" ${level.levelId}`,
        payload: { tenantId: tenant.id, levelId: level.levelId, turns: turns.length },
      });

      res.json({
        model: 'gemini-3.8-flash-tts',
        scriptModel: 'gemini-4-hydrogen',
        mimeType,
        audioBase64,
        scriptText: turns.map((t) => `${t.speaker}: ${t.text}`).join('\n'),
        turns,
        sourcesUsed: chosenFiles.map((f, idx) => ({
          citationIndex: idx + 1,
          id: f.id,
          title: f.title,
          path: f.path,
          repoId: f.repoId,
          repoSlug: f.repoSlug,
          levelId: f.levelId,
        })),
        receipt,
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'World Tree Dual-Host Audio Overview');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const sanitizeStr = (value: unknown, fallback: string, maxLen: number): string => {
    if (typeof value !== 'string') return fallback;
    const trimmed = value.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  };

  // 14. POST Grill With Me — Multi-turn adversarial design interview grounded in Skills Notebook sources
  app.post('/api/worldtree-brain/skills/grill', async (req: Request, res: Response) => {
    const start = Date.now();
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId : 'camelot-core';
    const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : undefined;
    const focusArea = sanitizeStr(req.body?.focusArea, 'Entire Camelot-OS UI', 140);
    const compileVerdict = Boolean(req.body?.compileVerdict);
    const sourceIds = Array.isArray(req.body?.sourceIds) ? (req.body.sourceIds as string[]) : [];
    const transcript = Array.isArray(req.body?.transcript)
      ? (req.body.transcript as Array<{ role?: string; text?: string; branch?: string }>).slice(-16)
      : [];
    const resolvedDecisions = Array.isArray(req.body?.resolvedDecisions)
      ? (req.body.resolvedDecisions as Array<{ branch?: string; decision?: string; rationale?: string }>).slice(-20)
      : [];

    syncNodeHostsFromInventory();
    const tenant = tenants.get(tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'World Tree tenant not found.' });
      return;
    }
    const host = (nodeId && nodeHosts.get(nodeId)) || nodeHosts.get(tenant.primaryNodeId);
    if (tenant.isolationPolicy === 'AIR_GAPPED' || host?.hostStatus === 'AIR_GAPPED') {
      res.status(403).json({
        error: 'Air-Gapped Local Mode is enforced. Cloud Gemini Skills Studio execution is blocked.',
      });
      return;
    }
    if (!hasGeminiKey()) {
      res.status(503).json({
        error:
          'Skills Notebook Grill With Me requires GEMINI_API_KEY. Configure it in Settings > Secrets and restart the server.',
      });
      return;
    }

    const allFiles = tenant.levels.flatMap((lvl) =>
      lvl.repositories.flatMap((r) =>
        r.files.map((f) => ({ repoId: r.id, repoSlug: r.slug, branch: r.branch, levelId: lvl.levelId, ...f })),
      ),
    );
    const skillsRepoFiles = allFiles.filter((f) => f.repoSlug.includes('skills-notebook'));
    const chosenFiles =
      sourceIds.length > 0
        ? allFiles.filter((f) => sourceIds.includes(f.id))
        : skillsRepoFiles.length > 0
          ? skillsRepoFiles
          : allFiles.slice(0, 6);

    const contextBlock = chosenFiles
      .map(
        (f, idx) =>
          `[Source ${idx + 1}: ${f.title} (${f.path})]\n${f.content.slice(0, 2200)}`,
      )
      .join('\n\n---\n\n');

    const transcriptText = transcript
      .map((turn, i) => `${i + 1}. [${turn.role === 'user' ? 'Operator' : 'Griller'}] ${turn.text ?? ''}`)
      .join('\n');

    const decisionsText = resolvedDecisions
      .map((d, i) => `- ${i + 1}. ${d.branch ?? 'Branch'}: ${d.decision ?? ''} (${d.rationale ?? ''})`)
      .join('\n');

    try {
      if (compileVerdict) {
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          input: `Focus Scope: ${focusArea}\n\nNotebookLM Skills Sources:\n${contextBlock}\n\nGrill Transcript:\n${transcriptText || '(Single-pass audit requested.)'}\n\nResolved Decisions:\n${decisionsText || '(None locked yet.)'}\n\nCompile a crisp, opinionated Markdown "Grill With Me — Design Verdict & Action Spec" synthesizing all resolved decisions, unresolved risks, and Apple HIG alignment actions. Cite sources inline as [Source 1], [Source 2], etc.`,
          system_instruction:
            'You are the Camelot-OS NotebookLM Skills Notebook executing the "Grill With Me" skill combined with Apple Design HIG craft. Write a crisp, senior-architect Markdown verdict grounded strictly in the provided notebook sources and interview transcript.',
          store: false,
        });

        const verdictMarkdown = (interaction.output_text ?? '').trim();
        const receipt = deps.appendReceipt({
          tenant: tenant.id,
          actor: 'Skills Notebook (Grill With Me)',
          action: 'WORLDTREE_SKILL_GRILL_VERDICT',
          path: '/api/worldtree-brain/skills/grill',
          status: 'SUCCESS',
          durationMs: Date.now() - start,
          summary: `Compiled Grill With Me Design Verdict for "${focusArea}" from ${chosenFiles.length} notebook sources`,
          payload: { focusArea, sources: chosenFiles.length, decisions: resolvedDecisions.length },
        });

        res.json({
          model: 'gemini-helium',
          compileVerdict: true,
          verdictMarkdown,
          sourcesUsed: chosenFiles.map((f, idx) => ({
            citationIndex: idx + 1,
            id: f.id,
            title: f.title,
            path: f.path,
            repoId: f.repoId,
            repoSlug: f.repoSlug,
            levelId: f.levelId,
          })),
          receipt,
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Focus Scope: ${focusArea}\n\nNotebookLM Skills Sources:\n${contextBlock}\n\nConversation So Far:\n${transcriptText || '(Turn 1: Begin grilling the operator on the highest-leverage UX, visual hierarchy, or architecture ambiguity for this scope.)'}\n\nAlready Resolved Decisions:\n${decisionsText || '(None yet.)'}\n\nAsk ONE razor-sharp, non-obvious next question down the decision tree. Provide 3 concise clickable option stances, identify your recommended stance, extract a newlyResolved decision if the operator just answered a previous question, and list 2-4 remaining open branches.`,
        system_instruction:
          'You are the Camelot-OS NotebookLM Skills Notebook running the "Grill With Me" skill alongside the "Apple Design Skill". Be incisive, constructive, and concrete. Ask exactly ONE sharp question per turn grounded in the provided notebook sources.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              branchTitle: { type: 'string' },
              question: { type: 'string' },
              rationale: { type: 'string' },
              recommendedOption: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              newlyResolvedBranch: { type: 'string' },
              newlyResolvedDecision: { type: 'string' },
              newlyResolvedRationale: { type: 'string' },
              remainingBranches: { type: 'array', items: { type: 'string' } },
              citationIndices: { type: 'array', items: { type: 'integer' } },
            },
            required: [
              'branchTitle',
              'question',
              'rationale',
              'recommendedOption',
              'options',
              'remainingBranches',
              'citationIndices',
            ],
          },
        },
      });

      const raw = (interaction.output_text ?? '{}').trim();
      const parsed = JSON.parse(raw) as {
        branchTitle: string;
        question: string;
        rationale: string;
        recommendedOption: string;
        options: string[];
        newlyResolvedBranch?: string;
        newlyResolvedDecision?: string;
        newlyResolvedRationale?: string;
        remainingBranches: string[];
        citationIndices: number[];
      };

      const receipt = deps.appendReceipt({
        tenant: tenant.id,
        actor: 'Skills Notebook (Grill With Me)',
        action: 'WORLDTREE_SKILL_GRILL_TURN',
        path: '/api/worldtree-brain/skills/grill',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Grill With Me probed "${parsed.branchTitle}" for "${focusArea}"`,
        payload: { focusArea, branchTitle: parsed.branchTitle, sources: chosenFiles.length },
      });

      res.json({
        model: 'gemini-helium',
        turn: {
          branchTitle: parsed.branchTitle,
          question: parsed.question,
          rationale: parsed.rationale,
          recommendedOption: parsed.recommendedOption,
          options: Array.isArray(parsed.options) ? parsed.options.slice(0, 4) : [],
          newlyResolved:
            parsed.newlyResolvedBranch && parsed.newlyResolvedDecision
              ? {
                  branch: parsed.newlyResolvedBranch,
                  decision: parsed.newlyResolvedDecision,
                  rationale: parsed.newlyResolvedRationale || '',
                }
              : null,
          remainingBranches: Array.isArray(parsed.remainingBranches)
            ? parsed.remainingBranches.slice(0, 5)
            : [],
          citationIndices: Array.isArray(parsed.citationIndices)
            ? parsed.citationIndices.filter((n) => Number.isInteger(n) && n >= 1 && n <= chosenFiles.length)
            : [],
        },
        sourcesUsed: chosenFiles.map((f, idx) => ({
          citationIndex: idx + 1,
          id: f.id,
          title: f.title,
          path: f.path,
          repoId: f.repoId,
          repoSlug: f.repoSlug,
          levelId: f.levelId,
        })),
        receipt,
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Skills Notebook Grill With Me');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 15. POST Apple Design Skill — Structured Apple HIG UI Critique grounded in Skills Notebook sources
  app.post('/api/worldtree-brain/skills/critique', async (req: Request, res: Response) => {
    const start = Date.now();
    const tenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId : 'camelot-core';
    const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId : undefined;
    const targetScope = sanitizeStr(req.body?.targetScope, 'Entire Camelot-OS UI', 140);
    const customSpec = sanitizeStr(req.body?.customSpec, '', 2400);
    const sourceIds = Array.isArray(req.body?.sourceIds) ? (req.body.sourceIds as string[]) : [];

    syncNodeHostsFromInventory();
    const tenant = tenants.get(tenantId);
    if (!tenant) {
      res.status(404).json({ error: 'World Tree tenant not found.' });
      return;
    }
    const host = (nodeId && nodeHosts.get(nodeId)) || nodeHosts.get(tenant.primaryNodeId);
    if (tenant.isolationPolicy === 'AIR_GAPPED' || host?.hostStatus === 'AIR_GAPPED') {
      res.status(403).json({
        error: 'Air-Gapped Local Mode is enforced. Cloud Gemini Apple Design critique is blocked.',
      });
      return;
    }
    if (!hasGeminiKey()) {
      res.status(503).json({
        error:
          'Apple Design Skill Critique requires GEMINI_API_KEY. Configure it in Settings > Secrets and restart the server.',
      });
      return;
    }

    const allFiles = tenant.levels.flatMap((lvl) =>
      lvl.repositories.flatMap((r) =>
        r.files.map((f) => ({ repoId: r.id, repoSlug: r.slug, branch: r.branch, levelId: lvl.levelId, ...f })),
      ),
    );
    const skillsRepoFiles = allFiles.filter((f) => f.repoSlug.includes('skills-notebook'));
    const chosenFiles =
      sourceIds.length > 0
        ? allFiles.filter((f) => sourceIds.includes(f.id))
        : skillsRepoFiles.length > 0
          ? skillsRepoFiles
          : allFiles.slice(0, 6);

    const contextBlock = chosenFiles
      .map(
        (f, idx) =>
          `[Source ${idx + 1}: ${f.title} (${f.path})]\n${f.content.slice(0, 2200)}`,
      )
      .join('\n\n---\n\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Target UI Scope: ${targetScope}\n${customSpec ? `Operator Notes / Spec:\n${customSpec}\n` : ''}\nNotebookLM Skills Sources:\n${contextBlock}\n\nRun a rigorous Apple Design Skill (Human Interface Guidelines) critique across the 5 pillars: Clarity, Deference, Depth & Vibrancy, Typography & Hierarchy, and Motion & Ergonomics. Do NOT invent fake numeric scores—deliver honest qualitative posture verdicts ("Strong", "Refine", or "Priority Fix"), crisp observations, and concrete implementation changes grounded in the provided sources.`,
        system_instruction:
          'You are a Principal Apple Human Interface Designer executing the Apple Design Skill inside Camelot-OS NotebookLM Skills Notebook. Ground every finding in the provided notebook sources and cite source indices accurately.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              executiveSummary: { type: 'string' },
              pillars: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    pillar: { type: 'string' },
                    posture: { type: 'string' },
                    observation: { type: 'string' },
                    concreteChanges: { type: 'array', items: { type: 'string' } },
                    citationIndices: { type: 'array', items: { type: 'integer' } },
                  },
                  required: ['pillar', 'posture', 'observation', 'concreteChanges', 'citationIndices'],
                },
              },
              topPriorities: { type: 'array', items: { type: 'string' } },
            },
            required: ['executiveSummary', 'pillars', 'topPriorities'],
          },
        },
      });

      const raw = (interaction.output_text ?? '{}').trim();
      const parsed = JSON.parse(raw) as {
        executiveSummary: string;
        pillars: Array<{
          pillar: string;
          posture: string;
          observation: string;
          concreteChanges: string[];
          citationIndices: number[];
        }>;
        topPriorities: string[];
      };

      const pillars = (parsed.pillars ?? []).slice(0, 5).map((p) => ({
        pillar: p.pillar,
        posture: p.posture,
        observation: p.observation,
        concreteChanges: Array.isArray(p.concreteChanges) ? p.concreteChanges.slice(0, 4) : [],
        citationIndices: Array.isArray(p.citationIndices)
          ? p.citationIndices.filter((n) => Number.isInteger(n) && n >= 1 && n <= chosenFiles.length)
          : [],
      }));

      const markdownReport = [
        `# Apple Design Skill Critique — ${targetScope}`,
        '',
        parsed.executiveSummary,
        '',
        '## Top Priorities',
        ...(parsed.topPriorities ?? []).map((item, idx) => `${idx + 1}. ${item}`),
        '',
        '## Human Interface Guidelines Breakdown',
        ...pillars.flatMap((p) => [
          `### ${p.pillar} · ${p.posture}`,
          `${p.observation} ${p.citationIndices.map((i) => `[Source ${i}]`).join(' ')}`.trim(),
          ...p.concreteChanges.map((c) => `- ${c}`),
          '',
        ]),
      ].join('\n');

      const receipt = deps.appendReceipt({
        tenant: tenant.id,
        actor: 'Skills Notebook (Apple Design Skill)',
        action: 'WORLDTREE_SKILL_APPLE_CRITIQUE',
        path: '/api/worldtree-brain/skills/critique',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Completed Apple Design HIG critique for "${targetScope}" grounded in ${chosenFiles.length} notebook sources`,
        payload: { targetScope, pillars: pillars.length, sources: chosenFiles.length },
      });

      res.json({
        model: 'gemini-helium',
        targetScope,
        executiveSummary: parsed.executiveSummary,
        pillars,
        topPriorities: Array.isArray(parsed.topPriorities) ? parsed.topPriorities.slice(0, 5) : [],
        markdownReport,
        sourcesUsed: chosenFiles.map((f, idx) => ({
          citationIndex: idx + 1,
          id: f.id,
          title: f.title,
          path: f.path,
          repoId: f.repoId,
          repoSlug: f.repoSlug,
          levelId: f.levelId,
        })),
        receipt,
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Skills Notebook Apple Design Critique');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });
}
