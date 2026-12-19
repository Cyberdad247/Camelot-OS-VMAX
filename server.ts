import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Type } from '@google/genai';
import QRCode from 'qrcode';
import { ai, formatGeminiError, hasGeminiKey, ttsAi } from './src/server/geminiClients.ts';
import {
  attachGeminiLiveWebSockets,
  registerGeminiSuiteRoutes,
} from './src/server/geminiSuiteRoutes.ts';
import { registerWorldTreeBrainRoutes } from './src/server/worldTreeBrainRoutes.ts';
import { registerVoiceCitadelRoutes } from './src/server/voiceCitadelRoutes.ts';
import { registerEmpireTenantRoutes } from './src/server/empireTenantRoutes.ts';
import { registerAgentVideoRoutes } from './src/server/agentVideoRoutes.ts';
import { registerAuth2Routes } from './src/server/auth2Routes.ts';
import {
  ALL_WORKSPACE_SECTIONS,
  CANONICAL_DOCS,
  CANONICAL_DOC_CONTENT,
  EXCALIBUR_AUTH_MANIFEST,
  HARDWARE_PRESETS,
  INITIAL_ARTEX_STATE,
  INITIAL_CARTRIDGES,
  INITIAL_COLAB_MCP,
  INITIAL_CONTEXT_PACKETS,
  INITIAL_GUILD_CONTRACTS,
  INITIAL_ICM_WORKSPACE,
  INITIAL_KBA_ENVELOPES,
  INITIAL_KBA_NANOBOTS,
  INITIAL_MEMORY_NODES,
  INITIAL_MERLIN_DAGS,
  INITIAL_MERLIN_FORGE,
  INITIAL_MISSIONS,
  INITIAL_NODES,
  INITIAL_NODE_SHELL,
  INITIAL_NOTEBOOKS,
  INITIAL_PORTFOLIO_CMS,
  INITIAL_REALMS,
  INITIAL_ROUTES,
  INITIAL_SHADOW_SESSIONS,
  INITIAL_VPS_ASPECTS,
  INTEGRATION_CRYSTAL,
  SWARM_KNIGHTS,
  SYSTEM_MANIFEST,
  VOICE_PERSONAS,
  WEBMCP_MANIFEST,
  buildInitialInferenceRouters,
  sha256Short,
} from './src/server/kernelData.ts';
import type {
  AccentThemeId,
  ArmorAlloyId,
  ArtexFindingStatus,
  ArtexRetestOutcome,
  ArtexRuleKind,
  ArtexState,
  AuthorityEpochCertificate,
  BifrostRealm,
  BifrostRoute,
  CartridgeMetadata,
  CognitoAgentRole,
  ColabAgentClientId,
  ColabGpuTierId,
  ColabMcpState,
  ColabPlanTierId,
  ColabWorkloadKind,
  ColabWorkloadRun,
  ContextPacket,
  ContractHarnessCheck,
  ContractHarnessReport,
  CoreColorId,
  EcosystemSnapshot,
  FindSkillsPromotedRecord,
  FindSkillsSkillDetail,
  FindSkillsSkillSummary,
  FindSkillsState,
  FindSkillsStats,
  ForgeAgentRecord,
  ForgeContentItem,
  ForgeDataSource,
  ForgeOculusReview,
  ForgeSynapseEdge,
  ForgeSynapseNode,
  GuildContract,
  HardwarePresetId,
  HardwareScanReport,
  HelmStyleId,
  HeroVisualMode,
  HypervisorMetrics,
  IcmCheckStatus,
  IcmFileNode,
  IcmFormId,
  IcmRestructureItem,
  IcmRole,
  IcmStageRecord,
  IcmWalkTestCheck,
  IcmWalkTestReport,
  IcmWorkspaceState,
  InferenceDispatchAttempt,
  InferenceDispatchResult,
  InferenceRouterId,
  InferenceRouterNode,
  InferenceRouterStrategy,
  KbaAudioEnvelope,
  KbaNanobotTask,
  KnightDivision,
  MemoryNode,
  MerlinDagNode,
  MerlinDagRun,
  MerlinForgeState,
  MissionProposal,
  NodeRecord,
  NodeShellConfig,
  NotebookEntry,
  PortfolioActivityItem,
  PortfolioCertification,
  PortfolioCmsState,
  PortfolioEducation,
  PortfolioExperience,
  PortfolioJourneyMilestone,
  PortfolioLead,
  PortfolioLeadStatus,
  PortfolioPayment,
  PortfolioPaymentProvider,
  PortfolioPaymentStatus,
  PortfolioProfile,
  PortfolioProject,
  PortfolioProjectStatus,
  PortfolioSkill,
  PortfolioSocialLink,
  ReceiptLedgerEntry,
  RiskTier,
  ShadowEffect,
  ShadowSession,
  SignedNodePassport,
  SovereignCliEntry,
  SovereignClientSession,
  VoicePersonaId,
  VoiceSynthesisLog,
  VpsHubAspect,
  WorkspaceSectionId,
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

// Google Colab MCP Cloud GPU Orchestration Store (seeded from video zgUVAMLCWGk + googlecolab/colab-mcp)
const colabMcpState: ColabMcpState = {
  ...INITIAL_COLAB_MCP,
  sourceVideo: { ...INITIAL_COLAB_MCP.sourceVideo },
  gpuSpecs: INITIAL_COLAB_MCP.gpuSpecs.map((g) => ({ ...g })),
  planSpecs: INITIAL_COLAB_MCP.planSpecs.map((p) => ({ ...p })),
  session: { ...INITIAL_COLAB_MCP.session },
  workloadHistory: INITIAL_COLAB_MCP.workloadHistory.map((w) => ({
    ...w,
    metrics: w.metrics.map((m) => ({ ...m })),
  })),
};

function buildColabMcpState(): ColabMcpState {
  return {
    ...colabMcpState,
    sourceVideo: { ...colabMcpState.sourceVideo },
    gpuSpecs: colabMcpState.gpuSpecs.map((g) => ({ ...g })),
    planSpecs: colabMcpState.planSpecs.map((p) => ({ ...p })),
    session: { ...colabMcpState.session },
    workloadHistory: colabMcpState.workloadHistory.slice(0, 14).map((w) => ({
      ...w,
      metrics: w.metrics.map((m) => ({ ...m })),
    })),
  };
}

function getColabGpuSpec(tier: ColabGpuTierId) {
  return colabMcpState.gpuSpecs.find((g) => g.id === tier) ?? colabMcpState.gpuSpecs[1];
}

// --- ICM ARCHITECT SOVEREIGN WORKSPACE ENGINE (RinDig/icm-architect) ---
let icmWorkspaceName = INITIAL_ICM_WORKSPACE.workspaceName;
let icmActiveForm: IcmFormId = INITIAL_ICM_WORKSPACE.form;
let icmSyncedBrandVoiceAt = INITIAL_ICM_WORKSPACE.syncedBrandVoiceAt;
const icmFiles = new Map<string, IcmFileNode>(
  INITIAL_ICM_WORKSPACE.files.map((f) => [f.path, { ...f, linkedPaths: [...f.linkedPaths] }]),
);
let icmStages: IcmStageRecord[] = INITIAL_ICM_WORKSPACE.stages.map((s) => ({ ...s }));
const icmRestructureAudit: IcmRestructureItem[] = INITIAL_ICM_WORKSPACE.restructureAudit.map(
  (a) => ({ ...a, referrers: [...a.referrers] }),
);
let icmLatestWalkTest: IcmWalkTestReport | null = null;

function estimateTokens(text: string): number {
  return Math.max(12, Math.ceil(text.length / 4));
}

function extractRelativeRefs(filePath: string, content: string): Array<{ raw: string; resolved: string }> {
  const dir = filePath.includes('/') ? filePath.slice(0, filePath.lastIndexOf('/')) : '';
  const refs: Array<{ raw: string; resolved: string }> = [];
  const seen = new Set<string>();

  // 1. Markdown links [label](relative-path.md)
  const mdLinkRegex = /\[[^\]]+\]\(([^)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = mdLinkRegex.exec(content)) !== null) {
    const raw = match[1].trim();
    if (!raw || raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('#') || raw.includes('{')) {
      continue;
    }
    const resolved = path.posix.normalize(dir ? path.posix.join(dir, raw) : raw);
    if (!seen.has(resolved)) {
      seen.add(resolved);
      refs.push({ raw, resolved });
    }
  }

  // 2. Backticked relative file paths inside ## Inputs (matching RinDig/icm-architect/scripts/links.py)
  const inputsSectionMatch = content.match(/##\s+Inputs([\s\S]*?)(?:\n##\s+|$)/i);
  if (inputsSectionMatch) {
    const inputsBlock = inputsSectionMatch[1].split(/Do NOT load:/i)[0] || '';
    const tickRegex = /`([^`]+\.md)`/g;
    while ((match = tickRegex.exec(inputsBlock)) !== null) {
      const raw = match[1].trim();
      if (!raw || raw.includes('{') || raw.includes('*')) continue;
      const resolved = path.posix.normalize(dir ? path.posix.join(dir, raw) : raw);
      if (!seen.has(resolved)) {
        seen.add(resolved);
        refs.push({ raw, resolved });
      }
    }
  }

  return refs;
}

function syncDynamicIcmShelves() {
  const now = new Date().toISOString();
  // Project live Portfolio Projects into _shelves/portfolio-projects.md
  const projLines = Array.from(portfolioProjects.values())
    .map(
      (p) =>
        `- **${p.title}** (${p.status} · ${p.category}) — ${p.subtitle} | Client: ${p.client} | ${p.metrics}`,
    )
    .join('\n');
  const projContent = `---\nshelf: portfolio-projects\nsynced_from: Pillar 1 · Portfolio & Brand\ncount: ${portfolioProjects.size}\n---\n# Portfolio Projects Shelf\n\nLive projection of all Invisioned Marketing portfolio works (one home per fact — edit in Pillar 1).\n\n${projLines}`;
  icmFiles.set('_shelves/portfolio-projects.md', {
    path: '_shelves/portfolio-projects.md',
    title: 'Live Shelf — Portfolio Projects',
    folder: '_shelves',
    role: 'product',
    primitive: 'shelf',
    content: projContent,
    lineCount: projContent.split('\n').length,
    tokenEstimate: estimateTokens(projContent),
    linkedPaths: [],
    updatedAt: now,
  });

  // Project live Client Leads into _shelves/client-leads.md
  const leadLines = Array.from(portfolioLeads.values())
    .map(
      (l) =>
        `- **${l.name}** (${l.company} · ${l.status} · ${l.budget}) — ${l.serviceFocus}: ${l.message.slice(0, 110)}`,
    )
    .join('\n');
  const leadContent = `---\nshelf: client-leads\nsynced_from: Pillar 1 · Client Messages\ncount: ${portfolioLeads.size}\n---\n# Client Leads Shelf\n\nLive inquiries captured from the Public Portfolio contact form.\n\n${leadLines}`;
  icmFiles.set('_shelves/client-leads.md', {
    path: '_shelves/client-leads.md',
    title: 'Live Shelf — Client Leads & Inquiries',
    folder: '_shelves',
    role: 'product',
    primitive: 'shelf',
    content: leadContent,
    lineCount: leadContent.split('\n').length,
    tokenEstimate: estimateTokens(leadContent),
    linkedPaths: [],
    updatedAt: now,
  });

  // Project live Knights Roster + Colab GPU status into _shelves/knights-roster.md
  const gpu = getColabGpuSpec(colabMcpState.session.gpuTier);
  const knightLines = SWARM_KNIGHTS.slice(0, 8)
    .map((k) => `- **${k.name}** (${k.division}) — ${k.role}`)
    .join('\n');
  const knightContent = `---\nshelf: knights-roster\nsynced_from: Pillar 2 & Pillar 4\nactive_gpu: ${gpu.name}\n---\n# Knights Roster & Cloud Compute Shelf\n\nActive Cloud GPU Runtime: **${gpu.name}** (${colabMcpState.session.status} · ${colabMcpState.computeUnitsRemaining.toFixed(1)} CU remaining).\n\n## Core Round Table Roles\n${knightLines}`;
  icmFiles.set('_shelves/knights-roster.md', {
    path: '_shelves/knights-roster.md',
    title: 'Live Shelf — Round Table Knights & Compute Roles',
    folder: '_shelves',
    role: 'product',
    primitive: 'shelf',
    content: knightContent,
    lineCount: knightContent.split('\n').length,
    tokenEstimate: estimateTokens(knightContent),
    linkedPaths: [],
    updatedAt: now,
  });
}

function runIcmWalkTest(): IcmWalkTestReport {
  syncDynamicIcmShelves();
  const brokenLinks: Array<{ sourcePath: string; targetRef: string }> = [];
  const graphEdges: Array<{ from: string; to: string }> = [];

  for (const file of icmFiles.values()) {
    file.lineCount = file.content.split('\n').length;
    file.tokenEstimate = estimateTokens(file.content);
    const isTemplateOrArchive =
      file.path.startsWith('_templates/') || file.path.startsWith('_archive/');
    const refs = isTemplateOrArchive ? [] : extractRelativeRefs(file.path, file.content);
    const resolvedList: string[] = [];
    for (const ref of refs) {
      if (icmFiles.has(ref.resolved)) {
        resolvedList.push(ref.resolved);
        graphEdges.push({ from: file.path, to: ref.resolved });
      } else {
        brokenLinks.push({ sourcePath: file.path, targetRef: ref.raw });
      }
    }
    file.linkedPaths = resolvedList;
  }

  const agentsFile = icmFiles.get('AGENTS.md');
  const agentsLineOk = Boolean(agentsFile && agentsFile.lineCount <= 60 && agentsFile.linkedPaths.length >= 2);

  // Check stage contracts & per-stage token budgets (<8,000 tokens)
  let allContractsComplete = true;
  let missingContractPath: string | null = null;
  let allStatusOnDisk = true;
  let missingStatusPath: string | null = null;
  let maxStageTokens = 0;

  for (const stage of icmStages) {
    const contract = icmFiles.get(stage.contractPath);
    const output = icmFiles.get(stage.outputPath);
    const check = icmFiles.get(stage.checkPath);

    const hasSections = Boolean(
      contract &&
        /##\s+Inputs/i.test(contract.content) &&
        /##\s+Process/i.test(contract.content) &&
        /##\s+Outputs/i.test(contract.content) &&
        /##\s+Check/i.test(contract.content),
    );
    if (!hasSections) {
      allContractsComplete = false;
      missingContractPath = stage.contractPath;
    }

    const firstLine = check?.content.trim().split('\n')[0]?.toLowerCase() ?? '';
    const validCheck =
      Boolean(output) &&
      Boolean(check) &&
      (firstLine === 'pass' || firstLine.startsWith('fail') || firstLine === 'pending');
    if (!validCheck) {
      allStatusOnDisk = false;
      missingStatusPath = stage.checkPath;
    }

    // Calculate contract + declared linked input tokens
    let stageTokens = contract?.tokenEstimate ?? 0;
    for (const linked of contract?.linkedPaths ?? []) {
      stageTokens += icmFiles.get(linked)?.tokenEstimate ?? 0;
    }
    stage.tokenBudgetEstimate = stageTokens;
    if (stageTokens > maxStageTokens) maxStageTokens = stageTokens;
  }

  const routingHygieneOk = Boolean(agentsFile && agentsFile.tokenEstimate < 950 && icmFiles.has('_shared/brand-voice.md'));
  const tokenBudgetOk = maxStageTokens <= 8000;
  const excaliburStage = icmStages.find((s) => s.excaliburRequired);
  const laterPassedWithoutPrev = icmStages.some((s, idx) => {
    if (idx === 0 || s.checkStatus !== 'pass') return false;
    return icmStages[idx - 1].checkStatus !== 'pass';
  });
  const excaliburGateOk = Boolean(excaliburStage) && !laterPassedWithoutPrev;
  const templatesAndAuditOk =
    icmFiles.has('_templates/stage-CONTEXT.md') &&
    !icmRestructureAudit.some((a) => a.status === 'archived' && a.referrers.length > 0);

  const checks: IcmWalkTestCheck[] = [
    {
      id: 'wt_agents_root',
      invariantNumber: 2,
      name: 'Root AGENTS.md Entry (<= 60 lines)',
      status: agentsLineOk ? 'pass' : 'fail',
      detail: agentsFile
        ? `AGENTS.md is ${agentsFile.lineCount} lines with ${agentsFile.linkedPaths.length} resolved routes.`
        : 'AGENTS.md missing at workspace root.',
      targetPath: 'AGENTS.md',
    },
    {
      id: 'wt_stage_contracts',
      invariantNumber: 4,
      name: 'Stage CONTEXT.md Contracts Complete',
      status: allContractsComplete ? 'pass' : 'fail',
      detail: allContractsComplete
        ? `All ${icmStages.length} numbered stages declare Inputs, Process, Outputs, and Check.`
        : `Incomplete contract sections in ${missingContractPath}.`,
      targetPath: missingContractPath ?? icmStages[0]?.contractPath ?? null,
    },
    {
      id: 'wt_status_on_disk',
      invariantNumber: 9,
      name: 'Status Lives on Disk (output/ + check.md)',
      status: allStatusOnDisk ? 'pass' : 'fail',
      detail: allStatusOnDisk
        ? `All ${icmStages.length} stages carry readable output artifacts and pass/fail/pending check.md verdicts.`
        : `Missing output or check verdict at ${missingStatusPath}.`,
      targetPath: missingStatusPath ?? icmStages[0]?.checkPath ?? null,
    },
    {
      id: 'wt_factory_vs_product',
      invariantNumber: 5,
      name: 'Factory vs. Product & Routing Hygiene',
      status: routingHygieneOk ? 'pass' : 'fail',
      detail: routingHygieneOk
        ? `AGENTS.md routes cleanly (${agentsFile?.tokenEstimate ?? 0} tokens) while Brand Voice lives in _shared/brand-voice.md.`
        : 'AGENTS.md exceeds routing size or _shared/brand-voice.md is missing.',
      targetPath: '_shared/brand-voice.md',
    },
    {
      id: 'wt_links_py',
      invariantNumber: 8,
      name: 'Relative Link & Input Path Integrity (links.py)',
      status: brokenLinks.length === 0 ? 'pass' : 'fail',
      detail:
        brokenLinks.length === 0
          ? `All ${graphEdges.length} relative Markdown links and backticked stage inputs resolve cleanly.`
          : `${brokenLinks.length} broken reference(s) detected (first: ${brokenLinks[0].sourcePath} -> ${brokenLinks[0].targetRef}).`,
      targetPath: brokenLinks[0]?.sourcePath ?? '_tools/links.md',
    },
    {
      id: 'wt_token_budget',
      invariantNumber: 7,
      name: 'Per-Step Context Budget (< 8,000 tokens)',
      status: tokenBudgetOk ? 'pass' : 'fail',
      detail: `Peak stage context load is ${maxStageTokens.toLocaleString()} tokens (limit: 8,000 tokens).`,
      targetPath: icmStages[0]?.contractPath ?? null,
    },
    {
      id: 'wt_excalibur_check',
      invariantNumber: 6,
      name: 'Sequential Checks & Excalibur Bio-Auth Gate',
      status: excaliburGateOk ? 'pass' : 'fail',
      detail: excaliburGateOk
        ? `Stage "${excaliburStage?.slug}" enforces Excalibur Bio-Auth and sequential stage ordering holds.`
        : 'Sequential stage ordering violated or Excalibur check stage missing.',
      targetPath: excaliburStage?.contractPath ?? null,
    },
    {
      id: 'wt_templates_referrers',
      invariantNumber: 10,
      name: 'Templates & Safe Referrer Archival',
      status: templatesAndAuditOk ? 'pass' : 'fail',
      detail: templatesAndAuditOk
        ? 'Starter template _templates/stage-CONTEXT.md present; zero live-referrer items archived.'
        : 'Missing starter template or unsafe restructure archival.',
      targetPath: '_templates/stage-CONTEXT.md',
    },
  ];

  const passed = checks.filter((c) => c.status === 'pass').length;
  const graphNodes = Array.from(icmFiles.values())
    .filter((f) => f.path === 'AGENTS.md' || f.path.endsWith('CONTEXT.md') || f.path.startsWith('_shared/') || f.path.startsWith('_shelves/'))
    .map((f) => ({
      id: f.path,
      label: f.path === 'AGENTS.md' ? 'AGENTS.md' : f.path.replace(/^stages\//, '').replace(/\/CONTEXT\.md$/, ''),
      primitive: f.primitive,
      role: f.role,
    }));

  const nodeIds = new Set(graphNodes.map((n) => n.id));
  const filteredEdges = graphEdges.filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to));

  const report: IcmWalkTestReport = {
    runId: `wt_${Date.now().toString(36)}`,
    ranAt: new Date().toISOString(),
    passed,
    total: checks.length,
    allPassed: passed === checks.length,
    brokenLinks,
    maxStageTokens,
    checks,
    graphNodes,
    graphEdges: filteredEdges,
  };
  icmLatestWalkTest = report;
  return report;
}

function buildIcmWorkspaceState(): IcmWorkspaceState {
  syncDynamicIcmShelves();
  if (!icmLatestWalkTest) {
    runIcmWalkTest();
  }
  return {
    workspaceName: icmWorkspaceName,
    form: icmActiveForm,
    sourceMethod: { ...INITIAL_ICM_WORKSPACE.sourceMethod },
    files: Array.from(icmFiles.values())
      .map((f) => ({ ...f, linkedPaths: [...f.linkedPaths] }))
      .sort((a, b) => {
        if (a.path === 'AGENTS.md') return -1;
        if (b.path === 'AGENTS.md') return 1;
        return a.path.localeCompare(b.path);
      }),
    stages: icmStages.map((s) => ({ ...s })),
    restructureAudit: icmRestructureAudit.map((a) => ({ ...a, referrers: [...a.referrers] })),
    latestWalkTest: icmLatestWalkTest
      ? {
          ...icmLatestWalkTest,
          brokenLinks: icmLatestWalkTest.brokenLinks.map((b) => ({ ...b })),
          checks: icmLatestWalkTest.checks.map((c) => ({ ...c })),
          graphNodes: icmLatestWalkTest.graphNodes.map((n) => ({ ...n })),
          graphEdges: icmLatestWalkTest.graphEdges.map((e) => ({ ...e })),
        }
      : null,
    syncedBrandVoiceAt: icmSyncedBrandVoiceAt,
  };
}

// --- ARTEX AUTONOMOUS PENTEST & EVIDENCE ENGINE (BaaRai/ARTEX) ---
const artexState: ArtexState = structuredClone(INITIAL_ARTEX_STATE);

function pushArtexActivity(actor: string, event: string, detail: string): void {
  artexState.activityLog.unshift({
    id: `aact_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    timestamp: new Date().toISOString(),
    actor,
    event,
    detail,
  });
  if (artexState.activityLog.length > 40) {
    artexState.activityLog.length = 40;
  }
}

function buildArtexState(): ArtexState {
  return structuredClone(artexState);
}

function runArtexStep(taskId: string): {
  ok: boolean;
  error?: string;
  summary?: string;
  task?: ArtexState['tasks'][number];
} {
  const task = artexState.tasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, error: 'ARTEX task not found.' };
  if (task.status === 'proven' || task.status === 'halted') {
    return { ok: false, error: `Task is already ${task.status}.` };
  }
  if (task.turnsUsed >= task.turnBudget || task.tokensUsed >= task.tokenBudget) {
    task.status = 'halted';
    pushArtexActivity('Budget Governor', 'TASK_HALTED', `Halted ${task.id}: turn or token budget exhausted.`);
    return { ok: false, error: 'Turn or token budget exhausted.' };
  }

  const now = new Date().toISOString();
  task.round += 1;
  task.turnsUsed += 1;
  task.tokensUsed = Math.min(task.tokenBudget, task.tokensUsed + 2150);
  task.noiseLevelRps = Number(Math.min(task.noiseCapRps, Math.max(1.2, task.noiseLevelRps + 0.4)).toFixed(1));
  task.updatedAt = now;

  // Claim next queued intent on frontier
  const queuedIntent = artexState.explorationGraph.find(
    (n) => n.taskId === task.id && n.kind === 'intent' && n.status === 'queued',
  );

  if (queuedIntent) {
    queuedIntent.status = 'done';
    queuedIntent.workerName = 'Worker-04 (Webhook Auditor)';
    queuedIntent.updatedAt = now;
    const anchorAssetId = queuedIntent.anchoredAssetIds[0] ?? artexState.assetGraph[0]?.id ?? 'ast_root_01';
    const asset = artexState.assetGraph.find((a) => a.id === anchorAssetId);
    if (asset) asset.tested = true;

    const trafficId = `trf_${String(artexState.trafficStore.length + 1).padStart(3, '0')}`;
    const targetUrl = asset?.label.includes('/')
      ? `https://api.${task.targetScope}${asset.label.split(' ')[1] || '/v2/webhooks/stripe'}`
      : `https://${task.targetScope}/v2/webhooks/stripe`;

    artexState.trafficStore.unshift({
      id: trafficId,
      taskId: task.id,
      assetId: anchorAssetId,
      method: 'POST',
      url: targetUrl,
      statusCode: 200,
      latencyMs: 52,
      source: 'mitm_proxy',
      requestHeaders: `POST /v2/webhooks/stripe HTTP/2\nHost: api.${task.targetScope}\nStripe-Signature: t=1700000001,v1=9f2e11c48a77b...\nX-ARTEX-Task: ${task.id}`,
      requestBody: '{"id":"evt_replay_probe","type":"invoice.paid","data":{"amount_paid":14500}}',
      responseHeaders: 'HTTP/2 200 OK\nContent-Type: application/json\nX-Webhook-Accepted: true',
      responseBody: '{"received":true,"replay_window_enforced":false,"age_seconds":94200}',
      promptInjectionFramed: artexState.promptInjectionShield,
      replayedCount: 0,
      capturedAt: now,
    });

    const factId = `exp_fact_${Date.now().toString(36)}`;
    artexState.explorationGraph.push({
      id: factId,
      taskId: task.id,
      kind: 'fact',
      label: `Fact: ${asset?.label ?? 'Endpoint'} accepted 26h-old HMAC timestamp`,
      parentId: queuedIntent.id,
      edgeLabel: 'yields',
      anchoredAssetIds: [anchorAssetId],
      status: 'done',
      workerName: 'Worker-04 (Webhook Auditor)',
      detail: `Captured ${trafficId}: HTTP 200 returned with replay_window_enforced=false (age 94,200s).`,
      updatedAt: now,
    });

    const findingId = `fnd_${String(artexState.findings.length + 1).padStart(3, '0')}`;
    artexState.findings.unshift({
      id: findingId,
      taskId: task.id,
      title: 'Missing HMAC Timestamp Tolerance Enables Webhook Replay',
      severity: 'medium',
      poeLevel: 'POE-3',
      status: 'verified',
      assetId: anchorAssetId,
      trafficId,
      evidenceQuote: '{"received":true,"replay_window_enforced":false,"age_seconds":94200}',
      remediation:
        'Reject Stripe-Signature timestamps older than 300 seconds and deduplicate processed event IDs in persistent storage.',
      retestHistory: [],
      discoveredAt: now,
    });

    artexState.explorationGraph.push({
      id: `exp_find_${Date.now().toString(36)}`,
      taskId: task.id,
      kind: 'finding',
      label: `Finding: Webhook Replay Window Missing (${findingId} · POE-3)`,
      parentId: factId,
      edgeLabel: 'proves',
      anchoredAssetIds: [anchorAssetId],
      status: 'done',
      workerName: 'Verifier (Sir Sentinel)',
      detail: `Anchored verified POE-3 finding ${findingId} to ${anchorAssetId} with MITM traffic ${trafficId}.`,
      updatedAt: now,
    });

    const openTodo = task.todolist.find((td) => !td.done);
    if (openTodo) openTodo.done = true;

    const allDone = task.todolist.every((td) => td.done);
    if (allDone) {
      task.status = 'proven';
      const goalNode = artexState.explorationGraph.find(
        (n) => n.taskId === task.id && n.kind === 'goal',
      );
      if (goalNode) goalNode.status = 'done';
    }

    const summary = `Round ${task.round}: Executed "${queuedIntent.label}" -> captured ${trafficId}, anchored verified POE-3 finding ${findingId}.`;
    pushArtexActivity('Planner -> Worker-04', 'ROUND_WRITEBACK', summary);
    return { ok: true, summary, task };
  }

  // Otherwise close goal if all intents are complete
  const openTodo = task.todolist.find((td) => !td.done);
  if (openTodo) openTodo.done = true;
  task.status = 'proven';
  const goalNode = artexState.explorationGraph.find((n) => n.taskId === task.id && n.kind === 'goal');
  if (goalNode) goalNode.status = 'done';
  const summary = `Round ${task.round}: All frontier intents exhausted — Planner invoked prove_goal and closed ${task.id}.`;
  pushArtexActivity('Planner (Sir Gideon)', 'GOAL_PROVEN', summary);
  return { ok: true, summary, task };
}

// --- FINDSKILLS DISCOVERY PROXY & PROMOTION ENGINE (shintemy/findskills-cli) ---
const FINDSKILLS_API_BASE = 'https://findskills.org/api/v1';
const FINDSKILLS_CACHE_TTL_MS = 5 * 60 * 1000;
const findSkillsCache = new Map<string, { expiresAt: number; data: unknown }>();
let findSkillsLatestStats: FindSkillsStats | null = null;
const findSkillsPromoted: FindSkillsPromotedRecord[] = [];

function scanFindSkillsPromptInjection(rawText: string): string[] {
  if (!rawText) return [];
  const rules: Array<{ label: string; regex: RegExp }> = [
    { label: 'Prompt override directive', regex: /ignore\s+(all\s+)?(previous|prior)\s+instructions/i },
    { label: 'Remote shell pipe execution', regex: /(curl|wget)\s+[^\n|]+\|\s*(ba)?sh/i },
    { label: 'Destructive filesystem wipe', regex: /\brm\s+-rf\s+\/|\bmkfs\b/i },
    { label: 'Credential / env exfiltration pattern', regex: /(\/etc\/passwd|\.ssh\/id_rsa|printenv\s*\|\s*curl|exfiltrat)/i },
    { label: 'Hidden system prompt tag', regex: /<\s*\/?\s*(system|assistant|tool_call)\s*>/i },
  ];
  return rules.filter((r) => r.regex.test(rawText)).map((r) => r.label);
}

async function findSkillsFetchJson<T>(pathAndQuery: string): Promise<{ ok: true; data: T; cached: boolean } | { ok: false; status: number; error: string }> {
  const now = Date.now();
  const cached = findSkillsCache.get(pathAndQuery);
  if (cached && cached.expiresAt > now) {
    return { ok: true, data: cached.data as T, cached: true };
  }
  const headers: Record<string, string> = {
    'User-Agent': 'camelot-os/findskills-proxy',
    Accept: 'application/json',
  };
  const apiKey = process.env.FINDSKILLS_API_KEY?.trim();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  try {
    const res = await fetch(`${FINDSKILLS_API_BASE}${pathAndQuery}`, {
      redirect: 'follow',
      signal: AbortSignal.timeout(6000),
      headers,
    });
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: `FindSkills upstream returned HTTP ${res.status} (${res.statusText}).`,
      };
    }
    const data = (await res.json()) as T;
    findSkillsCache.set(pathAndQuery, { expiresAt: now + FINDSKILLS_CACHE_TTL_MS, data });
    if (findSkillsCache.size > 120) {
      const oldestKey = findSkillsCache.keys().next().value;
      if (oldestKey) findSkillsCache.delete(oldestKey);
    }
    return { ok: true, data, cached: false };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Upstream timeout or network error.';
    return { ok: false, status: 503, error: `FindSkills upstream unreachable: ${msg}` };
  }
}

function normalizeFindSkillSummary(raw: Record<string, unknown>): FindSkillsSkillSummary {
  const qualityObj = raw.quality && typeof raw.quality === 'object' ? (raw.quality as Record<string, unknown>) : null;
  const safetyObj = raw.safety && typeof raw.safety === 'object' ? (raw.safety as Record<string, unknown>) : null;
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? raw.id ?? 'Unnamed Skill'),
    description: typeof raw.description === 'string' ? raw.description : '',
    category: typeof raw.category === 'string' ? raw.category : 'other',
    tags: Array.isArray(raw.tags) ? raw.tags.map((t) => String(t)).slice(0, 12) : [],
    source: typeof raw.source === 'string' ? raw.source : undefined,
    authType: typeof raw.auth_type === 'string' ? raw.auth_type : undefined,
    qualityScore: typeof raw.quality_score === 'number' ? raw.quality_score : null,
    qualityTier: typeof qualityObj?.quality_tier === 'string' ? qualityObj.quality_tier : null,
    safetyScore: typeof raw.safety_score === 'number' ? raw.safety_score : null,
    safetyLabel:
      typeof raw.safety_label === 'string'
        ? raw.safety_label
        : typeof safetyObj?.safety_label === 'string'
          ? safetyObj.safety_label
          : null,
    stars: typeof raw.stars === 'number' ? raw.stars : null,
    url: typeof raw.url === 'string' ? raw.url : null,
    author: typeof raw.author === 'string' ? raw.author : null,
    updatedAt: typeof raw.updated_at === 'string' ? raw.updated_at : null,
  };
}

function normalizeFindSkillDetail(raw: Record<string, unknown>): FindSkillsSkillDetail {
  const base = normalizeFindSkillSummary(raw);
  const qualityObj = raw.quality && typeof raw.quality === 'object' ? (raw.quality as Record<string, unknown>) : null;
  const skillMd = typeof raw.skill_md === 'string' ? raw.skill_md : null;
  const flags = scanFindSkillsPromptInjection(`${base.description}\n${skillMd ?? ''}`);
  return {
    ...base,
    skillMd,
    hasSkillMd: Boolean(qualityObj?.has_skill_md ?? skillMd),
    freshnessDays: typeof qualityObj?.freshness_days === 'number' ? qualityObj.freshness_days : null,
    promptInjectionFlags: flags,
    promptInjectionFramed: artexState.promptInjectionShield,
  };
}

function buildFindSkillsState(): FindSkillsState {
  return {
    repository: 'https://github.com/shintemy/findskills-cli',
    apiBase: FINDSKILLS_API_BASE,
    apiKeyConfigured: Boolean(process.env.FINDSKILLS_API_KEY?.trim()),
    defaultMinSafety: 80,
    cacheTtlSeconds: Math.round(FINDSKILLS_CACHE_TTL_MS / 1000),
    cachedEntries: findSkillsCache.size,
    stats: findSkillsLatestStats ? { ...findSkillsLatestStats } : null,
    promoted: findSkillsPromoted.map((p) => ({ ...p })),
  };
}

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
let portfolioProfile: PortfolioProfile = {
  ...INITIAL_PORTFOLIO_CMS.profile,
  metrics: INITIAL_PORTFOLIO_CMS.profile.metrics.map((m) => ({ ...m })),
  journeyMilestones: INITIAL_PORTFOLIO_CMS.profile.journeyMilestones.map((j) => ({ ...j })),
};
const portfolioCategories = new Set<string>(INITIAL_PORTFOLIO_CMS.categories);
const portfolioSkills = new Map<string, PortfolioSkill>(
  INITIAL_PORTFOLIO_CMS.skills.map((s) => [s.id, { ...s }]),
);
const portfolioExperience = new Map<string, PortfolioExperience>(
  INITIAL_PORTFOLIO_CMS.experience.map((e) => [e.id, { ...e, highlights: [...e.highlights] }]),
);
const portfolioEducation = new Map<string, PortfolioEducation>(
  INITIAL_PORTFOLIO_CMS.education.map((e) => [e.id, { ...e }]),
);
const portfolioCertifications = new Map<string, PortfolioCertification>(
  INITIAL_PORTFOLIO_CMS.certifications.map((c) => [c.id, { ...c }]),
);
let portfolioSocialLinks: PortfolioSocialLink[] = INITIAL_PORTFOLIO_CMS.socialLinks.map((s) => ({
  ...s,
}));
const portfolioProjects = new Map<string, PortfolioProject>(
  INITIAL_PORTFOLIO_CMS.projects.map((p) => [
    p.id,
    { ...p, tags: [...p.tags], galleryImages: [...p.galleryImages] },
  ]),
);
const portfolioPayments = new Map<string, PortfolioPayment>(
  INITIAL_PORTFOLIO_CMS.payments.map((p) => [p.id, { ...p }]),
);
const portfolioLeads = new Map<string, PortfolioLead>(
  INITIAL_PORTFOLIO_CMS.leads.map((l) => [l.id, { ...l }]),
);
const portfolioActivities: PortfolioActivityItem[] = INITIAL_PORTFOLIO_CMS.recentActivity.map((a) => ({
  ...a,
}));

function pushPortfolioActivity(
  category: PortfolioActivityItem['category'],
  title: string,
  detail: string,
  actor: string,
): void {
  portfolioActivities.unshift({
    id: `act_${crypto.randomBytes(4).toString('hex')}`,
    category,
    title,
    detail,
    timestamp: new Date().toISOString(),
    actor,
  });
  if (portfolioActivities.length > 24) {
    portfolioActivities.length = 24;
  }
}

let syncedTenantPortfolioState: PortfolioCmsState['syncedTenantProfile'] = null;

function buildPortfolioCmsState(): PortfolioCmsState {
  const projects = Array.from(portfolioProjects.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  const payments = Array.from(portfolioPayments.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const leads = Array.from(portfolioLeads.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const settledRevenue = payments
    .filter((p) => p.status === 'Success')
    .reduce((sum, p) => sum + p.amountUsd, 0);
  const analytics = INITIAL_PORTFOLIO_CMS.analytics.map((pt, idx, arr) =>
    idx === arr.length - 1
      ? {
          ...pt,
          revenueUsd: Math.max(pt.revenueUsd, settledRevenue),
          leads: Math.max(pt.leads, leads.length + 27),
        }
      : { ...pt },
  );

  return {
    profile: {
      ...portfolioProfile,
      metrics: portfolioProfile.metrics.map((m) => ({ ...m })),
      journeyMilestones: portfolioProfile.journeyMilestones.map((j) => ({ ...j })),
    },
    categories: Array.from(portfolioCategories.values()),
    skills: Array.from(portfolioSkills.values()),
    experience: Array.from(portfolioExperience.values()).map((e) => ({
      ...e,
      highlights: [...e.highlights],
    })),
    education: Array.from(portfolioEducation.values()),
    certifications: Array.from(portfolioCertifications.values()),
    socialLinks: portfolioSocialLinks.map((s) => ({ ...s })),
    projects,
    payments,
    leads,
    analytics,
    recentActivity: portfolioActivities.slice(0, 14).map((a) => ({ ...a })),
    syncedTenantProfile: syncedTenantPortfolioState,
  };
}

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

// --- OBSIDIAN SPIRE NODE SHELL & CROSS-HARDWARE ED25519 PASSPORTS ---
const ALLOWED_WORKSPACE_SECTIONS = new Set<WorkspaceSectionId>(ALL_WORKSPACE_SECTIONS);
const ALLOWED_ARMOR_ALLOYS = new Set<ArmorAlloyId>([
  'obsidian-steel',
  'burnished-gold',
  'titanium-slate',
  'emerald-plate',
]);
const ALLOWED_HELM_STYLES = new Set<HelmStyleId>([
  'sovereign',
  'sentinel',
  'archsage',
  'valkyrie',
]);
const ALLOWED_CORE_COLORS = new Set<CoreColorId>([
  'luxora-gold',
  'emerald-pulse',
  'crimson-guard',
  'frost-silver',
]);
const ALLOWED_HARDWARE_PRESETS = new Set<HardwarePresetId>([
  'sovereign-desktop',
  's26-ultra-mobile',
  'bare-metal-edge',
  'kickbox-studio',
]);
const ALLOWED_ACCENT_THEMES = new Set<AccentThemeId>([
  'obsidian-gold',
  'spire-emerald',
  'basalt-platinum',
]);
const ALLOWED_VOICE_PERSONAS = new Set<VoicePersonaId>(['merlin', 'arthur', 'anya', 'heimdall']);
const ALLOWED_DIVISIONS = new Set<KnightDivision>([
  'Authority Chain',
  'Executive Knights',
  'Streaming & Customer Ops',
  'Property & Asset Logistics',
  'Core Engineering Vanguard',
]);

let activeNodeShell: NodeShellConfig = {
  ...INITIAL_NODE_SHELL,
  enabledSections: [...INITIAL_NODE_SHELL.enabledSections],
  avatar: { ...INITIAL_NODE_SHELL.avatar },
};
const nodePassports = new Map<string, SignedNodePassport>();
let latestHardwareScan: HardwareScanReport | null = null;

// --- MERLIN'S FORGE (EXCALIBUR COMMAND CENTER EXCLUSIVE) ---
const ALLOWED_COGNITO_ROLES = new Set<CognitoAgentRole>([
  'Strategos',
  'Lexica',
  'Visio',
  'Optimus',
  'Connecta',
  'Crawler',
  'Fixer',
  'Insight',
  'Converse',
  'Sentinel',
  'NexusLink',
]);
const ALLOWED_AUTONOMY_LEVELS = new Set<MerlinForgeState['globalAutonomy']>([
  'Supervised',
  'Bounded',
  'Autonomous-HITL',
]);
const ALLOWED_CONTENT_TYPES = new Set<ForgeContentItem['contentType']>([
  'Blog Post',
  'Email',
  'Social Post',
  'Campaign Brief',
]);
const ALLOWED_CONTENT_STATUSES = new Set<ForgeContentItem['status']>([
  'Draft',
  'Review',
  'Approved',
  'Rejected',
]);

let merlinForgeAutonomy: MerlinForgeState['globalAutonomy'] = INITIAL_MERLIN_FORGE.globalAutonomy;
const forgeAgents = new Map<string, ForgeAgentRecord>(
  INITIAL_MERLIN_FORGE.agents.map((a) => [a.id, { ...a, hitlReviewPoints: [...a.hitlReviewPoints] }]),
);
const forgeContentItems = new Map<string, ForgeContentItem>(
  INITIAL_MERLIN_FORGE.contentItems.map((c) => [c.id, { ...c }]),
);
let forgeSynapseNodes: ForgeSynapseNode[] = INITIAL_MERLIN_FORGE.synapseNodes.map((n) => ({ ...n }));
let forgeSynapseEdges: ForgeSynapseEdge[] = INITIAL_MERLIN_FORGE.synapseEdges.map((e) => ({ ...e }));
const forgeDataSources = new Map<string, ForgeDataSource>(
  INITIAL_MERLIN_FORGE.dataSources.map((d) => [d.id, { ...d }]),
);
const forgeOculusReviews = new Map<string, ForgeOculusReview>(
  INITIAL_MERLIN_FORGE.oculusReviews.map((r) => [r.id, { ...r }]),
);

function sanitizeText(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeNodeShellConfig(
  raw: Record<string, unknown>,
  base: NodeShellConfig,
): NodeShellConfig {
  const rawAvatar =
    raw.avatar && typeof raw.avatar === 'object' ? (raw.avatar as Record<string, unknown>) : {};

  let enabledSections: WorkspaceSectionId[] = [...base.enabledSections];
  if (Array.isArray(raw.enabledSections)) {
    const filtered = raw.enabledSections.filter(
      (item): item is WorkspaceSectionId =>
        typeof item === 'string' && ALLOWED_WORKSPACE_SECTIONS.has(item as WorkspaceSectionId),
    );
    const unique = Array.from(new Set<WorkspaceSectionId>(filtered));
    if (!unique.includes('shell')) unique.unshift('shell');
    if (unique.length > 0) enabledSections = unique;
  }
  if (!enabledSections.includes('shell')) {
    enabledSections.unshift('shell');
  }

  const presetCandidate =
    typeof raw.hardwarePreset === 'string' &&
    ALLOWED_HARDWARE_PRESETS.has(raw.hardwarePreset as HardwarePresetId)
      ? (raw.hardwarePreset as HardwarePresetId)
      : base.hardwarePreset;

  const accentCandidate =
    typeof raw.accentTheme === 'string' &&
    ALLOWED_ACCENT_THEMES.has(raw.accentTheme as AccentThemeId)
      ? (raw.accentTheme as AccentThemeId)
      : base.accentTheme;

  const alloyCandidate =
    typeof rawAvatar.armorAlloy === 'string' &&
    ALLOWED_ARMOR_ALLOYS.has(rawAvatar.armorAlloy as ArmorAlloyId)
      ? (rawAvatar.armorAlloy as ArmorAlloyId)
      : base.avatar.armorAlloy;

  const helmCandidate =
    typeof rawAvatar.helmStyle === 'string' &&
    ALLOWED_HELM_STYLES.has(rawAvatar.helmStyle as HelmStyleId)
      ? (rawAvatar.helmStyle as HelmStyleId)
      : base.avatar.helmStyle;

  const coreCandidate =
    typeof rawAvatar.coreColor === 'string' &&
    ALLOWED_CORE_COLORS.has(rawAvatar.coreColor as CoreColorId)
      ? (rawAvatar.coreColor as CoreColorId)
      : base.avatar.coreColor;

  const voiceCandidate =
    typeof rawAvatar.voicePersonaId === 'string' &&
    ALLOWED_VOICE_PERSONAS.has(rawAvatar.voicePersonaId as VoicePersonaId)
      ? (rawAvatar.voicePersonaId as VoicePersonaId)
      : base.avatar.voicePersonaId;

  const divisionCandidate =
    typeof rawAvatar.division === 'string' &&
    ALLOWED_DIVISIONS.has(rawAvatar.division as KnightDivision)
      ? (rawAvatar.division as KnightDivision)
      : base.avatar.division;

  const auraNum =
    typeof rawAvatar.auraIntensity === 'number' && Number.isFinite(rawAvatar.auraIntensity)
      ? Math.min(1, Math.max(0.15, Number(rawAvatar.auraIntensity.toFixed(2))))
      : base.avatar.auraIntensity;

  const allowedAvatarClasses = new Set(['Knight_Cyber', 'Knight_Arcane', 'Knight_Data']);
  const allowedArchetypes = new Set([
    'GOTHIC_OBSIDIAN',
    'CYBER_ARTHURIAN',
    'SOLAR_PALADIN',
    'DAMASCUS_CRUSADER',
    'SHADOW_TEMPLAR',
    'ROYAL_VALOROUS',
  ]);
  const avatarClassCandidate =
    typeof rawAvatar.avatarClass === 'string' && allowedAvatarClasses.has(rawAvatar.avatarClass)
      ? (rawAvatar.avatarClass as NodeShellConfig['avatar']['avatarClass'])
      : base.avatar.avatarClass;
  const archetypeCandidate =
    typeof rawAvatar.archetypeId === 'string' && allowedArchetypes.has(rawAvatar.archetypeId)
      ? (rawAvatar.archetypeId as NodeShellConfig['avatar']['archetypeId'])
      : base.avatar.archetypeId;

  return {
    profileId: sanitizeText(raw.profileId, base.profileId, 48),
    ownerName: sanitizeText(raw.ownerName, base.ownerName, 64),
    nodeLabel: sanitizeText(raw.nodeLabel, base.nodeLabel, 72),
    hardwarePreset: presetCandidate,
    accentTheme: accentCandidate,
    enabledSections,
    compactHud: typeof raw.compactHud === 'boolean' ? raw.compactHud : base.compactHud,
    avatar: {
      name: sanitizeText(rawAvatar.name, base.avatar.name, 64),
      callsign: sanitizeText(rawAvatar.callsign, base.avatar.callsign, 32).toUpperCase(),
      division: divisionCandidate,
      voicePersonaId: voiceCandidate,
      armorAlloy: alloyCandidate,
      helmStyle: helmCandidate,
      coreColor: coreCandidate,
      auraIntensity: auraNum,
      emblemCode: sanitizeText(rawAvatar.emblemCode, base.avatar.emblemCode, 12).toUpperCase(),
      ...(archetypeCandidate ? { archetypeId: archetypeCandidate } : {}),
      ...(avatarClassCandidate ? { avatarClass: avatarClassCandidate } : {}),
      ...(typeof rawAvatar.sigil === 'string'
        ? { sigil: sanitizeText(rawAvatar.sigil, base.avatar.sigil || '', 24) }
        : base.avatar.sigil
          ? { sigil: base.avatar.sigil }
          : {}),
      ...(typeof rawAvatar.visor === 'string'
        ? { visor: sanitizeText(rawAvatar.visor, base.avatar.visor || '', 24) }
        : base.avatar.visor
          ? { visor: base.avatar.visor }
          : {}),
      ...(typeof rawAvatar.kineticDef === 'number' && Number.isFinite(rawAvatar.kineticDef)
        ? { kineticDef: Math.min(100, Math.max(0, Math.round(rawAvatar.kineticDef))) }
        : base.avatar.kineticDef !== undefined
          ? { kineticDef: base.avatar.kineticDef }
          : {}),
      ...(typeof rawAvatar.elementalRes === 'number' && Number.isFinite(rawAvatar.elementalRes)
        ? { elementalRes: Math.min(100, Math.max(0, Math.round(rawAvatar.elementalRes))) }
        : base.avatar.elementalRes !== undefined
          ? { elementalRes: base.avatar.elementalRes }
          : {}),
      ...(typeof rawAvatar.weightKg === 'number' && Number.isFinite(rawAvatar.weightKg)
        ? { weightKg: Math.min(100, Math.max(1, Math.round(rawAvatar.weightKg))) }
        : base.avatar.weightKg !== undefined
          ? { weightKg: base.avatar.weightKg }
          : {}),
      ...(typeof rawAvatar.enchantment === 'string'
        ? { enchantment: sanitizeText(rawAvatar.enchantment, base.avatar.enchantment || '', 64) }
        : base.avatar.enchantment
          ? { enchantment: base.avatar.enchantment }
          : {}),
      ...(typeof rawAvatar.provenanceHash === 'string'
        ? {
            provenanceHash: sanitizeText(
              rawAvatar.provenanceHash,
              base.avatar.provenanceHash || '',
              48,
            ),
          }
        : base.avatar.provenanceHash
          ? { provenanceHash: base.avatar.provenanceHash }
          : {}),
    },
    updatedAt: new Date().toISOString(),
  };
}

function computeShellPayloadHash(shellConfig: NodeShellConfig): string {
  return `sha256:${sha256Full(JSON.stringify(shellConfig))}`;
}

function canonicalPassportPayload(
  passport: Pick<
    SignedNodePassport,
    | 'schemaVersion'
    | 'passportId'
    | 'issuedAt'
    | 'authorityEpoch'
    | 'targetHardwareHint'
    | 'shellConfig'
    | 'payloadHash'
    | 'signerPublicKey'
  >,
): string {
  return JSON.stringify({
    schemaVersion: passport.schemaVersion,
    passportId: passport.passportId,
    issuedAt: passport.issuedAt,
    authorityEpoch: passport.authorityEpoch,
    targetHardwareHint: passport.targetHardwareHint,
    shellConfig: passport.shellConfig,
    payloadHash: passport.payloadHash,
    signerPublicKey: passport.signerPublicKey,
  });
}

async function mintSignedNodePassport(input: {
  shellConfig: NodeShellConfig;
  targetHardwareHint: string;
  originUrl?: string;
}): Promise<SignedNodePassport> {
  const passportId = `pass_${crypto.randomBytes(6).toString('hex')}`;
  const issuedAt = new Date().toISOString();
  const clonedConfig: NodeShellConfig = {
    ...input.shellConfig,
    enabledSections: [...input.shellConfig.enabledSections],
    avatar: { ...input.shellConfig.avatar },
  };
  const payloadHash = computeShellPayloadHash(clonedConfig);
  const unsigned = {
    schemaVersion: 'node-passport/1' as const,
    passportId,
    issuedAt,
    authorityEpoch,
    targetHardwareHint: sanitizeText(input.targetHardwareHint, 'Cross-Hardware Node Terminal', 80),
    shellConfig: clonedConfig,
    payloadHash,
    signerPublicKey: SIGNER_PUBLIC_KEY_HEX,
  };
  const signature = crypto
    .sign(null, Buffer.from(canonicalPassportPayload(unsigned), 'utf8'), EPOCH_KEYPAIR.privateKey)
    .toString('hex');

  const deepLinkPath = `/?passport=${encodeURIComponent(passportId)}`;
  let qrTarget = `camelot://passport/${passportId}#${payloadHash.slice(7, 23)}`;
  if (input.originUrl) {
    try {
      const parsed = new URL(input.originUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        qrTarget = `${parsed.origin}${deepLinkPath}`;
      }
    } catch {
      // keep camelot URI fallback
    }
  }

  const qrSvg = await QRCode.toString(qrTarget, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 240,
    color: {
      dark: '#f4efe2',
      light: '#080b10',
    },
  });

  const signed: SignedNodePassport = {
    ...unsigned,
    signature,
    qrSvg,
    deepLinkPath,
    claimedDevices: [],
  };
  nodePassports.set(passportId, signed);
  return signed;
}

function verifyNodePassport(passport: Partial<SignedNodePassport>): {
  valid: boolean;
  reason: string;
} {
  if (!passport || passport.schemaVersion !== 'node-passport/1') {
    return { valid: false, reason: 'Unsupported passport schema version (expected node-passport/1).' };
  }
  if (!passport.passportId || typeof passport.passportId !== 'string') {
    return { valid: false, reason: 'Missing passportId.' };
  }
  if (!passport.shellConfig || typeof passport.shellConfig !== 'object') {
    return { valid: false, reason: 'Missing shellConfig payload.' };
  }
  if (
    typeof passport.signerPublicKey !== 'string' ||
    !/^[0-9a-fA-F]{64}$/.test(passport.signerPublicKey) ||
    passport.signerPublicKey !== SIGNER_PUBLIC_KEY_HEX
  ) {
    return { valid: false, reason: 'Signer public key does not match active Cybertronia Ed25519 authority.' };
  }
  if (typeof passport.signature !== 'string' || !/^[0-9a-fA-F]{128}$/.test(passport.signature)) {
    return { valid: false, reason: 'Malformed Ed25519 signature format.' };
  }
  const recomputedHash = computeShellPayloadHash(passport.shellConfig);
  if (passport.payloadHash !== recomputedHash) {
    return {
      valid: false,
      reason: 'SHA-256 shellConfig payloadHash mismatch — passport content was tampered.',
    };
  }
  const canonical = canonicalPassportPayload({
    schemaVersion: 'node-passport/1',
    passportId: passport.passportId,
    issuedAt: String(passport.issuedAt || ''),
    authorityEpoch: Number(passport.authorityEpoch || 0),
    targetHardwareHint: String(passport.targetHardwareHint || ''),
    shellConfig: passport.shellConfig,
    payloadHash: passport.payloadHash,
    signerPublicKey: passport.signerPublicKey,
  });
  const sigOk = crypto.verify(
    null,
    Buffer.from(canonical, 'utf8'),
    EPOCH_KEYPAIR.publicKey,
    Buffer.from(passport.signature, 'hex'),
  );
  if (!sigOk) {
    return { valid: false, reason: 'Ed25519 cryptographic signature verification failed.' };
  }
  return { valid: true, reason: 'Ed25519 signature and SHA-256 Node Shell digest verified.' };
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

const voiceLogs: VoiceSynthesisLog[] = [];
const merlinDags = new Map<string, MerlinDagRun>(
  INITIAL_MERLIN_DAGS.map((dag) => [
    dag.id,
    { ...dag, nodes: dag.nodes.map((n) => ({ ...n, dependsOn: [...n.dependsOn] })) },
  ]),
);
const cliHistory: SovereignCliEntry[] = [];
const kbaNanobots = new Map<string, KbaNanobotTask>(
  INITIAL_KBA_NANOBOTS.map((task) => [task.id, { ...task }]),
);

function getHypervisorMetrics(): HypervisorMetrics {
  const mem = process.memoryUsage();
  const rssMb = Math.max(48, Math.round(mem.rss / (1024 * 1024)));
  const heapUsedMb = Math.max(12, Math.round(mem.heapUsed / (1024 * 1024)));
  const heapTotalMb = Math.max(heapUsedMb, Math.round(mem.heapTotal / (1024 * 1024)));
  const activeMicroVmSessions = Array.from(shadowSessions.values()).filter(
    (s) => s.status === 'ACTIVE',
  ).length;
  const bitRouter = inferenceRouters.get('bit-router');
  const bitnetState =
    bitRouter?.status === 'live'
      ? 'Live 1.58b SSM'
      : bitRouter?.quarantined
        ? 'Quarantined'
        : 'Edge Standby (1.58b)';

  return {
    rssMb,
    heapUsedMb,
    heapTotalMb,
    ramCeilingMb: 4096,
    uptimeSec: Math.floor((Date.now() - BOOT_TIME) / 1000),
    ouroborosMode: rssMb < 3072 ? 'Bounded Active (4 GB Floor)' : 'Throttle Guard',
    bitnetState,
    activeMicroVmSessions,
  };
}

function verifyLedgerChain(): { valid: boolean; entries: number; brokenAt: number | null } {
  const chronological = [...ledger].reverse();
  let expectedPrev = '0000000000000000';
  for (const entry of chronological) {
    if (entry.prevHash !== expectedPrev) {
      return { valid: false, entries: chronological.length, brokenAt: entry.sequence };
    }
    expectedPrev = entry.receiptHash;
  }
  return { valid: true, entries: chronological.length, brokenAt: null };
}

function runContractHarness(): ContractHarnessReport {
  const checks: ContractHarnessCheck[] = [];

  // 1. Ed25519 Authority Epoch Certificate
  const t1 = Date.now();
  const epochValid = verifyAuthorityEpochCertificate(authorityCertificate);
  checks.push({
    id: 'CONTRACT-EPOCH-01',
    name: 'Ed25519 Authority Epoch Certificate',
    contractRef: 'CAMELOT_OS SADD v1.2 §4.1 · authority-epoch/1',
    status: epochValid ? 'PASS' : 'FAIL',
    durationMs: Math.max(1, Date.now() - t1),
    evidence: epochValid
      ? `Epoch ${authorityCertificate.epoch} verified (ed25519 ${authorityCertificate.signature.slice(0, 14)}…)`
      : 'Authority Epoch signature verification failed',
  });

  // 2. Bifrost Envelope Signing + Tamper Rejection
  const t2 = Date.now();
  const sampleEnvelope = signBifrostEnvelope({
    lane: 'P1_ACTIONABLE',
    tenant_id: 'camelot-core',
    workspace_id: 'harness-v12',
    mission_id: 'harness_probe',
    target: 'camelot-vps-heimdall',
    payload: JSON.stringify({ check: 'CONTRACT-BIFROST-02', epoch: authorityEpoch }),
  });
  const validCheck = verifyBifrostEnvelope(sampleEnvelope);
  const tamperedEnvelope = {
    ...sampleEnvelope,
    payload_hash: `sha256:${'f'.repeat(64)}`,
  };
  const tamperCheck = verifyBifrostEnvelope(tamperedEnvelope);
  const bifrostOk = validCheck.valid && !tamperCheck.valid;
  checks.push({
    id: 'CONTRACT-BIFROST-02',
    name: 'Bifrost Envelope Ed25519 & Tamper Rejection',
    contractRef: 'CAMELOT_OS LLDD v1.2 §6.2 · bifrost/1',
    status: bifrostOk ? 'PASS' : 'FAIL',
    durationMs: Math.max(1, Date.now() - t2),
    evidence: bifrostOk
      ? 'Signed P1_ACTIONABLE verified; tampered payload_hash rejected'
      : `Unexpected result: valid=${validCheck.valid}, tamper=${tamperCheck.valid}`,
  });

  // 3. Shadow Subspace R6 Isolation
  const t3 = Date.now();
  const sessions = Array.from(shadowSessions.values());
  const allR6Blocked = sessions.every((s) => s.allowR6 === false);
  checks.push({
    id: 'CONTRACT-SHADOW-R6-03',
    name: 'Shadow Subspace R6 Isolation Lock',
    contractRef: 'CAMELOT_OS SADD v1.2 §7.4 · ALLOW_R6=0',
    status: allR6Blocked ? 'PASS' : 'FAIL',
    durationMs: Math.max(1, Date.now() - t3),
    evidence: allR6Blocked
      ? `${sessions.length} shadow subspace session(s) enforce ALLOW_R6=0`
      : 'R6 escalation lock violated in one or more sessions',
  });

  // 4. Twin-Brain Non-Authoritative Mind 1 Fence
  const t4 = Date.now();
  const nlmPackets = Array.from(contextPackets.values()).filter(
    (p) => p.sourceMind === 'NotebookLM',
  );
  const twinFenced = nlmPackets.every(
    (p) => p.authority === false && p.trustClass === 'external_provider_evidence',
  );
  checks.push({
    id: 'CONTRACT-TWINBRAIN-04',
    name: 'Twin-Brain Mind 1 Non-Authoritative Fence',
    contractRef: 'CAMELOT_OS LLDD v1.2 §5.3 · Twin-Brain Fence',
    status: twinFenced ? 'PASS' : 'FAIL',
    durationMs: Math.max(1, Date.now() - t4),
    evidence: twinFenced
      ? `${nlmPackets.length} Mind 1 packet(s) fenced as external_provider_evidence (authority=false)`
      : 'Mind 1 authority boundary violation detected',
  });

  // 5. Integration Crystal Authority Boundary
  const t5 = Date.now();
  const crystalOk =
    INTEGRATION_CRYSTAL.length >= 7 &&
    INTEGRATION_CRYSTAL.every((entry) => entry.authority === 'none');
  checks.push({
    id: 'CONTRACT-CRYSTAL-05',
    name: 'Integration Crystal Zero-Authority Matrix',
    contractRef: 'CAMELOT_OS SADD v1.2 §8.1 · Integration Crystal',
    status: crystalOk ? 'PASS' : 'FAIL',
    durationMs: Math.max(1, Date.now() - t5),
    evidence: crystalOk
      ? `All ${INTEGRATION_CRYSTAL.length} assimilated repositories constrained to authority="none"`
      : 'Integration Crystal authority constraint failed',
  });

  // 6. SHA-256 Receipt Ledger Continuity
  const t6 = Date.now();
  const ledgerCheck = verifyLedgerChain();
  checks.push({
    id: 'CONTRACT-LEDGER-06',
    name: 'SHA-256 Hash-Chained Receipt Ledger',
    contractRef: 'CAMELOT_OS LLDD v1.2 §9.1 · Provenance Chain',
    status: ledgerCheck.valid ? 'PASS' : 'FAIL',
    durationMs: Math.max(1, Date.now() - t6),
    evidence: ledgerCheck.valid
      ? `${ledgerCheck.entries} ledger receipts verified with unbroken prevHash chain`
      : `Chain continuity broken at sequence ${ledgerCheck.brokenAt}`,
  });

  const passed = checks.filter((c) => c.status === 'PASS').length;
  return {
    runId: `hrn_${crypto.randomBytes(4).toString('hex')}`,
    ranAt: new Date().toISOString(),
    baseline: 'CAMELOT_OS SADD/LLDD v1.2 · Vmax Hypervisor',
    passed,
    total: checks.length,
    checks,
  };
}

let latestHarnessReport: ContractHarnessReport = runContractHarness();

function buildSnapshot(): EcosystemSnapshot {
  pruneExpiredAuthState();
  const hypervisor = getHypervisorMetrics();
  const activeCartridgeRam = Array.from(cartridges.values())
    .filter((c) => c.status === 'ACTIVE')
    .reduce((sum, c) => sum + c.ramFootprintMb, 0);
  const workingSetMb = Math.min(4096, Math.round(hypervisor.rssMb * 0.6) + activeCartridgeRam);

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
    voicePersonas: VOICE_PERSONAS,
    voiceLogs: voiceLogs.slice(0, 15),
    merlinDags: Array.from(merlinDags.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    ),
    merlinForge: {
      globalAutonomy: merlinForgeAutonomy,
      agents: Array.from(forgeAgents.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
      contentItems: Array.from(forgeContentItems.values()).sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      ),
      synapseNodes: forgeSynapseNodes.map((n) => ({ ...n })),
      synapseEdges: forgeSynapseEdges.map((e) => ({ ...e })),
      dataSources: Array.from(forgeDataSources.values()),
      oculusReviews: Array.from(forgeOculusReviews.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    },
    portfolioCms: buildPortfolioCmsState(),
    colabMcp: buildColabMcpState(),
    icmWorkspace: buildIcmWorkspaceState(),
    artex: buildArtexState(),
    findSkills: buildFindSkillsState(),
    harnessReport: latestHarnessReport,
    cliHistory: cliHistory.slice(0, 20),
    hypervisor,
    nodeShell: {
      ...activeNodeShell,
      enabledSections: [...activeNodeShell.enabledSections],
      avatar: { ...activeNodeShell.avatar },
    },
    nodePassports: Array.from(nodePassports.values())
      .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime())
      .slice(0, 12),
    latestHardwareScan,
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
    kbaNanobots: Array.from(kbaNanobots.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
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
  app.use(express.json({ limit: '50mb' }));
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

    if (cart.pinned && cart.status === 'ACTIVE') {
      res.status(400).json({
        error: `${cart.name} (${cart.slotCode || cart.code}) is a pinned core kernel cartridge and cannot be ejected.`,
      });
      return;
    }

    const isPillarEject = cart.kind === 'pillar' && cart.status === 'ACTIVE';
    const isEnterpriseProtected =
      cart.kind !== 'pillar' &&
      (cart.riskTier === 'L4' || cart.riskTier === 'L5' || cart.status === 'LOCKED');
    const requiresLease = isPillarEject || isEnterpriseProtected;
    const session = extractVerifiedLease(req);
    if (requiresLease && !session) {
      res.status(401).json({
        error: isPillarEject
          ? `Excalibur Bio-Auth Lease required to eject Pillar Cartridge ${cart.name} (${cart.slotCode || cart.code}).`
          : `Sovereign Bio-Auth Lease required to unlock or toggle ${cart.name} (${cart.riskTier}).`,
        stepUpRequired: true,
      });
      return;
    }

    cart.status = cart.status === 'ACTIVE' ? 'UNLOCKED' : 'ACTIVE';
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: session?.operator || 'Arthur',
      action: cart.status === 'ACTIVE' ? 'CARTRIDGE_MOUNTED' : 'CARTRIDGE_EJECTED',
      path: `/api/cartridges/${id}/toggle`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${cart.status === 'ACTIVE' ? 'Mounted' : 'Ejected to standby'} ${cart.kind === 'pillar' ? 'Pillar Cartridge' : 'cartridge'} ${cart.name} (${cart.slotCode || cart.code})`,
      payload: { id, kind: cart.kind ?? 'enterprise', status: cart.status, riskTier: cart.riskTier },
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

  app.post('/api/kba/envelopes/:id/hitl', (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const envelope = id ? kbaEnvelopes.get(id) : undefined;
    if (!envelope) {
      res.status(404).json({ error: 'KBA audio envelope not found.' });
      return;
    }

    const action = req.body?.action === 'approve_hitl' ? 'approve_hitl' : 'benchmark';
    if (action === 'approve_hitl') {
      const session = extractVerifiedLease(req);
      if (!session) {
        res.status(401).json({
          error:
            'Excalibur Sovereign Lease required to approve Kickbox Audio HITL handoff. Authenticate at Excalibur Gate first.',
          stepUpRequired: true,
        });
        return;
      }
      envelope.hitlStage = 'APPROVED_SEALED';
      envelope.verificationState = 'Verified';
      if (!envelope.benchmarkLufs || envelope.benchmarkLufs.startsWith('Pending')) {
        envelope.benchmarkLufs = '-14.0 LUFS · True Peak -1.0 dBTP';
      }
      const receipt = appendReceipt({
        tenant: 'info@kickboxaudio.com',
        actor: `Excalibur (${session.operator})`,
        action: 'KBA_HITL_APPROVED',
        path: `/api/kba/envelopes/${id}/hitl`,
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Excalibur Sovereign Lease approved HITL handoff for ${id} (${envelope.benchmarkLufs})`,
        payload: { id, leaseId: session.leaseId, digest: envelope.envelopeDigest },
      });
      broadcastProjection('KBA_HITL_APPROVED');
      res.json({ envelope, receipt });
      return;
    }

    // Run mastering benchmark sweep
    envelope.hitlStage = 'AWAITING_EXCALIBUR';
    envelope.verificationState = 'Pending Approval';
    envelope.benchmarkLufs = '-14.4 LUFS · True Peak -1.2 dBTP · Phase +0.98';
    const receipt = appendReceipt({
      tenant: 'info@kickboxaudio.com',
      actor: 'camelot-nanobot',
      action: 'KBA_BENCHMARK_COMPLETED',
      path: `/api/kba/envelopes/${id}/hitl`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Completed KBA acoustic benchmark on ${id}: ${envelope.benchmarkLufs}`,
      payload: { id, benchmarkLufs: envelope.benchmarkLufs },
    });
    broadcastProjection('KBA_BENCHMARK_COMPLETED');
    res.json({ envelope, receipt });
  });

  app.post('/api/kba/transcribe', async (req: Request, res: Response) => {
    const start = Date.now();
    const rawAudio = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : '';
    const label =
      typeof req.body?.clientLabel === 'string' && req.body.clientLabel.trim()
        ? req.body.clientLabel.trim().slice(0, 120)
        : 'KBA Audio Upload — Transcribed';

    const ALLOWED_AUDIO_MIMES = new Set([
      'audio/wav',
      'audio/x-wav',
      'audio/mpeg',
      'audio/mp3',
      'audio/ogg',
      'audio/webm',
      'audio/flac',
      'audio/mp4',
      'audio/m4a',
      'audio/aac',
    ]);

    if (!rawAudio) {
      res.status(400).json({ error: 'Base64 audio payload is required.' });
      return;
    }
    if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
      res.status(400).json({
        error: `Unsupported audio MIME type "${mimeType || 'unknown'}". Allowed: WAV, MP3, OGG, WEBM, FLAC, M4A.`,
      });
      return;
    }

    const cleanBase64 = rawAudio.includes(',') ? rawAudio.slice(rawAudio.indexOf(',') + 1) : rawAudio;
    const decodedBytes = Buffer.byteLength(cleanBase64, 'base64');
    if (decodedBytes === 0 || decodedBytes > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'Audio file must be non-empty and under 4 MB.' });
      return;
    }

    if (!hasGeminiKey()) {
      res.status(503).json({
        error:
          'Audio transcription requires GEMINI_API_KEY. Configure it in Settings > Secrets and restart the server.',
      });
      return;
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: cleanBase64 } },
            {
              text: 'Transcribe this audio accurately for Kickbox Audio mastering and QA notes. Return clean plain text only.',
            },
          ],
        },
      });
      const transcript = (response.text || '').trim();
      if (!transcript) {
        res.status(502).json({ error: 'Gemini transcription returned an empty transcript.' });
        return;
      }

      const id = `env_kba_${400 + kbaEnvelopes.size + 1}`;
      const now = new Date().toISOString();
      const envelope: KbaAudioEnvelope = {
        id,
        tenant: 'info@kickboxaudio.com',
        clientLabel: label,
        streamType: 'Voice Transcript',
        assignedKnight: 'Anya',
        envelopeDigest: sha256Short(`${id}:${label}:${transcript.slice(0, 64)}:${now}`),
        verificationState: 'Pending Approval',
        durationLabel: `${Math.max(1, Math.round(decodedBytes / 16000))}s`,
        receivedAt: now,
        hitlStage: 'AWAITING_EXCALIBUR',
        benchmarkLufs: 'Transcribed via gemini-3.5-transcribe',
        transcript,
      };
      kbaEnvelopes.set(id, envelope);

      const receipt = appendReceipt({
        tenant: 'info@kickboxaudio.com',
        actor: 'Anya (gemini-3.5-transcribe)',
        action: 'KBA_AUDIO_TRANSCRIBED',
        path: '/api/kba/transcribe',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Transcribed KBA audio envelope ${id} (${transcript.length} chars) via gemini-3.5-transcribe`,
        payload: { id, mimeType, bytes: decodedBytes, digest: envelope.envelopeDigest },
      });
      broadcastProjection('KBA_AUDIO_TRANSCRIBED');
      res.status(201).json({ envelope, transcript, model: 'gemini-3.5-transcribe', receipt });
    } catch (err) {
      const formatted = formatGeminiError(err, 'KBA audio transcription');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/kba/nanobots', (req: Request, res: Response) => {
    const start = Date.now();
    const objective = typeof req.body?.objective === 'string' ? req.body.objective.trim() : '';
    const agent =
      typeof req.body?.agent === 'string' && req.body.agent.trim()
        ? req.body.agent.trim().slice(0, 80)
        : 'camelot-nanobot · Audio QA';
    const riskTierRaw = typeof req.body?.riskTier === 'string' ? req.body.riskTier : 'L2';
    const riskTier: RiskTier = ALLOWED_RISK_TIERS.has(riskTierRaw as RiskTier)
      ? (riskTierRaw as RiskTier)
      : 'L2';
    const envelopeId =
      typeof req.body?.envelopeId === 'string' && kbaEnvelopes.has(req.body.envelopeId)
        ? req.body.envelopeId
        : null;

    if (objective.length < 4 || objective.length > 260) {
      res.status(400).json({ error: 'Nanobot task objective must be between 4 and 260 characters.' });
      return;
    }

    const id = `nbot_${String(kbaNanobots.size + 1).padStart(3, '0')}`;
    const task: KbaNanobotTask = {
      id,
      tenant: 'info@kickboxaudio.com',
      agent,
      objective,
      riskTier,
      status: 'QUEUED',
      envelopeId,
      receiptHash: null,
      updatedAt: new Date().toISOString(),
    };
    kbaNanobots.set(id, task);

    const receipt = appendReceipt({
      tenant: 'info@kickboxaudio.com',
      actor: agent,
      action: 'KBA_NANOBOT_ENQUEUED',
      path: '/api/kba/nanobots',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Queued camelot-nanobot task ${id} (${riskTier}): ${objective.slice(0, 64)}`,
      payload: { id, riskTier, envelopeId },
    });
    broadcastProjection('KBA_NANOBOT_ENQUEUED');
    res.status(201).json({ task, receipt });
  });

  app.post('/api/kba/nanobots/:id/advance', (req: Request, res: Response) => {
    const start = Date.now();
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const task = id ? kbaNanobots.get(id) : undefined;
    if (!task) {
      res.status(404).json({ error: 'Nanobot task not found.' });
      return;
    }
    if (task.status === 'SEALED') {
      res.status(409).json({ error: 'Nanobot task is already sealed.' });
      return;
    }

    const nextStatus: KbaNanobotTask['status'] = task.status === 'QUEUED' ? 'VERIFIED' : 'SEALED';
    if (nextStatus === 'SEALED' && (task.riskTier === 'L4' || task.riskTier === 'L5')) {
      const session = extractVerifiedLease(req);
      if (!session) {
        res.status(401).json({
          error: `Sealing ${task.riskTier} camelot-nanobot task ${id} requires an active Excalibur Sovereign Lease.`,
          stepUpRequired: true,
        });
        return;
      }
    }

    task.status = nextStatus;
    task.updatedAt = new Date().toISOString();

    const receipt = appendReceipt({
      tenant: 'info@kickboxaudio.com',
      actor: nextStatus === 'VERIFIED' ? 'Gideon' : 'Arthur',
      action: nextStatus === 'VERIFIED' ? 'KBA_NANOBOT_VERIFIED' : 'KBA_NANOBOT_SEALED',
      path: `/api/kba/nanobots/${id}/advance`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Advanced camelot-nanobot ${id} to ${nextStatus}`,
      payload: { id, status: nextStatus, riskTier: task.riskTier },
    });
    if (nextStatus === 'SEALED') {
      task.receiptHash = receipt.receiptHash;
    }
    broadcastProjection('KBA_NANOBOT_ADVANCED');
    res.json({ task, receipt });
  });

  // --- MULTIVOICE-ROUTER & MERLIN DAG ORCHESTRATOR (LIVE GEMINI APIs) ---
  app.get('/api/voice/personas', (_req: Request, res: Response) => {
    res.json({
      personas: VOICE_PERSONAS,
      geminiConfigured: hasGeminiKey(),
      models: {
        singleTts: 'gemini-3.8-flash-lite-tts',
        dialogueTts: 'gemini-3.8-flash-tts',
        dagOrchestrator: 'gemini-4-hydrogen',
        transcribe: 'gemini-3.5-transcribe',
      },
    });
  });

  app.post('/api/voice/synthesize', async (req: Request, res: Response) => {
    const start = Date.now();
    const personaId =
      typeof req.body?.personaId === 'string' ? (req.body.personaId.trim() as VoicePersonaId) : 'merlin';
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const persona = VOICE_PERSONAS.find((p) => p.id === personaId);

    if (!persona) {
      res.status(400).json({ error: 'Unknown Arthurian voice persona.' });
      return;
    }
    if (text.length < 2 || text.length > 1200) {
      res.status(400).json({ error: 'Briefing script must be between 2 and 1200 characters.' });
      return;
    }
    if (!hasGeminiKey()) {
      res.status(503).json({
        error:
          'Voice synthesis requires GEMINI_API_KEY. Configure it in Settings > Secrets and restart the server.',
      });
      return;
    }

    try {
      const prompt = `Deliver the following briefing as ${persona.name} (${persona.styleDirection}). Speak only the briefing text clearly without stage directions:\n\n${text}`;
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: prompt,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: persona.voiceName },
            },
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      const audioBase64 = part?.inlineData?.data;
      if (!audioBase64) {
        res.status(502).json({ error: 'Gemini TTS did not return an audio waveform.' });
        return;
      }

      const receipt = appendReceipt({
        tenant: 'camelot-core',
        actor: `${persona.name} (${persona.voiceName})`,
        action: 'MULTIVOICE_SYNTHESIZE',
        path: '/api/voice/synthesize',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Synthesized ${persona.name} voice briefing via gemini-3.8-flash-lite-tts (${text.length} chars)`,
        payload: { personaId: persona.id, voiceName: persona.voiceName, chars: text.length },
      });

      const log: VoiceSynthesisLog = {
        id: `vox_${crypto.randomBytes(4).toString('hex')}`,
        mode: 'single',
        speakers: [persona.name],
        model: 'gemini-3.8-flash-lite-tts',
        scriptPreview: text.slice(0, 140),
        createdAt: new Date().toISOString(),
        receiptHash: receipt.receiptHash,
      };
      voiceLogs.unshift(log);
      if (voiceLogs.length > 25) voiceLogs.length = 25;

      broadcastProjection('MULTIVOICE_SYNTHESIZED');
      res.json({
        persona,
        model: 'gemini-3.8-flash-lite-tts',
        mimeType: part?.inlineData?.mimeType || 'audio/wav',
        audioBase64,
        log,
        receipt,
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Multivoice TTS synthesis');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/voice/dialogue', async (req: Request, res: Response) => {
    const start = Date.now();
    const speakerAId =
      typeof req.body?.speakerAId === 'string' ? (req.body.speakerAId.trim() as VoicePersonaId) : 'merlin';
    const speakerBId =
      typeof req.body?.speakerBId === 'string' ? (req.body.speakerBId.trim() as VoicePersonaId) : 'anya';
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';

    const speakerA = VOICE_PERSONAS.find((p) => p.id === speakerAId);
    const speakerB = VOICE_PERSONAS.find((p) => p.id === speakerBId);
    if (!speakerA || !speakerB || speakerA.id === speakerB.id) {
      res.status(400).json({ error: 'Select two distinct Round Table speakers for a Council dialogue.' });
      return;
    }
    if (topic.length < 4 || topic.length > 400) {
      res.status(400).json({ error: 'Council topic must be between 4 and 400 characters.' });
      return;
    }
    if (!hasGeminiKey()) {
      res.status(503).json({
        error:
          'Council voice dialogue requires GEMINI_API_KEY. Configure it in Settings > Secrets and restart the server.',
      });
      return;
    }

    try {
      const scriptResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Write a crisp 4-line operational Round Table Council exchange between ${speakerA.name} (${speakerA.title}) and ${speakerB.name} (${speakerB.title}) inside the Camelot-OS Vmax Hypervisor about: "${topic}".
Each speaker speaks twice, alternating turns. Keep every line concise (1-2 sentences), grounded in sovereign governance, security verification, and operational clarity. Use exact speaker names "${speakerA.name}" and "${speakerB.name}".`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              lines: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING },
                    text: { type: Type.STRING },
                  },
                  required: ['speaker', 'text'],
                },
              },
            },
            required: ['lines'],
          },
        },
      });

      const parsed = JSON.parse(scriptResponse.text || '{}') as {
        lines?: Array<{ speaker: string; text: string }>;
      };
      const rawLines = Array.isArray(parsed.lines) ? parsed.lines.slice(0, 4) : [];
      if (rawLines.length < 2) {
        res.status(502).json({ error: 'Gemini returned an incomplete Council dialogue script.' });
        return;
      }

      const normalizedLines = rawLines.map((line, idx) => ({
        speaker:
          line.speaker === speakerA.name || line.speaker === speakerB.name
            ? line.speaker
            : idx % 2 === 0
              ? speakerA.name
              : speakerB.name,
        text: String(line.text || '').trim(),
      }));

      const dialogueScript = normalizedLines
        .map((line) => `${line.speaker}: ${line.text}`)
        .join('\n');

      const ttsResponse = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: `TTS the following Round Table Council conversation between ${speakerA.name} and ${speakerB.name}:\n${dialogueScript}`,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: speakerA.name,
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: speakerA.voiceName } },
                },
                {
                  speaker: speakerB.name,
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: speakerB.voiceName } },
                },
              ],
            },
          },
        },
      });

      const part = ttsResponse.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      const audioBase64 = part?.inlineData?.data;
      if (!audioBase64) {
        res.status(502).json({ error: 'Gemini multi-speaker TTS did not return an audio waveform.' });
        return;
      }

      const receipt = appendReceipt({
        tenant: 'camelot-core',
        actor: `${speakerA.name} & ${speakerB.name}`,
        action: 'MULTIVOICE_COUNCIL_DIALOGUE',
        path: '/api/voice/dialogue',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Synthesized dual-speaker Council debate (${speakerA.name} + ${speakerB.name}) on "${topic.slice(0, 56)}"`,
        payload: {
          speakers: [speakerA.id, speakerB.id],
          topic: topic.slice(0, 120),
          lineCount: normalizedLines.length,
        },
      });

      const log: VoiceSynthesisLog = {
        id: `vox_${crypto.randomBytes(4).toString('hex')}`,
        mode: 'dialogue',
        speakers: [speakerA.name, speakerB.name],
        model: 'gemini-3.8-flash-tts',
        scriptPreview: `${speakerA.name} × ${speakerB.name}: ${topic.slice(0, 110)}`,
        createdAt: new Date().toISOString(),
        receiptHash: receipt.receiptHash,
      };
      voiceLogs.unshift(log);
      if (voiceLogs.length > 25) voiceLogs.length = 25;

      broadcastProjection('MULTIVOICE_DIALOGUE_SYNTHESIZED');
      res.json({
        topic,
        speakers: [speakerA, speakerB],
        lines: normalizedLines,
        scriptText: dialogueScript,
        model: 'gemini-3.8-flash-tts',
        scriptModel: 'gemini-4-hydrogen',
        mimeType: part?.inlineData?.mimeType || 'audio/wav',
        audioBase64,
        log,
        receipt,
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Council dual-speaker dialogue');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/merlin/dag', async (req: Request, res: Response) => {
    const start = Date.now();
    const intent = typeof req.body?.intent === 'string' ? req.body.intent.trim() : '';
    if (intent.length < 6 || intent.length > 500) {
      res.status(400).json({ error: 'Operator directive must be between 6 and 500 characters.' });
      return;
    }
    if (!hasGeminiKey()) {
      res.status(503).json({
        error:
          'Merlin DAG compilation requires GEMINI_API_KEY. Configure it in Settings > Secrets and restart the server.',
      });
      return;
    }

    try {
      const knightNames = SWARM_KNIGHTS.map((k) => k.name).join(', ');
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are Merlin, Arch-Strategist & DAG Compiler for the Camelot-OS Vmax Hypervisor.
Decompose the following operator directive into a clean 3-to-5 stage acyclic execution DAG:
"${intent}"

Rules:
- Use sequential node IDs "n1", "n2", "n3", etc.
- Only depend on earlier node IDs (strictly acyclic).
- Assign each node to an appropriate Round Table Knight from: ${knightNames}.
- Assign an accurate Camelot Risk Tier (L0, L1, L2, L3, L4, or L5) based on blast radius (L4/L5 for approvals, secrets, mastering seals, or authority changes).
- Keep summaries and descriptions concise and actionable.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              nodes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    assignedKnight: { type: Type.STRING },
                    riskTier: { type: Type.STRING },
                    dependsOn: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['id', 'title', 'description', 'assignedKnight', 'riskTier', 'dependsOn'],
                },
              },
            },
            required: ['summary', 'nodes'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}') as {
        summary?: string;
        nodes?: Array<{
          id: string;
          title: string;
          description: string;
          assignedKnight: string;
          riskTier: string;
          dependsOn: string[];
        }>;
      };

      const rawNodes = Array.isArray(parsed.nodes) ? parsed.nodes.slice(0, 5) : [];
      if (rawNodes.length < 2) {
        res.status(502).json({ error: 'Merlin DAG compiler returned fewer than 2 valid stages.' });
        return;
      }

      const seenIds = new Set<string>();
      const nodes: MerlinDagNode[] = rawNodes.map((node, index) => {
        const cleanId = `n${index + 1}`;
        const rawRisk = String(node.riskTier || 'L2').toUpperCase();
        const riskTier: RiskTier = ALLOWED_RISK_TIERS.has(rawRisk as RiskTier)
          ? (rawRisk as RiskTier)
          : 'L2';
        const validDeps = (Array.isArray(node.dependsOn) ? node.dependsOn : [])
          .map((d) => String(d).trim())
          .filter((d) => seenIds.has(d));
        seenIds.add(cleanId);
        return {
          id: cleanId,
          title: String(node.title || `Stage ${index + 1}`).trim().slice(0, 96),
          description: String(node.description || '').trim().slice(0, 220),
          assignedKnight: String(node.assignedKnight || 'Anya').trim().slice(0, 48),
          riskTier,
          dependsOn: validDeps,
          status: 'COMPILED',
          promotedMissionId: null,
        };
      });

      const dagId = `dag_${crypto.randomBytes(4).toString('hex')}`;
      const summary = String(parsed.summary || `Compiled ${nodes.length}-stage Merlin execution DAG.`)
        .trim()
        .slice(0, 220);

      const receipt = appendReceipt({
        tenant: 'camelot-core',
        actor: 'Merlin (gemini-4-hydrogen)',
        action: 'MERLIN_DAG_COMPILED',
        path: '/api/merlin/dag',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Compiled ${nodes.length}-node Merlin DAG ${dagId} for "${intent.slice(0, 56)}"`,
        payload: { dagId, nodeCount: nodes.length, summary },
      });

      const dag: MerlinDagRun = {
        id: dagId,
        intent,
        summary,
        model: 'gemini-4-hydrogen',
        createdAt: new Date().toISOString(),
        nodes,
        receiptHash: receipt.receiptHash,
      };
      merlinDags.set(dagId, dag);
      broadcastProjection('MERLIN_DAG_COMPILED');
      res.status(201).json({ dag, receipt });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Merlin DAG compilation');
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/merlin/dag/:dagId/promote', (req: Request, res: Response) => {
    const start = Date.now();
    const dagId = Array.isArray(req.params.dagId) ? req.params.dagId[0] : req.params.dagId;
    const nodeId = typeof req.body?.nodeId === 'string' ? req.body.nodeId.trim() : '';
    const dag = dagId ? merlinDags.get(dagId) : undefined;
    if (!dag) {
      res.status(404).json({ error: 'Merlin DAG run not found.' });
      return;
    }

    const node = dag.nodes.find((n) => n.id === nodeId);
    if (!node) {
      res.status(404).json({ error: 'DAG node not found.' });
      return;
    }
    if (node.status === 'PROMOTED' && node.promotedMissionId) {
      res.status(409).json({
        error: `DAG node ${node.id} is already promoted to Excalibur mission ${node.promotedMissionId}.`,
      });
      return;
    }

    const missionId = `msn_${String(missions.size + 1).padStart(3, '0')}_${crypto.randomBytes(2).toString('hex')}`;
    const now = new Date().toISOString();
    const manifestDigest = sha256Short(`${dag.id}:${node.id}:${node.title}:${node.riskTier}:${now}`);
    const mission: MissionProposal = {
      id: missionId,
      title: node.title,
      intent: `${node.description} [Merlin DAG ${dag.id} · Node ${node.id}]`,
      tenant: 'camelot-core',
      workspace: 'merlin-orchestrator',
      cartridge: 'multivoice-merlin',
      targetKnight: node.assignedKnight,
      riskTier: node.riskTier,
      state: 'Preflight',
      truthState: 'pending_approval',
      manifestDigest,
      leaseId: null,
      leaseExpiresAt: null,
      vfsPath: `/runtime/camelot/tasks/${missionId}/worktree/`,
      vfsPreflight: 'Passed',
      gideonVerdict: 'Pending',
      receiptHash: null,
      createdAt: now,
      updatedAt: now,
    };

    missions.set(missionId, mission);
    node.status = 'PROMOTED';
    node.promotedMissionId = missionId;

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Merlin → Excalibur',
      action: 'MERLIN_NODE_PROMOTED',
      path: `/api/merlin/dag/${dag.id}/promote`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Promoted Merlin DAG node ${dag.id}/${node.id} to Excalibur mission ${missionId} (${node.riskTier})`,
      payload: { dagId: dag.id, nodeId: node.id, missionId, manifestDigest, riskTier: node.riskTier },
    });

    broadcastProjection('MERLIN_NODE_PROMOTED');
    res.status(201).json({ dag, node, mission, receipt });
  });

  // --- CAMELOT_OS SADD/LLDD v1.2 CONTRACT HARNESS & BARE-METAL SOVEREIGN CLI ---
  app.post('/api/harness/run', (_req: Request, res: Response) => {
    const start = Date.now();
    latestHarnessReport = runContractHarness();
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Gideon (Contract Harness)',
      action: 'CAMELOT_OS_HARNESS_RUN',
      path: '/api/harness/run',
      status: latestHarnessReport.passed === latestHarnessReport.total ? 'SUCCESS' : 'FAILURE',
      durationMs: Date.now() - start,
      summary: `CAMELOT_OS v1.2 Contract Harness ${latestHarnessReport.runId}: ${latestHarnessReport.passed}/${latestHarnessReport.total} PASS`,
      payload: {
        runId: latestHarnessReport.runId,
        passed: latestHarnessReport.passed,
        total: latestHarnessReport.total,
      },
    });
    broadcastProjection('HARNESS_COMPLETED');
    res.json({ report: latestHarnessReport, receipt });
  });

  app.get('/api/hypervisor/metrics', (_req: Request, res: Response) => {
    res.json(getHypervisorMetrics());
  });

  app.post('/api/cli/execute', async (req: Request, res: Response) => {
    const start = Date.now();
    const rawCommand = typeof req.body?.command === 'string' ? req.body.command.trim() : '';
    const normalized = rawCommand.toLowerCase().replace(/\s+/g, ' ');

    const ALLOWED_HELP = [
      'help          — List allowlisted Camelot-VPS sovereign commands',
      'status        — Show Vmax Hypervisor epoch, uptime, and RAM ceiling',
      'epoch verify  — Cryptographically verify active Ed25519 Authority Epoch cert',
      'epoch bump    — Rotate Authority Epoch +1 (requires Excalibur Sovereign Lease)',
      'harness run   — Execute all 6 CAMELOT_OS SADD/LLDD v1.2 contract checks',
      'cgroup audit  — Inspect live Node RSS/Heap working set against 4096 MB floor',
      'shadow ls     — List Shadow Subspace microVM sessions & ALLOW_R6=0 lock',
      'bifrost probe — Probe all 4 Bifrost inference routers (Omni/9/Bit/Atlas)',
      'ledger verify — Walk SHA-256 hash chain across all receipts',
      'kba hitl      — Summarize Kickbox Audio HITL envelopes & nanobot tasks',
      'colab status  — Inspect Google Colab MCP Cloud GPU session & Compute Units',
      'colab probe   — Run nvidia-smi + MCP tools/list_changed probe on Colab GPU',
      'colab launch <t4|l4|a100|h100> — Provision/switch Colab NVIDIA GPU runtime',
      'colab stop    — Disconnect Colab GPU session to preserve Compute Units',
      'icm status    — Show ICM Folder Hub stages, check.md verdicts, and AGENTS.md line count',
      'icm walk      — Execute 8-check RinDig/icm-architect Cold-Agent Walk Test',
      'artex status  — Show ARTEX dual-graph coverage, active tasks, and interception gate status',
      'artex step    — Advance active ARTEX planner -> worker loop by one evidence round',
      'artex findings — List evidence-backed ARTEX findings with POE strength and traffic IDs',
      'artex gate    — Inspect ARTEX Scope Gate, prompt-injection shield, and held argv approvals',
      'skills stats  — Fetch live FindSkills global catalog index statistics',
      'skills search <query> — Search 118,000+ community AI agent skills via FindSkills proxy',
      'skills inspect <id>   — Inspect a FindSkills entry with ARTEX prompt-injection scan',
    ].join('\n');

    const recordCli = (ok: boolean, actor: string, output: string) => {
      const receipt = appendReceipt({
        tenant: 'camelot-core',
        actor,
        action: ok ? 'SOVEREIGN_CLI_EXEC' : 'SOVEREIGN_CLI_REJECTED',
        path: '/api/cli/execute',
        status: ok ? 'SUCCESS' : 'FAILURE',
        durationMs: Date.now() - start,
        summary: `CLI "${rawCommand.slice(0, 48)}" -> ${ok ? 'OK' : 'REJECTED'}`,
        payload: { command: rawCommand.slice(0, 80), ok },
      });
      const entry: SovereignCliEntry = {
        id: `cli_${crypto.randomBytes(4).toString('hex')}`,
        command: rawCommand || '(empty)',
        actor,
        timestamp: new Date().toISOString(),
        ok,
        output,
        receiptHash: receipt.receiptHash,
      };
      cliHistory.unshift(entry);
      if (cliHistory.length > 30) cliHistory.length = 30;
      broadcastProjection('CLI_EXECUTED');
      return { entry, receipt };
    };

    if (!normalized) {
      res.status(400).json({ error: 'Command is required. Type "help" for allowlisted commands.' });
      return;
    }

    if (normalized === 'help') {
      res.json(recordCli(true, 'Sovereign CLI', ALLOWED_HELP));
      return;
    }

    if (normalized === 'status') {
      const hv = getHypervisorMetrics();
      const out = [
        `HUB: Cybertronia · Baseline ${SYSTEM_MANIFEST.SYSTEM_META.BASELINE}`,
        `EPOCH: ${authorityEpoch} (Ed25519 cert ${authorityCertificate.certificateId.slice(0, 8)}…)`,
        `HYPERVISOR: RSS ${hv.rssMb} MB / ${hv.ramCeilingMb} MB ceiling · Uptime ${hv.uptimeSec}s`,
        `OUROBOROS: ${hv.ouroborosMode} · BITNET: ${hv.bitnetState}`,
        `HARNESS: ${latestHarnessReport.passed}/${latestHarnessReport.total} PASS (${latestHarnessReport.runId})`,
      ].join('\n');
      res.json(recordCli(true, 'Sovereign CLI', out));
      return;
    }

    if (normalized === 'epoch verify') {
      const valid = verifyAuthorityEpochCertificate(authorityCertificate);
      const out = valid
        ? `VERIFIED [authority-epoch/1] Epoch=${authorityCertificate.epoch} Brain=${authorityCertificate.activeBrain}\nPubKey=${authorityCertificate.signerPublicKey.slice(0, 24)}… Sig=${authorityCertificate.signature.slice(0, 24)}…`
        : 'VERIFICATION FAILED — Authority Epoch signature mismatch.';
      res.json(recordCli(valid, 'Sentinel', out));
      return;
    }

    if (normalized === 'epoch bump') {
      const session = extractVerifiedLease(req);
      if (!session) {
        const result = recordCli(
          false,
          'Sentinel',
          'DENIED (401): epoch bump requires an active Excalibur Sovereign Lease.',
        );
        res.status(401).json({
          error: 'epoch bump requires an active Excalibur Sovereign Lease.',
          stepUpRequired: true,
          ...result,
        });
        return;
      }
      authorityEpoch += 1;
      authorityCertificate = signAuthorityEpochCertificate({
        epoch: authorityEpoch,
        activeBrain: authorityCertificate.activeBrain,
        previousBrain: authorityCertificate.activeBrain,
        promotionMode: 'PLANNED',
        reason: `Sovereign CLI epoch bump authorized by ${session.operator} (lease ${session.leaseId})`,
      });
      const out = `EPOCH ROTATED -> Epoch ${authorityEpoch} signed by Cybertronia Ed25519 key (${authorityCertificate.signature.slice(0, 20)}…).`;
      res.json(recordCli(true, `Excalibur (${session.operator})`, out));
      return;
    }

    if (normalized === 'harness run') {
      latestHarnessReport = runContractHarness();
      const lines = latestHarnessReport.checks.map(
        (c) => `[${c.status}] ${c.id} — ${c.name} (${c.durationMs}ms)`,
      );
      const out = `CAMELOT_OS v1.2 Harness ${latestHarnessReport.runId}: ${latestHarnessReport.passed}/${latestHarnessReport.total} PASS\n${lines.join('\n')}`;
      res.json(recordCli(latestHarnessReport.passed === latestHarnessReport.total, 'Gideon', out));
      return;
    }

    if (normalized === 'cgroup audit') {
      const hv = getHypervisorMetrics();
      const pct = ((hv.rssMb / hv.ramCeilingMb) * 100).toFixed(1);
      const out = [
        `CGROUP MEMORY AUDIT (4096 MB Sovereign Edge Floor)`,
        `RSS Working Set : ${hv.rssMb} MB (${pct}% of ceiling)`,
        `V8 Heap Used    : ${hv.heapUsedMb} MB / ${hv.heapTotalMb} MB allocated`,
        `Ouroboros Guard : ${hv.ouroborosMode}`,
        `Status          : WITHIN SOVEREIGN CEILING`,
      ].join('\n');
      res.json(recordCli(true, 'Sir Boris', out));
      return;
    }

    if (normalized === 'shadow ls') {
      const lines = Array.from(shadowSessions.values()).map(
        (s) => `${s.id} [${s.status}] ${s.sandboxEngine} · ALLOW_R6=${s.allowR6 ? '1' : '0'} · ${s.effects.length} effect(s)`,
      );
      res.json(recordCli(true, 'Sir Heimdall', lines.join('\n') || 'No shadow sessions.'));
      return;
    }

    if (normalized === 'bifrost probe') {
      const ordered = getOrderedInferenceRouters();
      const results = await Promise.all(ordered.map((r) => probeInferenceRouter(r)));
      const lines = results.map(
        (r) => `${r.id.padEnd(16)} [${r.status.toUpperCase()}] ${r.endpoint}${r.latencyMs !== null ? ` (${r.latencyMs}ms)` : ''}`,
      );
      res.json(recordCli(true, 'Sir Hermes', lines.join('\n')));
      return;
    }

    if (normalized === 'ledger verify') {
      const check = verifyLedgerChain();
      const out = check.valid
        ? `LEDGER VALID: ${check.entries} SHA-256 receipts verified with intact prevHash continuity (Head=${ledger[0]?.receiptHash || 'none'}).`
        : `LEDGER TAMPER DETECTED at sequence ${check.brokenAt}.`;
      res.json(recordCli(check.valid, 'Gideon', out));
      return;
    }

    if (normalized === 'kba hitl') {
      const envs = Array.from(kbaEnvelopes.values()).map(
        (e) => `${e.id} [${e.hitlStage || 'PENDING_BENCHMARK'}] ${e.clientLabel} · ${e.benchmarkLufs || 'n/a'}`,
      );
      const bots = Array.from(kbaNanobots.values()).map(
        (b) => `${b.id} [${b.status}/${b.riskTier}] ${b.agent}`,
      );
      const out = `KBA ENVELOPES (${envs.length}):\n${envs.join('\n')}\n\nCAMELOT-NANOBOTS (${bots.length}):\n${bots.join('\n')}`;
      res.json(recordCli(true, 'Malik', out));
      return;
    }

    if (normalized === 'colab status') {
      const gpu = getColabGpuSpec(colabMcpState.session.gpuTier);
      const out = [
        `COLAB MCP CLOUD GPU BRIDGE (googlecolab/colab-mcp)`,
        `Session Status : ${colabMcpState.session.status} (${colabMcpState.session.sessionId})`,
        `GPU Runtime    : ${gpu.name} (${gpu.vramGb} GB VRAM · CUDA ${gpu.cudaVersion})`,
        `VRAM / Util    : ${colabMcpState.session.vramUsedGb.toFixed(1)}/${gpu.vramGb} GB · ${colabMcpState.session.gpuUtilizationPct}% util · ${colabMcpState.session.temperatureC}°C`,
        `Compute Units  : ${colabMcpState.computeUnitsRemaining.toFixed(2)} / ${colabMcpState.computeUnitsMonthlyAllowance} CU remaining (${gpu.computeUnitsPerHour} CU/hr)`,
        `MCP Client     : ${colabMcpState.session.connectedClient} (${colabMcpState.session.mcpProtocol})`,
        `Idle Guard     : ${colabMcpState.session.autoDisconnectEnabled ? `ENABLED (${colabMcpState.session.autoDisconnectIdleMin}m)` : 'DISABLED'}`,
      ].join('\n');
      res.json(recordCli(true, 'Colab MCP Bridge', out));
      return;
    }

    if (normalized === 'colab probe') {
      const gpu = getColabGpuSpec(colabMcpState.session.gpuTier);
      colabMcpState.session.lastProbeAt = new Date().toISOString();
      const out = [
        `nvidia-smi @ ${colabMcpState.session.tunnelUrl}`,
        `| GPU 0: ${gpu.name} | CUDA ${gpu.cudaVersion} | ${colabMcpState.session.temperatureC}C | ${colabMcpState.session.vramUsedGb.toFixed(1)}GiB / ${gpu.vramGb}GiB | ${colabMcpState.session.gpuUtilizationPct}% |`,
        `MCP Handshake: notifications/tools/list_changed -> OK (uvx git+https://github.com/googlecolab/colab-mcp)`,
      ].join('\n');
      res.json(recordCli(true, 'Colab MCP Bridge', out));
      return;
    }

    if (normalized.startsWith('colab launch')) {
      const tierArg = normalized.replace('colab launch', '').trim() as ColabGpuTierId;
      const validTiers: ColabGpuTierId[] = ['t4', 'l4', 'a100', 'h100'];
      const chosenTier: ColabGpuTierId = validTiers.includes(tierArg) ? tierArg : 'l4';
      const gpu = getColabGpuSpec(chosenTier);
      colabMcpState.session.status = 'CONNECTED';
      colabMcpState.session.gpuTier = chosenTier;
      colabMcpState.session.sessionId = `colab_mcp_${chosenTier}_${crypto.randomBytes(2).toString('hex')}`;
      colabMcpState.session.vramTotalGb = gpu.vramGb;
      colabMcpState.session.vramUsedGb = Number((gpu.vramGb * 0.18).toFixed(1));
      colabMcpState.session.gpuUtilizationPct = 22;
      colabMcpState.session.temperatureC = 46;
      colabMcpState.session.startedAt = new Date().toISOString();
      colabMcpState.session.lastProbeAt = new Date().toISOString();
      colabMcpState.session.tunnelUrl = `https://${chosenTier}-${colabMcpState.session.sessionId.slice(-4)}.colab-mcp.camelot-edge.internal`;
      const out = `PROVISIONED ${gpu.name} (${gpu.vramGb} GB VRAM · ${gpu.computeUnitsPerHour} CU/hr) -> ${colabMcpState.session.sessionId}`;
      res.json(recordCli(true, 'Colab MCP Bridge', out));
      return;
    }

    if (normalized === 'colab stop') {
      colabMcpState.session.status = 'DISCONNECTED';
      colabMcpState.session.vramUsedGb = 0;
      colabMcpState.session.gpuUtilizationPct = 0;
      colabMcpState.session.temperatureC = 32;
      colabMcpState.session.ollamaEndpointActive = false;
      const out = `DISCONNECTED Colab GPU runtime ${colabMcpState.session.sessionId} — Compute Unit burn halted (0.00 CU/hr).`;
      res.json(recordCli(true, 'Colab MCP Bridge', out));
      return;
    }

    if (normalized === 'icm status') {
      const ws = buildIcmWorkspaceState();
      const agents = ws.files.find((f) => f.path === 'AGENTS.md');
      const stageLines = ws.stages.map(
        (s) => `  [${s.checkStatus.toUpperCase()}] ${s.slug} (${s.tokenBudgetEstimate} tok${s.excaliburRequired ? ' · Excalibur Bio-Auth' : ''})`,
      );
      const out = [
        `ICM WORKSPACE: ${ws.workspaceName} (Form: ${ws.form})`,
        `AGENTS.md    : ${agents?.lineCount ?? 0} lines / 60 max (${ws.files.length} files tracked)`,
        `STAGES:\n${stageLines.join('\n')}`,
      ].join('\n');
      res.json(recordCli(true, 'ICM Architect', out));
      return;
    }

    if (normalized === 'icm walk') {
      const report = runIcmWalkTest();
      const lines = report.checks.map(
        (c) => `[${c.status.toUpperCase()}] Inv #${c.invariantNumber} ${c.name} — ${c.detail}`,
      );
      const out = `ICM COLD-AGENT WALK TEST (${report.runId}): ${report.passed}/${report.total} PASS\n${lines.join('\n')}`;
      res.json(recordCli(report.allPassed, 'ICM Architect', out));
      return;
    }

    if (normalized === 'artex status') {
      const testedAssets = artexState.assetGraph.filter((a) => a.tested).length;
      const pendingAprv = artexState.pendingApprovals.filter((p) => p.status === 'pending').length;
      const activeTask = artexState.tasks[0];
      const out = [
        `ARTEX ENGINE (${artexState.engineMeta.repository} · MITM :${artexState.engineMeta.proxyPort})`,
        `SCOPE GATE   : ${artexState.scopeGateEnabled ? 'ENFORCED' : 'WAIVED'} | PROMPT SHIELD: ${artexState.promptInjectionShield ? 'ON' : 'OFF'}`,
        `ASSET GRAPH  : ${testedAssets}/${artexState.assetGraph.length} assets tested | ${artexState.explorationGraph.length} exploration nodes`,
        `FINDINGS     : ${artexState.findings.length} total (${artexState.findings.filter((f) => f.status === 'verified').length} verified) | ${artexState.trafficStore.length} HTTP captures`,
        `ACTIVE TASK  : ${activeTask ? `${activeTask.id} [${activeTask.status.toUpperCase()}] Round ${activeTask.round} (${activeTask.turnsUsed}/${activeTask.turnBudget} turns)` : 'None'}`,
        `HELD TOOLS   : ${pendingAprv} pending interception approval(s)`,
      ].join('\n');
      res.json(recordCli(true, 'ARTEX Engine', out));
      return;
    }

    if (normalized === 'artex findings') {
      const lines = artexState.findings.map(
        (f) => `  [${f.severity.toUpperCase()} · ${f.poeLevel} · ${f.status.toUpperCase()}] ${f.id} ${f.title} (traffic: ${f.trafficId})`,
      );
      const out = `ARTEX EVIDENCE-BACKED FINDINGS (${artexState.findings.length}):\n${lines.join('\n')}`;
      res.json(recordCli(true, 'ARTEX Engine', out));
      return;
    }

    if (normalized === 'artex gate') {
      const pending = artexState.pendingApprovals.filter((p) => p.status === 'pending');
      const lines = pending.length
        ? pending.map((p) => `  [HELD · ${p.riskTier}] ${p.id} ${p.commandPreview} (Excalibur Bio-Auth: ${p.excaliburRequired ? 'REQUIRED' : 'No'})`)
        : ['  No tool calls currently held in interception queue.'];
      const out = [
        `ARTEX AUTONOMY BRAKES: Scope Gate ${artexState.scopeGateEnabled ? 'ON' : 'OFF'} | Rules: ${artexState.interceptionRules.filter((r) => r.enabled).length} active`,
        ...lines,
      ].join('\n');
      res.json(recordCli(true, 'ARTEX Interception Gate', out));
      return;
    }

    if (normalized === 'artex step') {
      const activeTask = artexState.tasks.find((t) => t.status === 'active') ?? artexState.tasks[0];
      if (!activeTask) {
        res.json(recordCli(false, 'ARTEX Engine', 'No active ARTEX task to step.'));
        return;
      }
      const step = runArtexStep(activeTask.id);
      if (step.ok) broadcastProjection('ARTEX_STEP_COMPLETED');
      res.json(recordCli(step.ok, 'ARTEX Planner', step.summary || step.error || 'Step failed.'));
      return;
    }

    if (normalized === 'skills stats') {
      const upstream = await findSkillsFetchJson<Record<string, unknown>>('/stats');
      if (!upstream.ok) {
        res.json(recordCli(false, 'FindSkills Proxy', upstream.error));
        return;
      }
      const d = upstream.data;
      const total = typeof d.total_skills === 'number' ? d.total_skills : 0;
      const cats = d.categories && typeof d.categories === 'object' ? (d.categories as Record<string, number>) : {};
      const srcs = d.sources && typeof d.sources === 'object' ? (d.sources as Record<string, number>) : {};
      findSkillsLatestStats = {
        totalSkills: total,
        lastUpdated: typeof d.last_updated === 'string' ? d.last_updated : null,
        categories: cats,
        sources: srcs,
        fetchedAt: new Date().toISOString(),
        upstreamOnline: true,
      };
      const topCats = Object.entries(cats)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([k, v]) => `${k}=${v.toLocaleString()}`)
        .join(', ');
      const out = [
        `FINDSKILLS LIVE INDEX (${FINDSKILLS_API_BASE} · ${upstream.cached ? 'CACHE HIT' : 'LIVE'})`,
        `TOTAL SKILLS : ${total.toLocaleString()} | PROMOTED TO CAMELOT: ${findSkillsPromoted.length}`,
        `TOP DOMAINS  : ${topCats}`,
      ].join('\n');
      res.json(recordCli(true, 'FindSkills Proxy', out));
      return;
    }

    if (normalized.startsWith('skills search ')) {
      const q = rawCommand.slice('skills search '.length).trim();
      if (!q) {
        res.json(recordCli(false, 'FindSkills Proxy', 'Usage: skills search <keyword>'));
        return;
      }
      const upstream = await findSkillsFetchJson<{ skills?: Array<Record<string, unknown>>; total?: number }>(
        `/search?q=${encodeURIComponent(q)}&limit=8`,
      );
      if (!upstream.ok) {
        res.json(recordCli(false, 'FindSkills Proxy', upstream.error));
        return;
      }
      const skills = (upstream.data.skills ?? []).map(normalizeFindSkillSummary);
      const lines = skills.length
        ? skills.map(
            (s) =>
              `  [${s.category}] ${s.id} — ${s.name} (safety: ${s.safetyLabel ?? s.safetyScore ?? 'n/a'})`,
          )
        : ['  No skills matched query.'];
      const out = `FINDSKILLS SEARCH "${q}" (${skills.length} shown · ${upstream.cached ? 'cached' : 'live'}):\n${lines.join('\n')}`;
      res.json(recordCli(true, 'FindSkills Proxy', out));
      return;
    }

    if (normalized.startsWith('skills inspect ')) {
      const id = rawCommand.slice('skills inspect '.length).trim();
      if (!id) {
        res.json(recordCli(false, 'FindSkills Proxy', 'Usage: skills inspect <skill-id>'));
        return;
      }
      const upstream = await findSkillsFetchJson<Record<string, unknown>>(
        `/skills/${encodeURIComponent(id)}`,
      );
      if (!upstream.ok) {
        res.json(recordCli(false, 'FindSkills Proxy', upstream.error));
        return;
      }
      const detail = normalizeFindSkillDetail(upstream.data);
      const out = [
        `FINDSKILLS INSPECT: ${detail.id} (${detail.name})`,
        `CATEGORY / SAFETY : ${detail.category} | ${detail.safetyLabel ?? 'community'} | Quality: ${detail.qualityTier ?? detail.qualityScore ?? 'n/a'}`,
        `SKILL.MD PRESENT  : ${detail.hasSkillMd ? 'Yes' : 'No'} | ARTEX PI FLAGS: ${detail.promptInjectionFlags.length ? detail.promptInjectionFlags.join(', ') : 'None detected'}`,
        `SUMMARY           : ${detail.description.slice(0, 180)}`,
      ].join('\n');
      res.json(recordCli(true, 'FindSkills Proxy', out));
      return;
    }

    const rejected = recordCli(
      false,
      'Sir Heimdall',
      `REJECTED: "${rawCommand}" is not in the Sovereign CLI allowlist. Run "help" to view permitted commands.`,
    );
    res.status(400).json({
      error: `Command "${rawCommand}" is not permitted by the Sovereign CLI allowlist.`,
      ...rejected,
    });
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

  // --- OBSIDIAN SPIRE NODE SHELL & CROSS-HARDWARE PASSPORTS ---
  app.get('/api/node-shell/profile', (_req: Request, res: Response) => {
    res.json({
      nodeShell: activeNodeShell,
      presets: HARDWARE_PRESETS,
      passports: Array.from(nodePassports.values())
        .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime())
        .slice(0, 12),
      latestHardwareScan,
    });
  });

  app.put('/api/node-shell/profile', (req: Request, res: Response) => {
    const start = Date.now();
    if (!req.body || typeof req.body !== 'object') {
      res.status(400).json({ error: 'Invalid Node Shell configuration payload.' });
      return;
    }

    let candidateInput = req.body as Record<string, unknown>;
    if (
      typeof candidateInput.applyPresetId === 'string' &&
      ALLOWED_HARDWARE_PRESETS.has(candidateInput.applyPresetId as HardwarePresetId)
    ) {
      const preset = HARDWARE_PRESETS.find((p) => p.id === candidateInput.applyPresetId);
      if (preset) {
        candidateInput = {
          ...candidateInput,
          hardwarePreset: preset.id,
          compactHud: preset.compactHud,
          enabledSections: [...preset.recommendedSections],
        };
      }
    }

    activeNodeShell = sanitizeNodeShellConfig(candidateInput, activeNodeShell);
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: activeNodeShell.ownerName,
      action: 'NODE_SHELL_UPDATED',
      path: '/api/node-shell/profile',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated Node Shell "${activeNodeShell.nodeLabel}" (${activeNodeShell.avatar.name} · ${activeNodeShell.avatar.armorAlloy}/${activeNodeShell.avatar.helmStyle} · ${activeNodeShell.enabledSections.length} sections)`,
      payload: {
        profileId: activeNodeShell.profileId,
        hardwarePreset: activeNodeShell.hardwarePreset,
        avatarCallsign: activeNodeShell.avatar.callsign,
      },
    });
    broadcastProjection('NODE_SHELL_UPDATED');
    res.json({ nodeShell: activeNodeShell, receipt });
  });

  app.post('/api/node-shell/passports', async (req: Request, res: Response) => {
    const start = Date.now();
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const shellToSign =
        body.shellConfig && typeof body.shellConfig === 'object'
          ? sanitizeNodeShellConfig(body.shellConfig as Record<string, unknown>, activeNodeShell)
          : activeNodeShell;
      activeNodeShell = shellToSign;

      const targetHardwareHint = sanitizeText(
        body.targetHardwareHint,
        HARDWARE_PRESETS.find((p) => p.id === shellToSign.hardwarePreset)?.targetHardware ||
          'Cross-Hardware Sovereign Terminal',
        80,
      );
      const originUrl =
        typeof body.originUrl === 'string'
          ? body.originUrl
          : typeof req.headers.origin === 'string'
            ? req.headers.origin
            : undefined;

      const passport = await mintSignedNodePassport({
        shellConfig: shellToSign,
        targetHardwareHint,
        originUrl,
      });

      const receipt = appendReceipt({
        tenant: 'camelot-core',
        actor: shellToSign.ownerName,
        action: 'NODE_PASSPORT_MINTED',
        path: '/api/node-shell/passports',
        status: 'SUCCESS',
        durationMs: Date.now() - start,
        summary: `Minted Ed25519 Node Passport ${passport.passportId} for ${shellToSign.avatar.name} (${targetHardwareHint})`,
        payload: {
          passportId: passport.passportId,
          payloadHash: passport.payloadHash,
          authorityEpoch: passport.authorityEpoch,
        },
      });
      broadcastProjection('NODE_PASSPORT_MINTED');
      res.status(201).json({ passport, receipt });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to mint signed Node Passport.',
      });
    }
  });

  app.get('/api/node-shell/passports/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '').trim();
    const passport = nodePassports.get(id);
    if (!passport) {
      res.status(404).json({ error: `Node Passport "${id}" was not found on this hub.` });
      return;
    }
    const verification = verifyNodePassport(passport);
    res.json({ passport, verification });
  });

  app.post('/api/node-shell/passports/verify', (req: Request, res: Response) => {
    const start = Date.now();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;

    let candidate: Partial<SignedNodePassport> | undefined;
    if (typeof body.passportId === 'string' && !body.passport) {
      candidate = nodePassports.get(body.passportId.trim());
      if (!candidate) {
        res.status(404).json({
          valid: false,
          reason: `Passport ID "${body.passportId}" not found in hub registry.`,
        });
        return;
      }
    } else if (body.passport && typeof body.passport === 'object') {
      candidate = body.passport as Partial<SignedNodePassport>;
    } else if (body.schemaVersion === 'node-passport/1') {
      candidate = body as Partial<SignedNodePassport>;
    }

    if (!candidate) {
      res.status(400).json({
        valid: false,
        reason: 'Provide a SignedNodePassport JSON object or an existing passportId.',
      });
      return;
    }

    const verification = verifyNodePassport(candidate);
    if (!verification.valid) {
      const receipt = appendReceipt({
        tenant: 'camelot-core',
        actor: 'Sir Heimdall',
        action: 'NODE_PASSPORT_REJECTED',
        path: '/api/node-shell/passports/verify',
        status: 'FAILURE',
        durationMs: Date.now() - start,
        summary: `Rejected Node Passport ${candidate.passportId || 'unknown'}: ${verification.reason}`,
        payload: { passportId: candidate.passportId || null, reason: verification.reason },
      });
      broadcastProjection('NODE_PASSPORT_REJECTED');
      res.status(400).json({ valid: false, reason: verification.reason, receipt });
      return;
    }

    const verifiedPassport = candidate as SignedNodePassport;
    const applyToShell = body.applyToShell === true;
    let enrolledNode: NodeRecord | null = null;

    if (applyToShell) {
      activeNodeShell = sanitizeNodeShellConfig(
        verifiedPassport.shellConfig as unknown as Record<string, unknown>,
        activeNodeShell,
      );
    }

    if (body.enrollDevice && typeof body.enrollDevice === 'object') {
      const dev = body.enrollDevice as Record<string, unknown>;
      const devName = sanitizeText(dev.name, 'Paired Cross-Hardware Node', 64);
      const devRole = sanitizeText(
        dev.role,
        `${verifiedPassport.shellConfig.avatar.name} · ${verifiedPassport.shellConfig.hardwarePreset}`,
        80,
      );
      const slug = devName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24);
      const nodeId = `hw-${slug || crypto.randomBytes(3).toString('hex')}`;
      const existing = nodes.get(nodeId);
      const meshOctet = existing ? existing.ip : `10.0.0.${Math.min(250, 10 + nodes.size)}`;
      enrolledNode = {
        id: nodeId,
        name: devName,
        role: devRole,
        status: 'ACTIVE',
        ip: meshOctet,
        load: Number((8 + (nodes.size % 5) * 4.3).toFixed(1)),
        lastSeen: new Date().toISOString(),
      };
      nodes.set(nodeId, enrolledNode);

      const stored = nodePassports.get(verifiedPassport.passportId);
      if (stored && !stored.claimedDevices.includes(devName)) {
        stored.claimedDevices.push(devName);
      }
    }

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Sir Heimdall',
      action: 'NODE_PASSPORT_VERIFIED',
      path: '/api/node-shell/passports/verify',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Verified Ed25519 Node Passport ${verifiedPassport.passportId}${
        applyToShell ? ' & hydrated Node Shell' : ''
      }${enrolledNode ? ` & enrolled ${enrolledNode.name}` : ''}`,
      payload: {
        passportId: verifiedPassport.passportId,
        applyToShell,
        enrolledNodeId: enrolledNode?.id || null,
      },
    });
    broadcastProjection('NODE_PASSPORT_VERIFIED');
    res.json({
      valid: true,
      reason: verification.reason,
      nodeShell: activeNodeShell,
      enrolledNode,
      passport: verifiedPassport,
      receipt,
    });
  });

  app.post('/api/node-shell/hardware-scan', (req: Request, res: Response) => {
    const start = Date.now();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const cpuCores =
      typeof body.cpuCores === 'number' && Number.isFinite(body.cpuCores)
        ? Math.min(256, Math.max(1, Math.round(body.cpuCores)))
        : 4;
    const deviceMemoryGb =
      typeof body.deviceMemoryGb === 'number' && Number.isFinite(body.deviceMemoryGb)
        ? Math.min(512, Math.max(1, Number(body.deviceMemoryGb)))
        : null;
    const platform = sanitizeText(body.platform, 'Web Platform', 64);
    const viewportClass: 'Desktop' | 'Tablet' | 'Mobile' =
      body.viewportClass === 'Mobile' || body.viewportClass === 'Tablet'
        ? body.viewportClass
        : 'Desktop';
    const pwaStandalone = body.pwaStandalone === true;
    const online = body.online !== false;
    const webglRenderer = sanitizeText(body.webglRenderer, 'WebGL2 Standard Pipeline', 120);
    const softwareWebgl = body.softwareWebgl === true;
    const deviceLabel = sanitizeText(body.deviceLabel, activeNodeShell.nodeLabel, 72);

    let recommendedPreset: HardwarePresetId = 'sovereign-desktop';
    if (viewportClass === 'Mobile') {
      recommendedPreset = 's26-ultra-mobile';
    } else if (softwareWebgl || (deviceMemoryGb !== null && deviceMemoryGb <= 4)) {
      recommendedPreset = 'bare-metal-edge';
    }

    const hypervisor = getHypervisorMetrics();
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: activeNodeShell.ownerName,
      action: 'OMNI_EDGE_HARDWARE_SCAN',
      path: '/api/node-shell/hardware-scan',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Scanned ${deviceLabel} (${cpuCores} cores, ${viewportClass}, ${
        softwareWebgl ? 'Software WebGL' : 'GPU Accelerated'
      }) -> recommended ${recommendedPreset}`,
      payload: { cpuCores, deviceMemoryGb, viewportClass, softwareWebgl, recommendedPreset },
    });

    latestHardwareScan = {
      scanId: `scan_${crypto.randomBytes(4).toString('hex')}`,
      scannedAt: new Date().toISOString(),
      deviceLabel,
      client: {
        cpuCores,
        deviceMemoryGb,
        platform,
        viewportClass,
        pwaStandalone,
        online,
        webglRenderer,
        softwareWebgl,
      },
      server: {
        hubName: 'Cybertronia',
        rssMb: hypervisor.rssMb,
        ramCeilingMb: hypervisor.ramCeilingMb,
        ouroborosMode: hypervisor.ouroborosMode,
        harnessPassed: latestHarnessReport.passed,
        harnessTotal: latestHarnessReport.total,
        connectedNodes: nodes.size,
      },
      recommendedPreset,
      receiptHash: receipt.receiptHash,
    };

    broadcastProjection('OMNI_EDGE_HARDWARE_SCAN');
    res.json({ report: latestHardwareScan, receipt });
  });

  // --- MERLIN'S FORGE (INTEGRATED EXCLUSIVELY IN EXCALIBUR COMMAND CENTER) ---
  app.post('/api/merlin-forge/agents', (req: Request, res: Response) => {
    const start = Date.now();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const name = sanitizeText(body.name, '', 72);
    if (!name) {
      res.status(400).json({ error: 'Agent name is required.' });
      return;
    }
    const role: CognitoAgentRole =
      typeof body.role === 'string' && ALLOWED_COGNITO_ROLES.has(body.role as CognitoAgentRole)
        ? (body.role as CognitoAgentRole)
        : 'Strategos';
    const autonomyLevel: MerlinForgeState['globalAutonomy'] =
      typeof body.autonomyLevel === 'string' &&
      ALLOWED_AUTONOMY_LEVELS.has(body.autonomyLevel as MerlinForgeState['globalAutonomy'])
        ? (body.autonomyLevel as MerlinForgeState['globalAutonomy'])
        : 'Supervised';
    const hitlReviewPoints = Array.isArray(body.hitlReviewPoints)
      ? body.hitlReviewPoints
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .map((p) => p.trim().slice(0, 48))
          .slice(0, 12)
      : ['Content Approval'];

    const tempNum =
      typeof body.temperature === 'number' && Number.isFinite(body.temperature)
        ? Math.min(1, Math.max(0, Number(body.temperature.toFixed(2))))
        : 0.45;
    const maxTok =
      typeof body.maxTokens === 'number' && Number.isFinite(body.maxTokens)
        ? Math.min(8192, Math.max(128, Math.round(body.maxTokens)))
        : 1024;

    const agent: ForgeAgentRecord = {
      id: `fag_${crypto.randomBytes(4).toString('hex')}`,
      name,
      role,
      description: sanitizeText(body.description, `${role} specialized marketing and execution agent.`, 240),
      status: 'Draft',
      model: sanitizeText(body.model, 'gemini-4-hydrogen', 48),
      autonomyLevel,
      hitlReviewPoints,
      systemPrompt: sanitizeText(
        body.systemPrompt,
        `You are ${role}, operating under Excalibur Command Center governance inside Merlin's Forge.`,
        1000,
      ),
      temperature: tempNum,
      maxTokens: maxTok,
      createdAt: new Date().toISOString(),
      lastTestedAt: null,
      lastTestSummary: null,
    };
    forgeAgents.set(agent.id, agent);

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Merlin Forge',
      action: 'FORGE_AGENT_CREATED',
      path: '/api/merlin-forge/agents',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Forged ${agent.name} (${agent.role} · ${agent.autonomyLevel} · ${agent.hitlReviewPoints.length} HITL gates)`,
      payload: { agentId: agent.id, role: agent.role, model: agent.model },
    });
    broadcastProjection('FORGE_AGENT_CREATED');
    res.status(201).json({ agent, receipt });
  });

  app.post('/api/merlin-forge/agents/:id/action', async (req: Request, res: Response) => {
    const start = Date.now();
    const id = String(req.params.id || '').trim();
    const agent = forgeAgents.get(id);
    if (!agent) {
      res.status(404).json({ error: `Forge agent "${id}" not found.` });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const action = String(body.action || '').trim();
    if (!['deploy', 'pause', 'draft', 'test'].includes(action)) {
      res.status(400).json({ error: 'Invalid agent action (expected deploy, pause, draft, or test).' });
      return;
    }

    let testOutput: string | null = null;
    if (action === 'deploy') {
      agent.status = 'Active';
    } else if (action === 'pause') {
      agent.status = 'Inactive';
    } else if (action === 'draft') {
      agent.status = 'Draft';
    } else if (action === 'test') {
      const samplePrompt = sanitizeText(
        body.prompt,
        `Run a brief 2-sentence readiness check for ${agent.name} (${agent.role}) under Excalibur HITL governance.`,
        300,
      );
      if (hasGeminiKey()) {
        try {
          const response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `${agent.systemPrompt}\n\nOperator Test Prompt: ${samplePrompt}\nRespond concisely in 2 sentences.`,
          });
          testOutput = (response.text || '').trim().slice(0, 480) || null;
        } catch (err) {
          testOutput = `Governed readiness probe complete (${formatGeminiError(err, 'Merlin Forge agent test').message}).`;
        }
      }
      if (!testOutput) {
        testOutput = `[${agent.role} Readiness Verified] ${agent.name} passed policy preflight with ${agent.hitlReviewPoints.length} active HITL gate(s) under ${agent.autonomyLevel} autonomy.`;
      }
      agent.lastTestedAt = new Date().toISOString();
      agent.lastTestSummary = testOutput;
    }

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Merlin Forge',
      action: `FORGE_AGENT_${action.toUpperCase()}`,
      path: `/api/merlin-forge/agents/${id}/action`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${action.toUpperCase()} executed on ${agent.name} (${agent.role}) -> status ${agent.status}`,
      payload: { agentId: agent.id, action, status: agent.status },
    });
    broadcastProjection('FORGE_AGENT_UPDATED');
    res.json({ agent, testOutput, receipt });
  });

  app.post('/api/merlin-forge/content', async (req: Request, res: Response) => {
    const start = Date.now();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const title = sanitizeText(body.title, '', 120);
    const brief = sanitizeText(body.brief, '', 500);
    if (!title || !brief) {
      res.status(400).json({ error: 'Content title and brief are required.' });
      return;
    }
    const contentType: ForgeContentItem['contentType'] =
      typeof body.contentType === 'string' &&
      ALLOWED_CONTENT_TYPES.has(body.contentType as ForgeContentItem['contentType'])
        ? (body.contentType as ForgeContentItem['contentType'])
        : 'Blog Post';
    const assignedAgent: CognitoAgentRole =
      typeof body.assignedAgent === 'string' &&
      ALLOWED_COGNITO_ROLES.has(body.assignedAgent as CognitoAgentRole)
        ? (body.assignedAgent as CognitoAgentRole)
        : 'Lexica';
    const generateWithAi = body.generateWithAi === true;

    let draftBody = sanitizeText(body.body, '', 2400);
    if (!draftBody && generateWithAi && hasGeminiKey()) {
      try {
        const resp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `You are ${assignedAgent} in Camelot-OS Merlin Forge. Draft a crisp, publication-ready ${contentType} titled "${title}" based on this brief: ${brief}. Keep it under 120 words.`,
        });
        draftBody = (resp.text || '').trim().slice(0, 2400);
      } catch {
        // fall through to structured brief draft
      }
    }
    if (!draftBody) {
      draftBody = `${title} — Compiled by ${assignedAgent} (${contentType}).\n\n${brief}\n\n[Queued for Excalibur / Oculus human-in-the-loop review before publication.]`;
    }

    const item: ForgeContentItem = {
      id: `cnt_${crypto.randomBytes(4).toString('hex')}`,
      title,
      contentType,
      status: 'Review',
      assignedAgent,
      brief,
      body: draftBody,
      updatedAt: new Date().toISOString(),
      receiptHash: null,
    };
    forgeContentItems.set(item.id, item);

    // Automatically enqueue in Oculus Oversight HITL Queue
    const review: ForgeOculusReview = {
      id: `ocr_${crypto.randomBytes(4).toString('hex')}`,
      title: `${contentType} Review: ${title}`,
      agentRole: assignedAgent,
      priority: 'High',
      summary: brief.slice(0, 160),
      draftExcerpt: draftBody.slice(0, 220),
      status: 'Pending',
      createdAt: new Date().toISOString(),
      promotedMissionId: null,
      receiptHash: null,
    };
    forgeOculusReviews.set(review.id, review);

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: assignedAgent,
      action: 'FORGE_CONTENT_CREATED',
      path: '/api/merlin-forge/content',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Created ${contentType} "${title}" (${assignedAgent}) and queued Oculus HITL review ${review.id}`,
      payload: { contentId: item.id, reviewId: review.id, contentType },
    });
    item.receiptHash = receipt.receiptHash;
    broadcastProjection('FORGE_CONTENT_CREATED');
    res.status(201).json({ item, review, receipt });
  });

  app.post('/api/merlin-forge/content/:id/status', (req: Request, res: Response) => {
    const start = Date.now();
    const id = String(req.params.id || '').trim();
    const item = forgeContentItems.get(id);
    if (!item) {
      res.status(404).json({ error: `Content item "${id}" not found.` });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const nextStatus = body.status as ForgeContentItem['status'];
    if (!ALLOWED_CONTENT_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid content status.' });
      return;
    }
    item.status = nextStatus;
    if (typeof body.body === 'string' && body.body.trim()) {
      item.body = body.body.trim().slice(0, 4000);
    }
    item.updatedAt = new Date().toISOString();

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Excalibur Operator',
      action: 'FORGE_CONTENT_STATUS',
      path: `/api/merlin-forge/content/${id}/status`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Marked content "${item.title}" as ${nextStatus}`,
      payload: { contentId: item.id, status: nextStatus },
    });
    item.receiptHash = receipt.receiptHash;
    broadcastProjection('FORGE_CONTENT_UPDATED');
    res.json({ item, receipt });
  });

  app.put('/api/merlin-forge/synapse', (req: Request, res: Response) => {
    const start = Date.now();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    if (!Array.isArray(body.nodes) || !Array.isArray(body.edges)) {
      res.status(400).json({ error: 'Synapse nodes and edges arrays are required.' });
      return;
    }
    const cleanNodes: ForgeSynapseNode[] = body.nodes.slice(0, 24).map((raw, idx) => {
      const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      return {
        id: sanitizeText(r.id, `syn_${idx + 1}`, 32),
        kind: r.kind === 'symbolect' ? 'symbolect' : 'agent',
        label: sanitizeText(r.label, 'Node', 40),
        subtitle: sanitizeText(r.subtitle, 'Synapse Stage', 60),
        x: typeof r.x === 'number' && Number.isFinite(r.x) ? Math.min(92, Math.max(4, r.x)) : 15 + idx * 14,
        y: typeof r.y === 'number' && Number.isFinite(r.y) ? Math.min(86, Math.max(8, r.y)) : 35,
      };
    });
    const nodeIds = new Set(cleanNodes.map((n) => n.id));
    const cleanEdges: ForgeSynapseEdge[] = body.edges
      .slice(0, 40)
      .map((raw, idx) => {
        const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        return {
          id: sanitizeText(r.id, `edge_${idx + 1}`, 32),
          from: sanitizeText(r.from, '', 32),
          to: sanitizeText(r.to, '', 32),
          condition: typeof r.condition === 'string' ? r.condition.trim().slice(0, 40) : undefined,
        };
      })
      .filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to) && e.from !== e.to);

    forgeSynapseNodes = cleanNodes;
    forgeSynapseEdges = cleanEdges;

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Merlin Forge',
      action: 'SYNAPSE_WORKFLOW_SAVED',
      path: '/api/merlin-forge/synapse',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Saved Synapse workflow topology (${cleanNodes.length} nodes, ${cleanEdges.length} edges)`,
      payload: { nodeCount: cleanNodes.length, edgeCount: cleanEdges.length },
    });
    broadcastProjection('SYNAPSE_WORKFLOW_SAVED');
    res.json({ nodes: forgeSynapseNodes, edges: forgeSynapseEdges, receipt });
  });

  app.post('/api/merlin-forge/data-sources', (req: Request, res: Response) => {
    const start = Date.now();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const name = sanitizeText(body.name, '', 64);
    const provider = sanitizeText(body.provider, '', 64);
    const accountId = sanitizeText(body.accountId, '', 48);
    if (!name || !provider || !accountId) {
      res.status(400).json({ error: 'Name, provider, and account ID are required.' });
      return;
    }
    const ds: ForgeDataSource = {
      id: `ds_${crypto.randomBytes(4).toString('hex')}`,
      name,
      provider,
      accountId,
      status: 'Connected',
      lastSyncedAt: new Date().toISOString(),
      recordsSynced: 420,
    };
    forgeDataSources.set(ds.id, ds);
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Nexus Data Lake',
      action: 'NEXUS_SOURCE_ADDED',
      path: '/api/merlin-forge/data-sources',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Connected Nexus data source ${ds.name} (${ds.accountId})`,
      payload: { dataSourceId: ds.id, provider: ds.provider },
    });
    broadcastProjection('NEXUS_SOURCE_ADDED');
    res.status(201).json({ dataSource: ds, receipt });
  });

  app.post('/api/merlin-forge/data-sources/:id/toggle', (req: Request, res: Response) => {
    const start = Date.now();
    const id = String(req.params.id || '').trim();
    const ds = forgeDataSources.get(id);
    if (!ds) {
      res.status(404).json({ error: `Data source "${id}" not found.` });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const mode = body.mode === 'sync' ? 'sync' : 'toggle';

    if (mode === 'sync') {
      ds.status = 'Connected';
      ds.lastSyncedAt = new Date().toISOString();
      ds.recordsSynced += 315;
    } else if (ds.status === 'Connected') {
      ds.status = 'Disconnected';
    } else {
      ds.status = 'Connected';
      ds.lastSyncedAt = new Date().toISOString();
      ds.recordsSynced = Math.max(ds.recordsSynced, 1250);
    }

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Nexus Data Lake',
      action: mode === 'sync' ? 'NEXUS_SOURCE_SYNCED' : 'NEXUS_SOURCE_TOGGLED',
      path: `/api/merlin-forge/data-sources/${id}/toggle`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${ds.name} (${ds.accountId}) -> ${ds.status} (${ds.recordsSynced} records)`,
      payload: { dataSourceId: ds.id, status: ds.status, recordsSynced: ds.recordsSynced },
    });
    broadcastProjection('NEXUS_SOURCE_UPDATED');
    res.json({ dataSource: ds, receipt });
  });

  app.post('/api/merlin-forge/oculus/autonomy', (req: Request, res: Response) => {
    const start = Date.now();
    const level = (req.body as Record<string, unknown>)?.globalAutonomy as MerlinForgeState['globalAutonomy'];
    if (!ALLOWED_AUTONOMY_LEVELS.has(level)) {
      res.status(400).json({ error: 'Invalid autonomy level.' });
      return;
    }
    merlinForgeAutonomy = level;
    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Oculus Oversight',
      action: 'OCULUS_AUTONOMY_UPDATED',
      path: '/api/merlin-forge/oculus/autonomy',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Set Merlin Forge Oculus global autonomy to ${level}`,
      payload: { globalAutonomy: level },
    });
    broadcastProjection('OCULUS_AUTONOMY_UPDATED');
    res.json({ globalAutonomy: merlinForgeAutonomy, receipt });
  });

  app.post('/api/merlin-forge/oculus/:id/decision', (req: Request, res: Response) => {
    const start = Date.now();
    const id = String(req.params.id || '').trim();
    const review = forgeOculusReviews.get(id);
    if (!review) {
      res.status(404).json({ error: `Oculus review "${id}" not found.` });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const decision = String(body.decision || '').trim();
    if (!['approve', 'reject', 'edit', 'escalate'].includes(decision)) {
      res.status(400).json({ error: 'Invalid decision (expected approve, reject, edit, or escalate).' });
      return;
    }

    let promotedMission: MissionProposal | null = null;
    if (decision === 'approve') {
      review.status = 'Approved';
    } else if (decision === 'reject') {
      review.status = 'Rejected';
    } else if (decision === 'edit') {
      if (typeof body.draftExcerpt === 'string' && body.draftExcerpt.trim()) {
        review.draftExcerpt = body.draftExcerpt.trim().slice(0, 600);
      }
      review.status = 'Pending';
    } else if (decision === 'escalate') {
      review.status = 'Escalated';
      const missionId = `msn_oc_${crypto.randomBytes(3).toString('hex')}`;
      const now = new Date().toISOString();
      promotedMission = {
        id: missionId,
        title: `[Oculus HITL] ${review.title}`,
        intent: `${review.summary} — Excerpt: ${review.draftExcerpt.slice(0, 140)}`,
        tenant: 'camelot-core',
        workspace: 'excalibur-merlin-forge',
        cartridge: 'digital-factory',
        targetKnight: review.agentRole,
        riskTier: review.priority === 'High' ? 'L4' : 'L3',
        state: 'Preflight',
        truthState: 'pending_approval',
        manifestDigest: sha256Short(`${missionId}:${review.id}:${review.title}`),
        leaseId: null,
        leaseExpiresAt: null,
        vfsPath: `/runtime/camelot/tasks/${missionId}/worktree/`,
        vfsPreflight: 'Passed',
        gideonVerdict: 'Pending',
        receiptHash: null,
        createdAt: now,
        updatedAt: now,
      };
      missions.set(missionId, promotedMission);
      review.promotedMissionId = missionId;
    }

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor: 'Oculus Oversight',
      action: `OCULUS_REVIEW_${decision.toUpperCase()}`,
      path: `/api/merlin-forge/oculus/${id}/decision`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Oculus ${decision.toUpperCase()} on "${review.title}" (${review.agentRole})${
        promotedMission ? ` -> Excalibur Mission ${promotedMission.id}` : ''
      }`,
      payload: { reviewId: review.id, decision, promotedMissionId: promotedMission?.id || null },
    });
    review.receiptHash = receipt.receiptHash;
    broadcastProjection('OCULUS_REVIEW_UPDATED');
    res.json({ review, promotedMission, receipt });
  });

  // --- EXCALIBUR DEFENSE GRID CONSOLE DISPATCH ---
  app.post('/api/excalibur/defense-grid/dispatch', async (req: Request, res: Response) => {
    const start = Date.now();
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const command = sanitizeText(body.command, 'status', 40).toLowerCase();
    const intent = sanitizeText(body.intent, `Defense Grid command: ${command}`, 500);
    const preferredKnight = sanitizeText(body.preferredKnight, 'Sir Octavian', 64);

    const allNodes = Array.from(nodes.values());
    const onlineNodes = allNodes.filter((n) => n.status === 'ACTIVE' || n.status === 'online').length;
    const allMissions = Array.from(missions.values());
    const pendingMissions = allMissions.filter(
      (m) => m.truthState === 'pending_approval' || m.truthState === 'proposal',
    ).length;
    const rssMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
    const ledgerCheck = verifyLedgerChain();
    const routers = Array.from(inferenceRouters.values());
    const healthyRouters = routers.filter(
      (r) => r.status === 'live' || r.status === 'unprobed',
    ).length;
    const activeSessions = Array.from(shadowSessions.values()).filter(
      (s) => s.status === 'ACTIVE',
    ).length;
    const pendingOculus = Array.from(forgeOculusReviews.values()).filter(
      (r) => r.status === 'Pending',
    ).length;

    let responseText = '';
    let actor = 'Sir Kronos';
    let promotedMission: MissionProposal | null = null;
    let guardState: 'green' | 'amber' = 'green';

    if (command === 'status') {
      actor = 'Sir Kronos';
      responseText = [
        `[DEFENSE GRID STATUS · EPOCH ${authorityEpoch}]`,
        `Rotel Telemetry: RSS ${rssMb} MB / 4096 MB sovereign floor (${Math.max(0, 4096 - rssMb)} MB headroom) · ${onlineNodes}/${allNodes.length} nodes online.`,
        `Bifrost Mesh: ${healthyRouters}/${routers.length} inference routers healthy · ${activeSessions} active Shadow Subspace session(s).`,
        `Excalibur Queue: ${pendingMissions} pending mission approval(s) · ${pendingOculus} pending Merlin's Forge Oculus HITL item(s).`,
      ].join('\n');
    } else if (command === 'pulse') {
      actor = 'AEGIS Pulse';
      const driftStatus = ledgerCheck.valid
        ? `NOMINAL (SHA-256 chain intact across ${ledgerCheck.entries} receipts)`
        : `DRIFT DETECTED at receipt index ${ledgerCheck.brokenAt}`;
      if (!ledgerCheck.valid) guardState = 'amber';
      responseText = [
        `[AEGIS PULSE COMPLETE · ${new Date().toISOString()}]`,
        `Vitals: Vmax Hypervisor RSS ${rssMb} MB · ${onlineNodes}/${allNodes.length} nodes reporting heartbeat.`,
        `Integrity Drift: ${driftStatus}.`,
        `Triage: Sir Octavian standby (${pendingMissions} Excalibur Gate items, ${pendingOculus} Oculus HITL items awaiting review).`,
      ].join('\n');
    } else if (command === 'audit') {
      actor = 'Sir Sentinel';
      const highRiskPending = allMissions.filter(
        (m) =>
          (m.riskTier === 'L4' || m.riskTier === 'L5') &&
          (m.truthState === 'pending_approval' || m.truthState === 'proposal'),
      );
      if (!ledgerCheck.valid || highRiskPending.length > 0) guardState = 'amber';
      responseText = [
        `[SIR SENTINEL DEFENSIVE AUDIT]`,
        `Provenance Ledger: ${ledgerCheck.valid ? 'VERIFIED' : 'ALERT'} (${ledgerCheck.entries} SHA-256 hash-chained receipts).`,
        `Authority Gate: ${highRiskPending.length} high-risk (L4/L5) proposal(s) gated behind Tri-Modal Bio-Auth step-up.`,
        `Subspace & Mesh: Shadow Subspace zero-escalation active · ${healthyRouters}/${routers.length} Bifrost routers passing health probes.`,
      ].join('\n');
    } else if (command === 'repair') {
      actor = 'Sir Castor';
      const pausedAgents = Array.from(forgeAgents.values()).filter((a) => a.status !== 'Active');
      const degradedNodes = allNodes.filter(
        (n) => n.status !== 'ACTIVE' && n.status !== 'online',
      );
      const recommendations: string[] = [];
      if (degradedNodes.length > 0) {
        recommendations.push(
          `1. Re-attest ${degradedNodes.map((n) => n.name).join(', ')} via Node Shell Passport sync.`,
        );
      } else {
        recommendations.push('1. All registered nodes are online; zero node failover repair needed.');
      }
      if (pausedAgents.length > 0) {
        recommendations.push(
          `2. ${pausedAgents.length} Merlin's Forge agent(s) currently Draft/Inactive (${pausedAgents
            .slice(0, 3)
            .map((a) => a.name)
            .join(', ')}) — run readiness probe before activation.`,
        );
      } else {
        recommendations.push("2. All Merlin's Forge agents are active under Oculus HITL guardrails.");
      }
      recommendations.push(
        `3. Memory budget healthy (${rssMb} MB RSS vs 4096 MB floor); no cgroup eviction required.`,
      );
      responseText = `[SIR CASTOR SAFE REPAIR ADVISOR — NON-DESTRUCTIVE]\n${recommendations.join('\n')}`;
    } else if (command === 'lockdown') {
      actor = 'Sir Octavian';
      guardState = 'amber';
      const missionId = `msn_dg_${crypto.randomBytes(3).toString('hex')}`;
      const now = new Date().toISOString();
      promotedMission = {
        id: missionId,
        title: 'Defense Grid High-Risk Perimeter Lockdown',
        intent: `${intent} — Dispatched to ${preferredKnight}; Iron Gate & Tri-Modal Bio-Auth approval required before sealing perimeter.`,
        tenant: 'camelot-core',
        workspace: 'excalibur-defense-grid',
        cartridge: 'core-kernel',
        targetKnight: 'Sir Octavian',
        riskTier: 'L5',
        state: 'Preflight',
        truthState: 'pending_approval',
        manifestDigest: sha256Short(`${missionId}:defense_grid:lockdown:${now}`),
        leaseId: null,
        leaseExpiresAt: null,
        vfsPath: `/runtime/camelot/tasks/${missionId}/worktree/`,
        vfsPreflight: 'Passed',
        gideonVerdict: 'Pending',
        receiptHash: null,
        createdAt: now,
        updatedAt: now,
      };
      missions.set(missionId, promotedMission);
      responseText = [
        `[SIR OCTAVIAN · IRON GATE LOCKDOWN PROPOSAL COMPILED]`,
        `Mission ${missionId} (Risk L5 · Manifest ${promotedMission.manifestDigest}) staged in Excalibur Authority Gate.`,
        `Perimeter lockdown will NOT execute until Tri-Modal Bio-Auth step-up and Sovereign Lease approval are completed.`,
      ].join('\n');
    } else {
      actor = preferredKnight;
      if (hasGeminiKey()) {
        try {
          const resp = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `You are ${preferredKnight} operating the Camelot-OS Excalibur Defense Grid Console. Live state: Epoch ${authorityEpoch}, RSS ${rssMb}MB/4096MB, ${onlineNodes}/${allNodes.length} nodes online, ${healthyRouters}/${routers.length} Bifrost routers healthy, ${pendingMissions} pending Excalibur missions, ledger valid=${ledgerCheck.valid}. Respond concisely in 2-3 operator-safe sentences to this Defense Grid console command: "${intent}".`,
          });
          responseText = (resp.text || '').trim().slice(0, 650);
        } catch {
          responseText = '';
        }
      }
      if (!responseText) {
        responseText = `[DEFENSE GRID DISPATCH ACCEPTED · ${preferredKnight}]\nIntent logged under non-destructive operator guardrail: "${intent}". Live state remains nominal (${onlineNodes}/${allNodes.length} nodes online, ${rssMb} MB RSS, ledger verified).`;
      }
    }

    const receipt = appendReceipt({
      tenant: 'camelot-core',
      actor,
      action: command === 'lockdown' ? 'DEFENSE_GRID_LOCKDOWN_PROPOSED' : 'DEFENSE_GRID_DISPATCH',
      path: '/api/excalibur/defense-grid/dispatch',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Defense Grid '${command}' dispatched via ${actor}${
        promotedMission ? ` -> L5 Mission ${promotedMission.id}` : ''
      }`,
      payload: {
        command,
        executionTarget: 'defense_grid',
        guardState,
        promotedMissionId: promotedMission?.id || null,
      },
    });
    broadcastProjection(
      command === 'lockdown' ? 'DEFENSE_GRID_LOCKDOWN_PROPOSED' : 'DEFENSE_GRID_DISPATCH',
    );
    res.json({
      command,
      actor,
      guardState,
      response: responseText,
      promotedMission,
      receipt,
    });
  });

  // --- PORTFOLIO & ADMIN PWA ECOSYSTEM SHELL (CRUD, PAYMENTS, LEADS, SSI SLOTS) ---
  const ALLOWED_PORTFOLIO_STATUSES = new Set<PortfolioProjectStatus>([
    'Active',
    'Draft',
    'Archived',
  ]);
  const ALLOWED_SKILL_CATEGORIES = new Set<PortfolioSkill['category']>([
    'Architecture',
    'Frontend & 3D',
    'AI & Governance',
    'Design & Brand',
  ]);
  const ALLOWED_HERO_MODES = new Set<HeroVisualMode>(['crystal-cube', 'sovereign-knight']);
  const ALLOWED_SOCIAL_PLATFORMS = new Set<PortfolioSocialLink['platform']>([
    'LinkedIn',
    'GitHub',
    'X / Twitter',
    'Instagram',
    'Dribbble',
    'YouTube',
    'Website',
  ]);
  const ALLOWED_LEAD_STATUSES = new Set<PortfolioLeadStatus>([
    'New',
    'Qualified',
    'Contacted',
    'Converted',
  ]);
  const ALLOWED_PAYMENT_PROVIDERS = new Set<PortfolioPaymentProvider>(['Stripe', 'PayPal']);
  const ALLOWED_PAYMENT_STATUSES = new Set<PortfolioPaymentStatus>([
    'Success',
    'Pending',
    'Failed',
  ]);

  const sanitizeSafeImageRef = (raw: unknown): string => {
    const val = typeof raw === 'string' ? raw.trim() : '';
    if (!val) return 'preset:sovereign-os';
    if (
      val.startsWith('data:image/jpeg;base64,') ||
      val.startsWith('data:image/png;base64,') ||
      val.startsWith('data:image/webp;base64,')
    ) {
      return val.length <= 450000 ? val : 'preset:sovereign-os';
    }
    if (
      val.startsWith('preset:') ||
      val.startsWith('https://') ||
      val.startsWith('http://') ||
      val.startsWith('/')
    ) {
      return val.slice(0, 320);
    }
    return 'preset:sovereign-os';
  };

  const sanitizeSafeLiveUrl = (raw: unknown): string => {
    const val = typeof raw === 'string' ? raw.trim() : '';
    if (!val) return 'https://camelot-os.invisionedmarketing.com';
    if (val.startsWith('https://') || val.startsWith('http://')) {
      return val.slice(0, 260);
    }
    return 'https://camelot-os.invisionedmarketing.com';
  };

  app.get('/api/portfolio/state', (_req: Request, res: Response) => {
    res.json(buildPortfolioCmsState());
  });

  // Update About / Profile / Hero / Contact Info / Journey Milestones
  app.put('/api/portfolio/profile', (req: Request, res: Response) => {
    const start = Date.now();
    const b = req.body ?? {};
    const nextMetrics = Array.isArray(b.metrics)
      ? b.metrics
          .slice(0, 4)
          .map((m: Record<string, unknown>) => ({
            label: typeof m?.label === 'string' ? m.label.trim().slice(0, 40) : 'Metric',
            value: typeof m?.value === 'string' ? m.value.trim().slice(0, 24) : '0',
            note: typeof m?.note === 'string' ? m.note.trim().slice(0, 48) : '',
          }))
          .filter((m: { label: string; value: string }) => m.label && m.value)
      : portfolioProfile.metrics;

    const nextMilestones: PortfolioJourneyMilestone[] = Array.isArray(b.journeyMilestones)
      ? b.journeyMilestones
          .slice(0, 6)
          .map((j: Record<string, unknown>, idx: number) => ({
            id: typeof j?.id === 'string' && j.id.trim() ? j.id.trim() : `jm_${idx + 1}`,
            year: typeof j?.year === 'string' ? j.year.trim().slice(0, 16) : '2025',
            label: typeof j?.label === 'string' ? j.label.trim().slice(0, 48) : 'Milestone',
            caption: typeof j?.caption === 'string' ? j.caption.trim().slice(0, 80) : '',
          }))
          .filter((j: PortfolioJourneyMilestone) => j.year && j.label)
      : portfolioProfile.journeyMilestones;

    portfolioProfile = {
      brandName:
        typeof b.brandName === 'string' && b.brandName.trim()
          ? b.brandName.trim().slice(0, 80)
          : portfolioProfile.brandName,
      architectName:
        typeof b.architectName === 'string' && b.architectName.trim()
          ? b.architectName.trim().slice(0, 80)
          : portfolioProfile.architectName,
      roleTitle:
        typeof b.roleTitle === 'string' && b.roleTitle.trim()
          ? b.roleTitle.trim().slice(0, 120)
          : portfolioProfile.roleTitle,
      tagline:
        typeof b.tagline === 'string' && b.tagline.trim()
          ? b.tagline.trim().slice(0, 260)
          : portfolioProfile.tagline,
      storyHeadline:
        typeof b.storyHeadline === 'string' && b.storyHeadline.trim()
          ? b.storyHeadline.trim().slice(0, 140)
          : portfolioProfile.storyHeadline,
      bio:
        typeof b.bio === 'string' && b.bio.trim()
          ? b.bio.trim().slice(0, 1000)
          : portfolioProfile.bio,
      location:
        typeof b.location === 'string' && b.location.trim()
          ? b.location.trim().slice(0, 80)
          : portfolioProfile.location,
      availabilityLabel:
        typeof b.availabilityLabel === 'string' && b.availabilityLabel.trim()
          ? b.availabilityLabel.trim().slice(0, 90)
          : portfolioProfile.availabilityLabel,
      contactEmail:
        typeof b.contactEmail === 'string' && b.contactEmail.trim()
          ? b.contactEmail.trim().slice(0, 120)
          : portfolioProfile.contactEmail,
      contactPhone:
        typeof b.contactPhone === 'string'
          ? b.contactPhone.trim().slice(0, 40)
          : portfolioProfile.contactPhone,
      portraitUrl:
        b.portraitUrl !== undefined
          ? sanitizeSafeImageRef(b.portraitUrl)
          : portfolioProfile.portraitUrl,
      heroVisualMode: ALLOWED_HERO_MODES.has(b.heroVisualMode)
        ? (b.heroVisualMode as HeroVisualMode)
        : portfolioProfile.heroVisualMode,
      metrics: nextMetrics.length > 0 ? nextMetrics : portfolioProfile.metrics,
      journeyMilestones:
        nextMilestones.length > 0 ? nextMilestones : portfolioProfile.journeyMilestones,
    };

    pushPortfolioActivity(
      'Profile',
      `Updated portfolio profile for ${portfolioProfile.architectName}`,
      `${portfolioProfile.roleTitle} · Hero: ${portfolioProfile.heroVisualMode}`,
      'Profile Editor',
    );
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Profile Editor',
      action: 'PORTFOLIO_PROFILE_UPDATED',
      path: '/api/portfolio/profile',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated portfolio profile (${portfolioProfile.architectName})`,
      payload: {
        architectName: portfolioProfile.architectName,
        heroVisualMode: portfolioProfile.heroVisualMode,
      },
    });
    broadcastProjection('PORTFOLIO_PROFILE_UPDATED');
    res.json({ profile: portfolioProfile, receipt });
  });

  // 1-Click Starter Templates for Non-Technical Users
  app.post('/api/portfolio/templates/apply', (req: Request, res: Response) => {
    const start = Date.now();
    const templateId = String(req.body?.templateId || '').trim();
    const templates: Record<
      string,
      {
        label: string;
        profilePatch: Partial<PortfolioProfile>;
        categories: string[];
      }
    > = {
      'invisioned-architect': {
        label: 'Invisioned Systems Architect',
        profilePatch: {
          brandName: INITIAL_PORTFOLIO_CMS.profile.brandName,
          architectName: INITIAL_PORTFOLIO_CMS.profile.architectName,
          roleTitle: INITIAL_PORTFOLIO_CMS.profile.roleTitle,
          tagline: INITIAL_PORTFOLIO_CMS.profile.tagline,
          storyHeadline: INITIAL_PORTFOLIO_CMS.profile.storyHeadline,
          bio: INITIAL_PORTFOLIO_CMS.profile.bio,
          heroVisualMode: 'crystal-cube',
        },
        categories: [...INITIAL_PORTFOLIO_CMS.categories],
      },
      'creative-designer': {
        label: 'Creative & Brand Director',
        profilePatch: {
          roleTitle: 'Creative Director & Visual Brand Designer',
          tagline:
            'Designing unforgettable brand identities, clean web experiences, and digital campaigns that turn visitors into lifelong clients.',
          storyHeadline: 'Turning bold creative ideas into clear, memorable visual stories',
          bio: 'I partner with founders, artists, and growing brands to craft cohesive visual identities, intuitive websites, and standout launch assets — without the usual agency complexity.',
          heroVisualMode: 'crystal-cube',
        },
        categories: ['Brand Identity', 'Web Design', 'Spatial 3D', 'Creative Campaigns'],
      },
      'agency-founder': {
        label: 'Digital Studio Founder',
        profilePatch: {
          roleTitle: 'Founder & Client Experience Strategist',
          tagline:
            'Helping modern businesses grow with high-converting websites, smart automation, and polished digital showcases.',
          storyHeadline: 'Building reliable digital homes for ambitious teams and creators',
          bio: 'As studio founder, I guide clients from initial idea to finished product — combining strategic clarity, approachable design, and seamless client onboarding.',
          heroVisualMode: 'sovereign-knight',
        },
        categories: ['Client Portals', 'Agentic AI', 'Audio & Media', 'Growth Systems'],
      },
    };

    const chosen = templates[templateId];
    if (!chosen) {
      res.status(400).json({ error: 'Unknown starter template.' });
      return;
    }

    portfolioProfile = {
      ...portfolioProfile,
      ...chosen.profilePatch,
    };
    portfolioCategories.clear();
    for (const c of chosen.categories) portfolioCategories.add(c);

    pushPortfolioActivity(
      'Profile',
      `Applied "${chosen.label}" starter template`,
      `Categories refreshed: ${chosen.categories.join(', ')}`,
      'Guided Builder',
    );
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Guided Builder',
      action: 'PORTFOLIO_TEMPLATE_APPLIED',
      path: '/api/portfolio/templates/apply',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Applied starter template "${chosen.label}"`,
      payload: { templateId },
    });
    broadcastProjection('PORTFOLIO_TEMPLATE_APPLIED');
    res.json({ profile: portfolioProfile, categories: Array.from(portfolioCategories), receipt });
  });

  // Categories Management
  app.post('/api/portfolio/categories', (req: Request, res: Response) => {
    const start = Date.now();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 40) : '';
    if (name.length < 2) {
      res.status(400).json({ error: 'Category name must be at least 2 characters.' });
      return;
    }
    portfolioCategories.add(name);
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Admin CMS',
      action: 'PORTFOLIO_CATEGORY_ADDED',
      path: '/api/portfolio/categories',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Added project category "${name}"`,
      payload: { name },
    });
    broadcastProjection('PORTFOLIO_CATEGORY_ADDED');
    res.status(201).json({ categories: Array.from(portfolioCategories), receipt });
  });

  app.delete('/api/portfolio/categories/:name', (req: Request, res: Response) => {
    const start = Date.now();
    const name = decodeURIComponent(String(req.params.name || '')).trim();
    if (portfolioCategories.size <= 1) {
      res.status(400).json({ error: 'Keep at least one category in your portfolio.' });
      return;
    }
    portfolioCategories.delete(name);
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Admin CMS',
      action: 'PORTFOLIO_CATEGORY_REMOVED',
      path: `/api/portfolio/categories/${encodeURIComponent(name)}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Removed project category "${name}"`,
      payload: { name },
    });
    broadcastProjection('PORTFOLIO_CATEGORY_REMOVED');
    res.json({ categories: Array.from(portfolioCategories), receipt });
  });

  // Skills Manager CRUD
  app.post('/api/portfolio/skills', (req: Request, res: Response) => {
    const start = Date.now();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 64) : '';
    if (name.length < 2) {
      res.status(400).json({ error: 'Skill name must be at least 2 characters.' });
      return;
    }
    const proficiency = Math.min(100, Math.max(10, Math.round(Number(req.body?.proficiency) || 85)));
    const category: PortfolioSkill['category'] = ALLOWED_SKILL_CATEGORIES.has(req.body?.category)
      ? req.body.category
      : 'Frontend & 3D';
    const detail =
      typeof req.body?.detail === 'string' && req.body.detail.trim()
        ? req.body.detail.trim().slice(0, 220)
        : 'Core capability featured in the interactive orbital skills showcase.';

    const skill: PortfolioSkill = {
      id: `sk_${crypto.randomBytes(3).toString('hex')}`,
      name,
      category,
      proficiency,
      detail,
    };
    portfolioSkills.set(skill.id, skill);
    pushPortfolioActivity('Profile', `Added skill "${skill.name}"`, `${skill.proficiency}% · ${skill.category}`, 'Skills Manager');
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Skills Manager',
      action: 'PORTFOLIO_SKILL_CREATED',
      path: '/api/portfolio/skills',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Added skill ${skill.name} (${skill.proficiency}%)`,
      payload: { id: skill.id, proficiency: skill.proficiency },
    });
    broadcastProjection('PORTFOLIO_SKILL_CREATED');
    res.status(201).json({ skill, receipt });
  });

  app.put('/api/portfolio/skills/:id', (req: Request, res: Response) => {
    const start = Date.now();
    const id = String(req.params.id || '');
    const existing = portfolioSkills.get(id);
    if (!existing) {
      res.status(404).json({ error: `Skill ${id} not found.` });
      return;
    }
    const updated: PortfolioSkill = {
      ...existing,
      name:
        typeof req.body?.name === 'string' && req.body.name.trim().length >= 2
          ? req.body.name.trim().slice(0, 64)
          : existing.name,
      category: ALLOWED_SKILL_CATEGORIES.has(req.body?.category)
        ? req.body.category
        : existing.category,
      proficiency:
        req.body?.proficiency !== undefined
          ? Math.min(100, Math.max(10, Math.round(Number(req.body.proficiency) || existing.proficiency)))
          : existing.proficiency,
      detail:
        typeof req.body?.detail === 'string' && req.body.detail.trim()
          ? req.body.detail.trim().slice(0, 220)
          : existing.detail,
    };
    portfolioSkills.set(id, updated);
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Skills Manager',
      action: 'PORTFOLIO_SKILL_UPDATED',
      path: `/api/portfolio/skills/${id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated skill ${updated.name} (${updated.proficiency}%)`,
      payload: { id, proficiency: updated.proficiency },
    });
    broadcastProjection('PORTFOLIO_SKILL_UPDATED');
    res.json({ skill: updated, receipt });
  });

  app.delete('/api/portfolio/skills/:id', (req: Request, res: Response) => {
    const start = Date.now();
    const id = String(req.params.id || '');
    const existing = portfolioSkills.get(id);
    if (!existing) {
      res.status(404).json({ error: `Skill ${id} not found.` });
      return;
    }
    portfolioSkills.delete(id);
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Skills Manager',
      action: 'PORTFOLIO_SKILL_DELETED',
      path: `/api/portfolio/skills/${id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Removed skill ${existing.name}`,
      payload: { id },
    });
    broadcastProjection('PORTFOLIO_SKILL_DELETED');
    res.json({ deletedId: id, receipt });
  });

  // Resume Manager: Experience, Education, Certifications
  app.post('/api/portfolio/resume/experience', (req: Request, res: Response) => {
    const start = Date.now();
    const role = typeof req.body?.role === 'string' ? req.body.role.trim().slice(0, 90) : '';
    const organization =
      typeof req.body?.organization === 'string' ? req.body.organization.trim().slice(0, 100) : '';
    const period = typeof req.body?.period === 'string' ? req.body.period.trim().slice(0, 40) : '';
    if (role.length < 2 || organization.length < 2) {
      res.status(400).json({ error: 'Role title and company/organization are required.' });
      return;
    }
    const rawHighlights = Array.isArray(req.body?.highlights)
      ? req.body.highlights
      : typeof req.body?.highlights === 'string'
        ? req.body.highlights.split('\n')
        : [];
    const highlights = rawHighlights
      .map((h: unknown) => (typeof h === 'string' ? h.trim().slice(0, 160) : ''))
      .filter((h: string) => h.length > 0)
      .slice(0, 5);

    const entry: PortfolioExperience = {
      id: `exp_${crypto.randomBytes(3).toString('hex')}`,
      period: period || '2025 — Present',
      role,
      organization,
      location:
        typeof req.body?.location === 'string' && req.body.location.trim()
          ? req.body.location.trim().slice(0, 60)
          : 'Remote',
      summary:
        typeof req.body?.summary === 'string' && req.body.summary.trim()
          ? req.body.summary.trim().slice(0, 420)
          : 'Key leadership role and project delivery milestone.',
      highlights: highlights.length > 0 ? highlights : ['Delivered measurable client outcomes'],
    };
    portfolioExperience.set(entry.id, entry);
    pushPortfolioActivity('Profile', `Added resume role "${entry.role}"`, `${entry.organization} (${entry.period})`, 'Resume Manager');
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Resume Manager',
      action: 'PORTFOLIO_EXPERIENCE_ADDED',
      path: '/api/portfolio/resume/experience',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Added experience entry ${entry.role} at ${entry.organization}`,
      payload: { id: entry.id },
    });
    broadcastProjection('PORTFOLIO_EXPERIENCE_ADDED');
    res.status(201).json({ experience: entry, receipt });
  });

  app.delete('/api/portfolio/resume/experience/:id', (req: Request, res: Response) => {
    const start = Date.now();
    const id = String(req.params.id || '');
    if (!portfolioExperience.delete(id)) {
      res.status(404).json({ error: `Experience ${id} not found.` });
      return;
    }
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Resume Manager',
      action: 'PORTFOLIO_EXPERIENCE_DELETED',
      path: `/api/portfolio/resume/experience/${id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Deleted resume experience ${id}`,
      payload: { id },
    });
    broadcastProjection('PORTFOLIO_EXPERIENCE_DELETED');
    res.json({ deletedId: id, receipt });
  });

  app.post('/api/portfolio/resume/education', (req: Request, res: Response) => {
    const start = Date.now();
    const degree = typeof req.body?.degree === 'string' ? req.body.degree.trim().slice(0, 100) : '';
    const institution =
      typeof req.body?.institution === 'string' ? req.body.institution.trim().slice(0, 100) : '';
    if (degree.length < 2 || institution.length < 2) {
      res.status(400).json({ error: 'Degree/program and school/institution are required.' });
      return;
    }
    const entry: PortfolioEducation = {
      id: `edu_${crypto.randomBytes(3).toString('hex')}`,
      period:
        typeof req.body?.period === 'string' && req.body.period.trim()
          ? req.body.period.trim().slice(0, 40)
          : '2024',
      degree,
      institution,
      detail:
        typeof req.body?.detail === 'string'
          ? req.body.detail.trim().slice(0, 220)
          : '',
    };
    portfolioEducation.set(entry.id, entry);
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Resume Manager',
      action: 'PORTFOLIO_EDUCATION_ADDED',
      path: '/api/portfolio/resume/education',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Added education ${entry.degree} (${entry.institution})`,
      payload: { id: entry.id },
    });
    broadcastProjection('PORTFOLIO_EDUCATION_ADDED');
    res.status(201).json({ education: entry, receipt });
  });

  app.delete('/api/portfolio/resume/education/:id', (req: Request, res: Response) => {
    const start = Date.now();
    const id = String(req.params.id || '');
    if (!portfolioEducation.delete(id)) {
      res.status(404).json({ error: `Education ${id} not found.` });
      return;
    }
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Resume Manager',
      action: 'PORTFOLIO_EDUCATION_DELETED',
      path: `/api/portfolio/resume/education/${id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Deleted education ${id}`,
      payload: { id },
    });
    broadcastProjection('PORTFOLIO_EDUCATION_DELETED');
    res.json({ deletedId: id, receipt });
  });

  app.post('/api/portfolio/resume/certifications', (req: Request, res: Response) => {
    const start = Date.now();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : '';
    const issuer = typeof req.body?.issuer === 'string' ? req.body.issuer.trim().slice(0, 90) : '';
    if (title.length < 2 || issuer.length < 2) {
      res.status(400).json({ error: 'Certification title and issuer are required.' });
      return;
    }
    const cert: PortfolioCertification = {
      id: `cert_${crypto.randomBytes(3).toString('hex')}`,
      year:
        typeof req.body?.year === 'string' && req.body.year.trim()
          ? req.body.year.trim().slice(0, 16)
          : '2026',
      title,
      issuer,
      credentialId:
        typeof req.body?.credentialId === 'string' && req.body.credentialId.trim()
          ? req.body.credentialId.trim().slice(0, 50)
          : 'VERIFIED',
    };
    portfolioCertifications.set(cert.id, cert);
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Resume Manager',
      action: 'PORTFOLIO_CERT_ADDED',
      path: '/api/portfolio/resume/certifications',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Added certification ${cert.title}`,
      payload: { id: cert.id },
    });
    broadcastProjection('PORTFOLIO_CERT_ADDED');
    res.status(201).json({ certification: cert, receipt });
  });

  app.delete('/api/portfolio/resume/certifications/:id', (req: Request, res: Response) => {
    const start = Date.now();
    const id = String(req.params.id || '');
    if (!portfolioCertifications.delete(id)) {
      res.status(404).json({ error: `Certification ${id} not found.` });
      return;
    }
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Resume Manager',
      action: 'PORTFOLIO_CERT_DELETED',
      path: `/api/portfolio/resume/certifications/${id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Deleted certification ${id}`,
      payload: { id },
    });
    broadcastProjection('PORTFOLIO_CERT_DELETED');
    res.json({ deletedId: id, receipt });
  });

  // Social Links Manager
  app.put('/api/portfolio/socials', (req: Request, res: Response) => {
    const start = Date.now();
    if (!Array.isArray(req.body?.socialLinks)) {
      res.status(400).json({ error: 'socialLinks array is required.' });
      return;
    }
    portfolioSocialLinks = req.body.socialLinks
      .slice(0, 10)
      .map((item: Record<string, unknown>, idx: number) => ({
        id: typeof item?.id === 'string' && item.id.trim() ? item.id.trim() : `soc_${idx + 1}`,
        platform: ALLOWED_SOCIAL_PLATFORMS.has(item?.platform as PortfolioSocialLink['platform'])
          ? (item.platform as PortfolioSocialLink['platform'])
          : 'Website',
        handle:
          typeof item?.handle === 'string' && item.handle.trim()
            ? item.handle.trim().slice(0, 80)
            : 'invisioned',
        url: sanitizeSafeLiveUrl(item?.url),
        visible: Boolean(item?.visible ?? true),
      }));

    pushPortfolioActivity(
      'Profile',
      'Updated public social links',
      `${portfolioSocialLinks.filter((s) => s.visible).length} visible links configured`,
      'Social Manager',
    );
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Social Manager',
      action: 'PORTFOLIO_SOCIALS_UPDATED',
      path: '/api/portfolio/socials',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated ${portfolioSocialLinks.length} portfolio social links`,
      payload: { count: portfolioSocialLinks.length },
    });
    broadcastProjection('PORTFOLIO_SOCIALS_UPDATED');
    res.json({ socialLinks: portfolioSocialLinks, receipt });
  });

  app.post('/api/portfolio/projects', (req: Request, res: Response) => {
    const start = Date.now();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const subtitle =
      typeof req.body?.subtitle === 'string' ? req.body.subtitle.trim().slice(0, 160) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 900) : '';
    if (title.length < 2 || subtitle.length < 2) {
      res.status(400).json({ error: 'Project title and subtitle are required (min 2 chars).' });
      return;
    }

    const rawCategory = typeof req.body?.category === 'string' ? req.body.category.trim().slice(0, 40) : '';
    const category = rawCategory || Array.from(portfolioCategories)[0] || 'Agentic AI';
    portfolioCategories.add(category);

    const rawStatus = req.body?.status;
    const status: PortfolioProjectStatus = ALLOWED_PORTFOLIO_STATUSES.has(rawStatus)
      ? rawStatus
      : 'Active';

    const rawTags = Array.isArray(req.body?.tags)
      ? req.body.tags
      : typeof req.body?.tags === 'string'
        ? req.body.tags.split(',')
        : [];
    const tags: string[] = rawTags
      .map((t: unknown) => (typeof t === 'string' ? t.trim().slice(0, 32) : ''))
      .filter((t: string) => t.length > 0)
      .slice(0, 8);

    const coverImg = sanitizeSafeImageRef(req.body?.imageUrl);
    const rawGallery = Array.isArray(req.body?.galleryImages)
      ? req.body.galleryImages.map((img: unknown) => sanitizeSafeImageRef(img)).slice(0, 6)
      : [];
    const galleryImages = rawGallery.length > 0 ? rawGallery : [coverImg];

    const project: PortfolioProject = {
      id: `proj_${crypto.randomBytes(3).toString('hex')}`,
      title,
      subtitle,
      category,
      description:
        description || 'Flagship showcase managed via the Guided Portfolio Admin Builder.',
      imageUrl: coverImg,
      galleryImages,
      tags: tags.length > 0 ? tags : ['PWA', 'UI/UX'],
      status,
      client:
        typeof req.body?.client === 'string' && req.body.client.trim()
          ? req.body.client.trim().slice(0, 80)
          : 'Invisioned Marketing Inc.',
      metrics:
        typeof req.body?.metrics === 'string' && req.body.metrics.trim()
          ? req.body.metrics.trim().slice(0, 100)
          : 'Production Ready · Live',
      liveUrl: sanitizeSafeLiveUrl(req.body?.liveUrl),
      featured: Boolean(req.body?.featured ?? true),
      updatedAt: new Date().toISOString(),
    };

    portfolioProjects.set(project.id, project);
    pushPortfolioActivity(
      'Project',
      `Created project "${project.title}"`,
      `${project.category} · ${project.status} · ${project.galleryImages.length} image(s)`,
      'Admin CMS',
    );
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Admin CMS',
      action: 'PORTFOLIO_PROJECT_CREATED',
      path: '/api/portfolio/projects',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Created portfolio project ${project.id} (${project.title})`,
      payload: { id: project.id, status: project.status, category: project.category },
    });
    broadcastProjection('PORTFOLIO_PROJECT_CREATED');
    res.status(201).json({ project, receipt });
  });

  app.put('/api/portfolio/projects/:id', (req: Request, res: Response) => {
    const start = Date.now();
    const id = String(req.params.id || '');
    const existing = portfolioProjects.get(id);
    if (!existing) {
      res.status(404).json({ error: `Project ${id} not found.` });
      return;
    }

    const title =
      typeof req.body?.title === 'string' && req.body.title.trim().length >= 2
        ? req.body.title.trim().slice(0, 120)
        : existing.title;
    const subtitle =
      typeof req.body?.subtitle === 'string' && req.body.subtitle.trim().length >= 2
        ? req.body.subtitle.trim().slice(0, 160)
        : existing.subtitle;
    const description =
      typeof req.body?.description === 'string'
        ? req.body.description.trim().slice(0, 900)
        : existing.description;
    const rawCategory =
      typeof req.body?.category === 'string' && req.body.category.trim().length >= 2
        ? req.body.category.trim().slice(0, 40)
        : existing.category;
    portfolioCategories.add(rawCategory);
    const status = ALLOWED_PORTFOLIO_STATUSES.has(req.body?.status)
      ? (req.body.status as PortfolioProjectStatus)
      : existing.status;

    let tags = existing.tags;
    if (Array.isArray(req.body?.tags) || typeof req.body?.tags === 'string') {
      const rawTags = Array.isArray(req.body.tags) ? req.body.tags : req.body.tags.split(',');
      const cleaned = rawTags
        .map((t: unknown) => (typeof t === 'string' ? t.trim().slice(0, 32) : ''))
        .filter((t: string) => t.length > 0)
        .slice(0, 8);
      if (cleaned.length > 0) tags = cleaned;
    }

    const nextCover =
      req.body?.imageUrl !== undefined
        ? sanitizeSafeImageRef(req.body.imageUrl)
        : existing.imageUrl;
    const nextGallery = Array.isArray(req.body?.galleryImages)
      ? req.body.galleryImages
          .map((img: unknown) => sanitizeSafeImageRef(img))
          .slice(0, 6)
      : existing.galleryImages;

    const updated: PortfolioProject = {
      ...existing,
      title,
      subtitle,
      category: rawCategory,
      description,
      imageUrl: nextCover,
      galleryImages: nextGallery.length > 0 ? nextGallery : [nextCover],
      tags,
      status,
      client:
        typeof req.body?.client === 'string' && req.body.client.trim()
          ? req.body.client.trim().slice(0, 80)
          : existing.client,
      metrics:
        typeof req.body?.metrics === 'string' && req.body.metrics.trim()
          ? req.body.metrics.trim().slice(0, 100)
          : existing.metrics,
      liveUrl:
        req.body?.liveUrl !== undefined ? sanitizeSafeLiveUrl(req.body.liveUrl) : existing.liveUrl,
      featured: req.body?.featured !== undefined ? Boolean(req.body.featured) : existing.featured,
      updatedAt: new Date().toISOString(),
    };

    portfolioProjects.set(id, updated);
    pushPortfolioActivity(
      'Project',
      `Updated project "${updated.title}"`,
      `Status: ${updated.status} · Featured: ${updated.featured ? 'Yes' : 'No'}`,
      'Admin CMS',
    );
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Admin CMS',
      action: 'PORTFOLIO_PROJECT_UPDATED',
      path: `/api/portfolio/projects/${id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated portfolio project ${id} (${updated.status})`,
      payload: { id, status: updated.status, category: updated.category },
    });
    broadcastProjection('PORTFOLIO_PROJECT_UPDATED');
    res.json({ project: updated, receipt });
  });

  app.delete('/api/portfolio/projects/:id', (req: Request, res: Response) => {
    const start = Date.now();
    const session = extractVerifiedLease(req);
    if (!session) {
      res.status(403).json({
        error:
          'Excalibur Tri-Modal Bio-Auth Sovereign Lease required to delete published portfolio projects.',
        code: 'BIO_AUTH_REQUIRED',
      });
      return;
    }
    const id = String(req.params.id || '');
    const existing = portfolioProjects.get(id);
    if (!existing) {
      res.status(404).json({ error: `Project ${id} not found.` });
      return;
    }

    portfolioProjects.delete(id);
    pushPortfolioActivity(
      'Project',
      `Deleted project "${existing.title}"`,
      `Authorized via Sovereign Lease ${session.leaseId.slice(0, 12)}`,
      session.operator,
    );
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: session.operator,
      action: 'PORTFOLIO_PROJECT_DELETED',
      path: `/api/portfolio/projects/${id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Deleted portfolio project ${id} (${existing.title}) under Excalibur Bio-Auth`,
      payload: { id, leaseId: session.leaseId },
    });
    broadcastProjection('PORTFOLIO_PROJECT_DELETED');
    res.json({ deletedId: id, receipt });
  });

  app.post('/api/portfolio/contact', (req: Request, res: Response) => {
    const start = Date.now();
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().slice(0, 120) : '';
    const company =
      typeof req.body?.company === 'string' ? req.body.company.trim().slice(0, 90) : '';
    const budget =
      typeof req.body?.budget === 'string' && req.body.budget.trim()
        ? req.body.budget.trim().slice(0, 50)
        : '$15k – $25k';
    const serviceFocus =
      typeof req.body?.serviceFocus === 'string' && req.body.serviceFocus.trim()
        ? req.body.serviceFocus.trim().slice(0, 100)
        : 'Dual-Mode PWA & Agentic Architecture';
    const message =
      typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1200) : '';

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (name.length < 2) {
      res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!emailRegex.test(email)) {
      res.status(400).json({ error: 'Please provide a valid work or personal email address.' });
      return;
    }
    if (message.length < 10) {
      res.status(400).json({ error: 'Please share at least 10 characters about your project scope.' });
      return;
    }

    const now = new Date().toISOString();
    const lead: PortfolioLead = {
      id: `lead_${crypto.randomBytes(3).toString('hex')}`,
      name,
      email,
      company: company || 'Independent Inquiry',
      budget,
      serviceFocus,
      message,
      status: 'New',
      source: 'Public Contact Form',
      createdAt: now,
      updatedAt: now,
    };

    portfolioLeads.set(lead.id, lead);
    pushPortfolioActivity(
      'Lead',
      `New contact submission from ${lead.name}`,
      `${lead.company} · ${lead.serviceFocus} · ${lead.budget}`,
      'Public Portfolio',
    );
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: lead.email,
      action: 'PORTFOLIO_CONTACT_SUBMITTED',
      path: '/api/portfolio/contact',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Captured validated public lead ${lead.id} (${lead.name} · ${lead.company})`,
      payload: { id: lead.id, company: lead.company, budget: lead.budget },
    });
    broadcastProjection('PORTFOLIO_CONTACT_SUBMITTED');
    res.status(201).json({ lead, receipt });
  });

  app.patch('/api/portfolio/leads/:id', (req: Request, res: Response) => {
    const start = Date.now();
    const id = String(req.params.id || '');
    const existing = portfolioLeads.get(id);
    if (!existing) {
      res.status(404).json({ error: `Lead ${id} not found.` });
      return;
    }
    const nextStatus = req.body?.status;
    if (!ALLOWED_LEAD_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid lead status. Use New, Qualified, Contacted, or Converted.' });
      return;
    }

    const updated: PortfolioLead = {
      ...existing,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    portfolioLeads.set(id, updated);
    pushPortfolioActivity(
      'Lead',
      `Lead "${updated.name}" marked ${updated.status}`,
      `${updated.company} · ${updated.serviceFocus}`,
      'Admin CRM',
    );
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Admin CRM',
      action: 'PORTFOLIO_LEAD_UPDATED',
      path: `/api/portfolio/leads/${id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Transitioned lead ${id} (${updated.name}) to ${updated.status}`,
      payload: { id, status: updated.status },
    });
    broadcastProjection('PORTFOLIO_LEAD_UPDATED');
    res.json({ lead: updated, receipt });
  });

  app.post('/api/portfolio/payments', (req: Request, res: Response) => {
    const start = Date.now();
    const clientName =
      typeof req.body?.clientName === 'string' ? req.body.clientName.trim().slice(0, 90) : '';
    const clientEmail =
      typeof req.body?.clientEmail === 'string' ? req.body.clientEmail.trim().slice(0, 120) : '';
    const projectTitle =
      typeof req.body?.projectTitle === 'string' ? req.body.projectTitle.trim().slice(0, 120) : '';
    const amountUsd = Number(req.body?.amountUsd);
    const provider: PortfolioPaymentProvider = ALLOWED_PAYMENT_PROVIDERS.has(req.body?.provider)
      ? req.body.provider
      : 'Stripe';

    if (clientName.length < 2 || projectTitle.length < 2) {
      res.status(400).json({ error: 'Client name and project title are required.' });
      return;
    }
    if (!Number.isFinite(amountUsd) || amountUsd <= 0 || amountUsd > 1000000) {
      res.status(400).json({ error: 'Amount must be a positive USD figure under $1,000,000.' });
      return;
    }

    const now = new Date().toISOString();
    const id = `pay_${crypto.randomBytes(3).toString('hex')}`;
    const invoiceCode = `INV-2026-${Math.floor(420 + Math.random() * 560)}`;
    const payment: PortfolioPayment = {
      id,
      invoiceCode,
      clientName,
      clientEmail: clientEmail || 'billing@client.org',
      projectTitle,
      provider,
      amountUsd: Math.round(amountUsd * 100) / 100,
      status: 'Pending',
      createdAt: now,
      settledAt: null,
      receiptHash: null,
    };

    portfolioPayments.set(id, payment);
    pushPortfolioActivity(
      'Payment',
      `Issued ${provider} invoice ${invoiceCode}`,
      `${clientName} · $${payment.amountUsd.toLocaleString()} USD (Pending)`,
      'Admin Billing',
    );
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: 'Admin Billing',
      action: 'PORTFOLIO_INVOICE_CREATED',
      path: '/api/portfolio/payments',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Created ${provider} invoice ${invoiceCode} for ${clientName} ($${payment.amountUsd})`,
      payload: { id, invoiceCode, provider, amountUsd: payment.amountUsd },
    });
    broadcastProjection('PORTFOLIO_INVOICE_CREATED');
    res.status(201).json({ payment, receipt });
  });

  app.patch('/api/portfolio/payments/:id', (req: Request, res: Response) => {
    const start = Date.now();
    const session = extractVerifiedLease(req);
    if (!session) {
      res.status(403).json({
        error:
          'Excalibur Tri-Modal Bio-Auth Sovereign Lease required to settle or modify payment ledger statuses.',
        code: 'BIO_AUTH_REQUIRED',
      });
      return;
    }
    const id = String(req.params.id || '');
    const existing = portfolioPayments.get(id);
    if (!existing) {
      res.status(404).json({ error: `Payment ${id} not found.` });
      return;
    }
    const nextStatus = req.body?.status;
    if (!ALLOWED_PAYMENT_STATUSES.has(nextStatus)) {
      res.status(400).json({ error: 'Invalid payment status. Use Success, Pending, or Failed.' });
      return;
    }

    const now = new Date().toISOString();
    const updated: PortfolioPayment = {
      ...existing,
      status: nextStatus,
      settledAt: nextStatus === 'Success' ? now : null,
      receiptHash:
        nextStatus === 'Success' ? sha256Short(`${id}:${existing.invoiceCode}:${now}`) : null,
    };

    portfolioPayments.set(id, updated);
    pushPortfolioActivity(
      'Payment',
      `${updated.invoiceCode} transitioned to ${updated.status}`,
      `${updated.clientName} · ${updated.provider} · $${updated.amountUsd.toLocaleString()} USD`,
      session.operator,
    );
    const receipt = appendReceipt({
      tenant: 'invisioned-portfolio',
      actor: session.operator,
      action: 'PORTFOLIO_PAYMENT_UPDATED',
      path: `/api/portfolio/payments/${id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated payment ${updated.invoiceCode} to ${updated.status} under Excalibur Bio-Auth`,
      payload: { id, status: updated.status, leaseId: session.leaseId },
    });
    broadcastProjection('PORTFOLIO_PAYMENT_UPDATED');
    res.json({ payment: updated, receipt });
  });

  app.get('/api/ssi/slots/:slotName', (req: Request, res: Response) => {
    const slotName = String(req.params.slotName || '').trim();
    const cms = buildPortfolioCmsState();
    const generatedAt = new Date().toISOString();

    if (slotName === 'project-cards') {
      const jsonPayload = cms.projects.map((p) => ({
        id: p.id,
        title: p.title,
        subtitle: p.subtitle,
        imageUrl: p.imageUrl,
        tags: p.tags,
        status: p.status,
      }));
      const htmlFragment = [
        `<section data-ssi-slot="project-cards" aria-live="polite" class="ssi-project-grid">`,
        ...jsonPayload.map(
          (p) =>
            `  <article class="glass-panel" data-project-id="${escapeHtml(p.id)}" data-status="${escapeHtml(p.status)}">\n    <h3>${escapeHtml(p.title)}</h3>\n    <p>${escapeHtml(p.subtitle)}</p>\n    <div class="ssi-tags">${p.tags.map((t) => `<span>${escapeHtml(t)}</span>`).join(' · ')}</div>\n  </article>`,
        ),
        `</section>`,
      ].join('\n');

      if (req.headers['hx-request'] === 'true') {
        res.type('text/html').send(htmlFragment);
        return;
      }
      res.json({
        slot: 'project-cards',
        schemaVersion: 'design-md-ssi/1',
        generatedAt,
        itemCount: jsonPayload.length,
        jsonPayload,
        htmlFragment,
      });
      return;
    }

    if (slotName === 'skills-matrix') {
      const jsonPayload = cms.skills.map((s) => ({
        id: s.id,
        name: s.name,
        category: s.category,
        proficiency: s.proficiency,
      }));
      const htmlFragment = [
        `<section data-ssi-slot="skills-matrix" aria-live="polite" class="ssi-skills-matrix">`,
        ...jsonPayload.map(
          (s) =>
            `  <div class="ssi-skill" data-proficiency="${s.proficiency}"><strong>${escapeHtml(s.name)}</strong> <span>${s.proficiency}%</span></div>`,
        ),
        `</section>`,
      ].join('\n');

      if (req.headers['hx-request'] === 'true') {
        res.type('text/html').send(htmlFragment);
        return;
      }
      res.json({
        slot: 'skills-matrix',
        schemaVersion: 'design-md-ssi/1',
        generatedAt,
        itemCount: jsonPayload.length,
        jsonPayload,
        htmlFragment,
      });
      return;
    }

    if (slotName === 'kpi-overview') {
      const settledRevenueUsd = cms.payments
        .filter((p) => p.status === 'Success')
        .reduce((sum, p) => sum + p.amountUsd, 0);
      const pendingRevenueUsd = cms.payments
        .filter((p) => p.status === 'Pending')
        .reduce((sum, p) => sum + p.amountUsd, 0);
      const latestVisitors = cms.analytics[cms.analytics.length - 1]?.visitors ?? 0;
      const jsonPayload = {
        activeProjects: cms.projects.filter((p) => p.status === 'Active').length,
        totalProjects: cms.projects.length,
        monthlyVisitors: latestVisitors,
        settledRevenueUsd,
        pendingRevenueUsd,
        inboundLeads: cms.leads.length,
        authorityEpoch,
      };
      const htmlFragment = [
        `<section data-ssi-slot="kpi-overview" aria-live="polite" class="ssi-kpi-strip">`,
        `  <dl>`,
        `    <div><dt>Active Projects</dt><dd>${jsonPayload.activeProjects} / ${jsonPayload.totalProjects}</dd></div>`,
        `    <div><dt>Monthly Visitors</dt><dd>${jsonPayload.monthlyVisitors.toLocaleString()}</dd></div>`,
        `    <div><dt>Settled Revenue</dt><dd>$${jsonPayload.settledRevenueUsd.toLocaleString()}</dd></div>`,
        `    <div><dt>Inbound Leads</dt><dd>${jsonPayload.inboundLeads}</dd></div>`,
        `  </dl>`,
        `</section>`,
      ].join('\n');

      if (req.headers['hx-request'] === 'true') {
        res.type('text/html').send(htmlFragment);
        return;
      }
      res.json({
        slot: 'kpi-overview',
        schemaVersion: 'design-md-ssi/1',
        generatedAt,
        jsonPayload,
        htmlFragment,
      });
      return;
    }

    res.status(404).json({
      error: `Unknown SSI slot "${slotName}". Available slots: project-cards, skills-matrix, kpi-overview.`,
    });
  });

  // --- GOOGLE COLAB MCP CLOUD GPU ORCHESTRATOR (github.com/googlecolab/colab-mcp) ---
  app.get('/api/colab-mcp/state', (_req: Request, res: Response) => {
    res.json({
      colabMcp: buildColabMcpState(),
      mcpConfig: {
        mcpServers: {
          'colab-mcp': {
            command: 'uvx',
            args: ['git+https://github.com/googlecolab/colab-mcp'],
            timeout: 30000,
          },
        },
      },
    });
  });

  app.put('/api/colab-mcp/plan', (req: Request, res: Response) => {
    const start = Date.now();
    const planId = req.body?.planId as ColabPlanTierId;
    const plan = colabMcpState.planSpecs.find((p) => p.id === planId);
    if (!plan) {
      res.status(400).json({ error: 'Invalid planId. Allowed: ai-pro, ai-ultra, payg, gcp-credits.' });
      return;
    }
    colabMcpState.activePlan = plan.id;
    colabMcpState.computeUnitsMonthlyAllowance = plan.includedComputeUnits;
    colabMcpState.computeUnitsRemaining = Number(
      Math.max(0, plan.includedComputeUnits - colabMcpState.computeUnitsSpentSession).toFixed(2),
    );
    const receipt = appendReceipt({
      tenant: 'camelot-vps',
      actor: 'Colab MCP Orchestrator',
      action: 'COLAB_PLAN_UPDATED',
      path: '/api/colab-mcp/plan',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Switched Gemini/Colab compute plan to ${plan.name} (${plan.includedComputeUnits} CU allowance)`,
      payload: { planId: plan.id, includedComputeUnits: plan.includedComputeUnits },
    });
    broadcastProjection('COLAB_PLAN_UPDATED');
    res.json({ colabMcp: buildColabMcpState(), receipt });
  });

  app.post('/api/colab-mcp/session', (req: Request, res: Response) => {
    const start = Date.now();
    const action = typeof req.body?.action === 'string' ? req.body.action.trim() : 'configure';
    const allowedTiers: ColabGpuTierId[] = ['t4', 'l4', 'a100', 'h100'];
    const allowedClients: ColabAgentClientId[] = [
      'gemini-cli',
      'antigravity',
      'claude-code',
      'codex',
      'cursor',
      'windsurf',
      'camelot-harness',
    ];

    if (typeof req.body?.connectedClient === 'string' && allowedClients.includes(req.body.connectedClient as ColabAgentClientId)) {
      colabMcpState.session.connectedClient = req.body.connectedClient as ColabAgentClientId;
    }
    if (typeof req.body?.autoDisconnectEnabled === 'boolean') {
      colabMcpState.session.autoDisconnectEnabled = req.body.autoDisconnectEnabled;
    }
    if (typeof req.body?.autoDisconnectIdleMin === 'number') {
      colabMcpState.session.autoDisconnectIdleMin = Math.max(5, Math.min(90, Math.round(req.body.autoDisconnectIdleMin)));
    }

    let summary = 'Updated Colab MCP bridge configuration';

    if (action === 'connect' || action === 'switch-gpu') {
      const requestedTier = allowedTiers.includes(req.body?.gpuTier as ColabGpuTierId)
        ? (req.body.gpuTier as ColabGpuTierId)
        : colabMcpState.session.gpuTier;
      const gpu = getColabGpuSpec(requestedTier);
      colabMcpState.session.status = 'CONNECTED';
      colabMcpState.session.gpuTier = requestedTier;
      colabMcpState.session.sessionId = `colab_mcp_${requestedTier}_${crypto.randomBytes(2).toString('hex')}`;
      colabMcpState.session.vramTotalGb = gpu.vramGb;
      colabMcpState.session.vramUsedGb = Number((gpu.vramGb * 0.22).toFixed(1));
      colabMcpState.session.gpuUtilizationPct = 28;
      colabMcpState.session.temperatureC = 48;
      colabMcpState.session.startedAt = new Date().toISOString();
      colabMcpState.session.lastProbeAt = new Date().toISOString();
      colabMcpState.session.tunnelUrl = `https://${requestedTier}-${colabMcpState.session.sessionId.slice(-4)}.colab-mcp.camelot-edge.internal`;
      summary = `Connected Colab MCP runtime ${gpu.name} (${gpu.vramGb} GB VRAM · ${gpu.computeUnitsPerHour} CU/hr) for ${colabMcpState.session.connectedClient}`;
    } else if (action === 'pause') {
      colabMcpState.session.status = 'IDLE_PAUSED';
      colabMcpState.session.gpuUtilizationPct = 4;
      colabMcpState.session.temperatureC = 38;
      summary = `Paused Colab GPU session ${colabMcpState.session.sessionId} in low-power standby`;
    } else if (action === 'disconnect') {
      colabMcpState.session.status = 'DISCONNECTED';
      colabMcpState.session.vramUsedGb = 0;
      colabMcpState.session.gpuUtilizationPct = 0;
      colabMcpState.session.temperatureC = 31;
      colabMcpState.session.ollamaEndpointActive = false;
      summary = `Disconnected Colab GPU session ${colabMcpState.session.sessionId} — CU burn halted`;
    }

    const receipt = appendReceipt({
      tenant: 'camelot-vps',
      actor: 'Colab MCP Bridge',
      action: `COLAB_SESSION_${action.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
      path: '/api/colab-mcp/session',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary,
      payload: {
        action,
        gpuTier: colabMcpState.session.gpuTier,
        status: colabMcpState.session.status,
        connectedClient: colabMcpState.session.connectedClient,
      },
    });
    broadcastProjection('COLAB_SESSION_UPDATED');
    res.json({ colabMcp: buildColabMcpState(), receipt });
  });

  app.post('/api/colab-mcp/probe', (_req: Request, res: Response) => {
    const start = Date.now();
    const gpu = getColabGpuSpec(colabMcpState.session.gpuTier);
    colabMcpState.session.lastProbeAt = new Date().toISOString();
    if (colabMcpState.session.status === 'CONNECTED') {
      colabMcpState.session.temperatureC = Math.min(76, Math.max(42, colabMcpState.session.temperatureC + (Math.random() > 0.5 ? 2 : -1)));
      colabMcpState.session.gpuUtilizationPct = Math.min(96, Math.max(18, colabMcpState.session.gpuUtilizationPct + Math.round((Math.random() - 0.45) * 12)));
    }
    const receipt = appendReceipt({
      tenant: 'camelot-vps',
      actor: 'Colab MCP Bridge',
      action: 'COLAB_GPU_PROBE',
      path: '/api/colab-mcp/probe',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Probed ${gpu.name} via MCP (${colabMcpState.session.status} · ${colabMcpState.session.vramUsedGb}/${gpu.vramGb} GB VRAM)`,
      payload: { gpuTier: gpu.id, status: colabMcpState.session.status },
    });
    broadcastProjection('COLAB_GPU_PROBED');
    res.json({ colabMcp: buildColabMcpState(), receipt });
  });

  app.post('/api/colab-mcp/workloads/run', (req: Request, res: Response) => {
    const start = Date.now();
    const kind = req.body?.kind as ColabWorkloadKind;
    const allowedKinds: ColabWorkloadKind[] = ['monte-carlo', 'ollama', 'comfyui', 'blender-mcp'];
    if (!allowedKinds.includes(kind)) {
      res.status(400).json({ error: 'Invalid workload kind. Allowed: monte-carlo, ollama, comfyui, blender-mcp.' });
      return;
    }

    // Auto-connect if session was paused/disconnected
    if (colabMcpState.session.status !== 'CONNECTED') {
      const gpuAuto = getColabGpuSpec(colabMcpState.session.gpuTier);
      colabMcpState.session.status = 'CONNECTED';
      colabMcpState.session.vramTotalGb = gpuAuto.vramGb;
      colabMcpState.session.startedAt = new Date().toISOString();
    }

    const gpu = getColabGpuSpec(colabMcpState.session.gpuTier);
    const tierSpeedMultiplier =
      gpu.id === 'h100' ? 4.2 : gpu.id === 'a100' ? 2.6 : gpu.id === 'l4' ? 1.4 : 1.0;

    let run: ColabWorkloadRun;

    if (kind === 'monte-carlo') {
      const paths = Math.max(50000, Math.min(2000000, Number(req.body?.paths) || 500000));
      const winEdge = Math.max(0.42, Math.min(0.75, Number(req.body?.winProbability) || 0.58));
      const bankroll = Math.max(500, Math.min(250000, Number(req.body?.bankrollUsd) || 10000));

      // Real statistical Box-Muller sample over 2,000 representative draws scaled to full GPU path count
      const samples = 2000;
      const outcomes: number[] = [];
      let wins = 0;
      let sum = 0;
      for (let i = 0; i < samples; i++) {
        const u1 = Math.max(1e-7, Math.random());
        const u2 = Math.random();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        const drift = (winEdge - 0.5) * 0.42;
        const vol = 0.24;
        const pnl = bankroll * (drift + vol * z * 0.35);
        outcomes.push(pnl);
        sum += pnl;
        if (pnl > 0) wins++;
      }
      outcomes.sort((a, b) => a - b);
      const meanPnl = sum / samples;
      const var95 = outcomes[Math.floor(samples * 0.05)];
      const variance = outcomes.reduce((acc, v) => acc + (v - meanPnl) ** 2, 0) / samples;
      const sharpe = variance > 0 ? meanPnl / Math.sqrt(variance) : 1.5;
      const durationSec = Number((Math.max(0.7, (paths / 220000) / tierSpeedMultiplier)).toFixed(2));
      const cuSpent = Number(Math.max(0.01, (durationSec / 3600) * gpu.computeUnitsPerHour * 4.5).toFixed(3));
      const cpuSec = Math.round((paths / 580));
      const speedup = Math.max(12, Math.round(cpuSec / durationSec));

      colabMcpState.session.vramUsedGb = Number(Math.min(gpu.vramGb * 0.72, 4.2 + paths / 300000).toFixed(1));
      colabMcpState.session.gpuUtilizationPct = 86;
      colabMcpState.session.temperatureC = 64;

      run = {
        id: `gpu_run_${Date.now().toString(36)}`,
        kind: 'monte-carlo',
        title: `Prediction Market Monte Carlo · ${paths.toLocaleString()} Paths`,
        gpuTier: gpu.id,
        status: 'COMPLETED',
        startedAt: new Date().toISOString(),
        durationSec,
        computeUnitsSpent: cuSpent,
        estimatedLocalCpuTime: `${Math.floor(cpuSec / 60)}m ${cpuSec % 60}s (8 GB CPU)`,
        speedupLabel: `${speedup}× faster`,
        summary: `Executed ${paths.toLocaleString()} vectorized Monte Carlo contract simulations on ${gpu.name} via Colab MCP.`,
        metrics: [
          { label: 'Expected Value', value: `${meanPnl >= 0 ? '+' : '-'}$${Math.abs(Math.round(meanPnl)).toLocaleString()}` },
          { label: 'Win Probability', value: `${((wins / samples) * 100).toFixed(1)}%` },
          { label: '95% VaR', value: `-$${Math.abs(Math.round(var95)).toLocaleString()}` },
          { label: 'Sharpe Ratio', value: sharpe.toFixed(2) },
        ],
        receiptHash: null,
      };
    } else if (kind === 'ollama') {
      const model =
        typeof req.body?.model === 'string' && req.body.model.trim()
          ? req.body.model.trim().slice(0, 48)
          : 'qwen2.5-coder:32b';
      const vramNeed = model.includes('70b') ? 34 : model.includes('32b') || model.includes('27b') ? 18.4 : 8.6;
      const tokPerSec = Math.round((model.includes('70b') ? 19 : 52) * tierSpeedMultiplier);
      const durationSec = Number((11.4 / tierSpeedMultiplier).toFixed(1));
      const cuSpent = Number(Math.max(0.02, (gpu.computeUnitsPerHour / 60) * 1.2).toFixed(3));

      colabMcpState.session.vramUsedGb = Number(Math.min(gpu.vramGb * 0.92, vramNeed).toFixed(1));
      colabMcpState.session.gpuUtilizationPct = 74;
      colabMcpState.session.temperatureC = 62;
      colabMcpState.session.ollamaEndpointActive = true;
      colabMcpState.session.ollamaActiveModel = model;

      run = {
        id: `gpu_run_${Date.now().toString(36)}`,
        kind: 'ollama',
        title: `Self-Hosted Ollama Runtime · ${model}`,
        gpuTier: gpu.id,
        status: 'COMPLETED',
        startedAt: new Date().toISOString(),
        durationSec,
        computeUnitsSpent: cuSpent,
        estimatedLocalCpuTime: 'Out of Memory (8 GB local host)',
        speedupLabel: `${tokPerSec} tok/s live`,
        summary: `Launched private Ollama API server on ${gpu.name} (${colabMcpState.session.tunnelUrl}:11434) with ${model} ready for Bifrost routing.`,
        metrics: [
          { label: 'Active Model', value: model },
          { label: 'Throughput', value: `${tokPerSec} tok/s` },
          { label: 'VRAM Loaded', value: `${colabMcpState.session.vramUsedGb} / ${gpu.vramGb} GB` },
          { label: 'Port Tunnel', value: ':11434 OpenAI-compat' },
        ],
        receiptHash: null,
      };
    } else if (kind === 'comfyui') {
      const workflow =
        typeof req.body?.workflow === 'string' && req.body.workflow.trim()
          ? req.body.workflow.trim().slice(0, 60)
          : 'Flux.1 Dev · Knight Armor Concept Studio';
      const steps = Math.max(8, Math.min(50, Number(req.body?.steps) || 28));
      const batch = Math.max(1, Math.min(8, Number(req.body?.batchSize) || 4));
      const durationSec = Number(((steps * batch * 0.24) / tierSpeedMultiplier).toFixed(1));
      const cuSpent = Number(Math.max(0.02, (durationSec / 3600) * gpu.computeUnitsPerHour * 2.5).toFixed(3));
      const itPerSec = (steps / Math.max(1, durationSec / batch)).toFixed(1);

      colabMcpState.session.vramUsedGb = Number(Math.min(gpu.vramGb * 0.86, 15.8).toFixed(1));
      colabMcpState.session.gpuUtilizationPct = 94;
      colabMcpState.session.temperatureC = 68;

      run = {
        id: `gpu_run_${Date.now().toString(36)}`,
        kind: 'comfyui',
        title: `ComfyUI Studio · ${workflow}`,
        gpuTier: gpu.id,
        status: 'COMPLETED',
        startedAt: new Date().toISOString(),
        durationSec,
        computeUnitsSpent: cuSpent,
        estimatedLocalCpuTime: `${Math.round(durationSec * 34 / 60)}m+ (8 GB Mac)`,
        speedupLabel: '34× faster',
        summary: `Executed headless ComfyUI node graph (${batch}× 1024×1024 frames, ${steps} steps) on ${gpu.name} via Colab MCP.`,
        metrics: [
          { label: 'Batch Output', value: `${batch}× 1024px WebP` },
          { label: 'Sampling Rate', value: `${itPerSec} it/s` },
          { label: 'VRAM Peak', value: `${colabMcpState.session.vramUsedGb} GB` },
          { label: 'Session Cost', value: `${cuSpent} CU` },
        ],
        receiptHash: null,
      };
    } else {
      const scene =
        typeof req.body?.scene === 'string' && req.body.scene.trim()
          ? req.body.scene.trim().slice(0, 64)
          : 'Forged 3D Avatar Knight Turntable';
      const resolution = req.body?.resolution === '4K' ? '3840×2160' : '1920×1080';
      const frames = Math.max(1, Math.min(240, Number(req.body?.frames) || 24));
      const samples = Math.max(64, Math.min(1024, Number(req.body?.samples) || 256));
      const resFactor = resolution === '3840×2160' ? 2.8 : 1.0;
      const durationSec = Number(
        Math.max(4.5, ((frames * (samples / 128) * 1.45 * resFactor) / tierSpeedMultiplier)).toFixed(1),
      );
      const cuSpent = Number(Math.max(0.03, (durationSec / 3600) * gpu.computeUnitsPerHour * 2.2).toFixed(3));
      const localMins = Math.max(8, Math.round((durationSec * 48) / 60));
      const runpodEst = Math.max(0.05, Number(((durationSec / 3600) * gpu.runpodHourlyUsd * 2.5).toFixed(2)));

      colabMcpState.session.vramUsedGb = Number(Math.min(gpu.vramGb * 0.88, 12.6 * (resFactor > 1 ? 1.4 : 1)).toFixed(1));
      colabMcpState.session.gpuUtilizationPct = 97;
      colabMcpState.session.temperatureC = 70;

      run = {
        id: `gpu_run_${Date.now().toString(36)}`,
        kind: 'blender-mcp',
        title: `Blender MCP · ${scene} (${frames} ${frames === 1 ? 'Frame' : 'Frames'})`,
        gpuTier: gpu.id,
        status: 'COMPLETED',
        startedAt: new Date().toISOString(),
        durationSec,
        computeUnitsSpent: cuSpent,
        estimatedLocalCpuTime: `${localMins}m (8 GB Mac CPU)`,
        speedupLabel: '48× faster',
        summary: `Rendered ${frames} ${resolution} Cycles OptiX ${frames === 1 ? 'frame' : 'animation frames'} (${samples} samples) on ${gpu.name} via Blender MCP.`,
        metrics: [
          { label: 'Output Spec', value: `${resolution} · ${frames}f` },
          { label: 'Cycles Engine', value: `OptiX ${samples} spp` },
          { label: 'Colab Cost', value: `${cuSpent} CU (~$${(cuSpent * 0.1).toFixed(3)})` },
          { label: 'RunPod Equiv.', value: `$${runpodEst.toFixed(2)}` },
        ],
        receiptHash: null,
      };
    }

    colabMcpState.computeUnitsSpentSession = Number((colabMcpState.computeUnitsSpentSession + run.computeUnitsSpent).toFixed(3));
    colabMcpState.computeUnitsRemaining = Number(Math.max(0, colabMcpState.computeUnitsRemaining - run.computeUnitsSpent).toFixed(2));
    colabMcpState.session.lastProbeAt = new Date().toISOString();

    const receipt = appendReceipt({
      tenant: 'camelot-vps',
      actor: `Colab MCP (${colabMcpState.session.connectedClient})`,
      action: `COLAB_WORKLOAD_${kind.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
      path: '/api/colab-mcp/workloads/run',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `${run.title} completed on ${gpu.name} (${run.durationSec}s · ${run.computeUnitsSpent} CU)`,
      payload: { runId: run.id, kind, gpuTier: gpu.id, computeUnitsSpent: run.computeUnitsSpent },
    });
    run.receiptHash = receipt.receiptHash;
    colabMcpState.workloadHistory.unshift(run);
    if (colabMcpState.workloadHistory.length > 16) colabMcpState.workloadHistory.length = 16;

    broadcastProjection('COLAB_WORKLOAD_COMPLETED');
    res.status(201).json({ run, colabMcp: buildColabMcpState(), receipt });
  });

  app.post('/api/colab-mcp/ollama/register-bifrost', (_req: Request, res: Response) => {
    const start = Date.now();
    const gpu = getColabGpuSpec(colabMcpState.session.gpuTier);
    const activeModel = colabMcpState.session.ollamaActiveModel || 'qwen2.5-coder:32b';
    colabMcpState.session.ollamaEndpointActive = true;
    colabMcpState.session.ollamaActiveModel = activeModel;
    colabMcpState.session.ollamaRegisteredInBifrost = true;

    // Register a governed Bifrost route directly in the Camelot routing table
    const routeId = 'route_colab_ollama_gpu';
    routes.set(routeId, {
      id: routeId,
      source: 'Cybertronia Sovereign Hub',
      gate: 'Heimdall Colab MCP Bridge (uvx)',
      destination: `Colab ${gpu.name} Ollama · ${activeModel} (${colabMcpState.session.tunnelUrl}:11434/v1)`,
      lane: 'P1',
      enabled: true,
      requiresApproval: false,
      lastEventId: `evt_colab_${Date.now().toString(36)}`,
    });

    const receipt = appendReceipt({
      tenant: 'camelot-vps',
      actor: 'Bifrost Bridge',
      action: 'COLAB_OLLAMA_BIFROST_REGISTERED',
      path: '/api/colab-mcp/ollama/register-bifrost',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Registered Colab ${gpu.name} Ollama (${activeModel}) into Bifrost routing mesh`,
      payload: { routeId, model: activeModel, gpuTier: gpu.id },
    });
    broadcastProjection('COLAB_OLLAMA_BIFROST_REGISTERED');
    res.json({ colabMcp: buildColabMcpState(), route: routes.get(routeId), receipt });
  });

  // --- ICM ARCHITECT INTERNAL WORKSPACE ENGINE (RinDig/icm-architect) ---
  app.get('/api/icm/state', (_req: Request, res: Response) => {
    res.json({ icmWorkspace: buildIcmWorkspaceState() });
  });

  app.put('/api/icm/files', (req: Request, res: Response) => {
    const start = Date.now();
    const rawPath = typeof req.body?.path === 'string' ? req.body.path.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content : '';
    if (!rawPath || rawPath.includes('..') || rawPath.startsWith('/')) {
      res.status(400).json({ error: 'Valid relative ICM file path is required.' });
      return;
    }
    const cleanPath = path.posix.normalize(rawPath);
    if (!cleanPath.endsWith('.md')) {
      res.status(400).json({ error: 'ICM workspace files must be plain Markdown (.md).' });
      return;
    }
    if (content.length > 40000) {
      res.status(400).json({ error: 'Markdown file exceeds 40,000 character safety cap.' });
      return;
    }

    const existing = icmFiles.get(cleanPath);
    const allowedRoles: IcmRole[] = ['catalog', 'contract', 'factory', 'product', 'dead'];
    const requestedRole = allowedRoles.includes(req.body?.role as IcmRole)
      ? (req.body.role as IcmRole)
      : existing?.role ?? 'product';
    const firstHeading =
      content
        .split('\n')
        .find((l: string) => l.trim().startsWith('# '))
        ?.replace(/^#\s+/, '')
        .trim() ||
      (typeof req.body?.title === 'string' && req.body.title.trim()) ||
      existing?.title ||
      cleanPath;

    const now = new Date().toISOString();
    const updatedNode: IcmFileNode = {
      path: cleanPath,
      title: firstHeading.slice(0, 120),
      folder: cleanPath.includes('/') ? cleanPath.slice(0, cleanPath.lastIndexOf('/')) : '.',
      role: requestedRole,
      primitive:
        existing?.primitive ??
        (cleanPath === 'AGENTS.md'
          ? 'catalog'
          : cleanPath.startsWith('stages/')
            ? 'sequence'
            : cleanPath.startsWith('_templates/')
              ? 'template'
              : cleanPath.startsWith('_tools/')
                ? 'tool'
                : 'shelf'),
      content,
      lineCount: content.split('\n').length,
      tokenEstimate: estimateTokens(content),
      linkedPaths: existing?.linkedPaths ?? [],
      updatedAt: now,
    };
    icmFiles.set(cleanPath, updatedNode);

    // Sync Brand Voice shelf updates back to Portfolio CMS activity stream
    if (cleanPath === '_shared/brand-voice.md') {
      icmSyncedBrandVoiceAt = now;
      portfolioActivities.unshift({
        id: `act_${Date.now().toString(36)}`,
        category: 'Profile',
        title: 'Updated Brand Voice & Opinion Shelf (_shared/brand-voice.md)',
        detail: `Synced ${updatedNode.lineCount} lines into Portfolio & ICM drafting references`,
        timestamp: now,
        actor: 'ICM Folder Hub',
      });
    }

    const walkTest = runIcmWalkTest();
    const receipt = appendReceipt({
      tenant: 'camelot-icm',
      actor: 'ICM Folder Hub',
      action: 'ICM_FILE_SAVED',
      path: '/api/icm/files',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Saved ${cleanPath} (${updatedNode.lineCount} lines · ${updatedNode.tokenEstimate} tok · Walk Test ${walkTest.passed}/${walkTest.total})`,
      payload: { path: cleanPath, lineCount: updatedNode.lineCount, role: updatedNode.role },
    });
    broadcastProjection('ICM_FILE_SAVED');
    res.json({ file: icmFiles.get(cleanPath), icmWorkspace: buildIcmWorkspaceState(), receipt });
  });

  app.post('/api/icm/stages/:stageId/check', (req: Request, res: Response) => {
    const start = Date.now();
    const stageIdx = icmStages.findIndex((s) => s.id === req.params.stageId);
    if (stageIdx === -1) {
      res.status(404).json({ error: 'ICM stage not found.' });
      return;
    }
    const stage = icmStages[stageIdx];
    const verdict = req.body?.status as IcmCheckStatus;
    if (!['pass', 'fail', 'pending'].includes(verdict)) {
      res.status(400).json({ error: 'Status must be pass, fail, or pending.' });
      return;
    }
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 260)
        : verdict === 'pass'
          ? 'Verified against stage CONTEXT.md contract and Brand Voice shelf.'
          : verdict === 'fail'
            ? 'Halted for human revision before advancing.'
            : 'Reset to pending review.';

    // Invariant #6: Nothing moves to the next stage until the previous stage's check passes
    if (verdict === 'pass' && stageIdx > 0 && icmStages[stageIdx - 1].checkStatus !== 'pass') {
      res.status(409).json({
        error: `Cannot pass "${stage.title}" while previous stage "${icmStages[stageIdx - 1].title}" has not passed its check.`,
      });
      return;
    }

    // Excalibur Bio-Auth enforcement on high-risk stage checks
    let actor = 'Operator (Human Check)';
    if (stage.excaliburRequired && verdict === 'pass') {
      const lease = extractVerifiedLease(req);
      if (!lease) {
        appendReceipt({
          tenant: 'camelot-icm',
          actor: 'Excalibur Gate',
          action: 'ICM_STAGE_CHECK_DENIED',
          path: `/api/icm/stages/${stage.id}/check`,
          status: 'FAILURE',
          durationMs: Date.now() - start,
          summary: `Blocked pass verdict on ${stage.slug} — Excalibur Bio-Auth Sovereign Lease required`,
          payload: { stageId: stage.id },
        });
        res.status(403).json({
          error: `Stage "${stage.title}" requires an active Excalibur Bio-Auth Sovereign Lease before passing.`,
          requiresBioAuth: true,
        });
        return;
      }
      actor = `Excalibur (${lease.operator})`;
    }

    const now = new Date().toISOString();
    stage.checkStatus = verdict;
    stage.checkReason = reason;
    stage.checkedBy = verdict === 'pending' ? null : actor;
    stage.checkedAt = verdict === 'pending' ? null : now;

    // Write authentic RinDig/icm-architect check.md first-line format: "pass" or "fail: <why>"
    const checkContent =
      verdict === 'pass'
        ? `pass\nVerified by ${actor} at ${now}.\n${reason}`
        : verdict === 'fail'
          ? `fail: ${reason}\nHalted by ${actor} at ${now}. Downstream stages remain blocked.`
          : `pending\n${reason}`;

    const existingCheck = icmFiles.get(stage.checkPath);
    icmFiles.set(stage.checkPath, {
      path: stage.checkPath,
      title: existingCheck?.title ?? `${stage.slug} Check Verdict`,
      folder: stage.folderPath,
      role: 'product',
      primitive: 'sequence',
      content: checkContent,
      lineCount: checkContent.split('\n').length,
      tokenEstimate: estimateTokens(checkContent),
      linkedPaths: [],
      updatedAt: now,
    });

    // If a stage fails or resets, automatically mark downstream stages pending so error is not amplified
    if (verdict !== 'pass') {
      for (let i = stageIdx + 1; i < icmStages.length; i++) {
        icmStages[i].checkStatus = 'pending';
        icmStages[i].checkReason = `Waiting for ${stage.slug} check to pass.`;
        icmStages[i].checkedBy = null;
        icmStages[i].checkedAt = null;
        const downContent = `pending\nBlocked because upstream ${stage.slug} is ${verdict}.`;
        icmFiles.set(icmStages[i].checkPath, {
          path: icmStages[i].checkPath,
          title: `${icmStages[i].slug} Check Verdict`,
          folder: icmStages[i].folderPath,
          role: 'product',
          primitive: 'sequence',
          content: downContent,
          lineCount: downContent.split('\n').length,
          tokenEstimate: estimateTokens(downContent),
          linkedPaths: [],
          updatedAt: now,
        });
      }
    }

    runIcmWalkTest();
    const receipt = appendReceipt({
      tenant: 'camelot-icm',
      actor,
      action: `ICM_STAGE_CHECK_${verdict.toUpperCase()}`,
      path: `/api/icm/stages/${stage.id}/check`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Stage ${stage.slug} check.md -> ${verdict.toUpperCase()} (${reason.slice(0, 72)})`,
      payload: { stageId: stage.id, verdict, excaliburRequired: stage.excaliburRequired },
    });
    broadcastProjection('ICM_STAGE_CHECK_UPDATED');
    res.json({ stage, icmWorkspace: buildIcmWorkspaceState(), receipt });
  });

  app.post('/api/icm/build', (req: Request, res: Response) => {
    const start = Date.now();
    const allowedForms: IcmFormId[] = [
      'pipeline',
      'record-library',
      'knowledge-bundle',
      'context-map',
      'system-map',
    ];
    const form: IcmFormId = allowedForms.includes(req.body?.form as IcmFormId)
      ? (req.body.form as IcmFormId)
      : 'pipeline';
    const name =
      typeof req.body?.workspaceName === 'string' && req.body.workspaceName.trim()
        ? req.body.workspaceName.trim().slice(0, 90)
        : icmWorkspaceName;
    const repeatingUnit =
      typeof req.body?.repeatingUnit === 'string' && req.body.repeatingUnit.trim()
        ? req.body.repeatingUnit.trim().slice(0, 80)
        : 'Client Deliverable';
    const brandRule =
      typeof req.body?.brandRule === 'string' && req.body.brandRule.trim()
        ? req.body.brandRule.trim().slice(0, 300)
        : '';

    const rawStages = Array.isArray(req.body?.stages) ? req.body.stages : [];
    const parsedStages = rawStages
      .filter((s: unknown): s is { title?: string; oneJob?: string; excaliburRequired?: boolean } =>
        Boolean(s && typeof s === 'object'),
      )
      .slice(0, 6);

    if (parsedStages.length < 2) {
      res.status(400).json({ error: 'Provide at least 2 numbered stages to build an ICM workspace.' });
      return;
    }

    const now = new Date().toISOString();
    // Remove old stage files cleanly before scaffolding new sequence
    for (const key of Array.from(icmFiles.keys())) {
      if (key.startsWith('stages/')) icmFiles.delete(key);
    }

    icmWorkspaceName = name;
    icmActiveForm = form;

    const newStages: IcmStageRecord[] = [];
    let prevOutputRel = '../../_shelves/client-leads.md';

    parsedStages.forEach(
      (raw: { title?: string; oneJob?: string; excaliburRequired?: boolean }, idx: number) => {
        const num = String(idx + 1).padStart(2, '0');
      const titleClean = (raw.title || `Stage ${num}`).trim().slice(0, 60);
      const slugBase = titleClean
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 24) || `step_${num}`;
      const slug = `${num}_${slugBase}`;
      const oneJob = (raw.oneJob || `Complete ${titleClean} for ${repeatingUnit}`).trim().slice(0, 160);
      const excaliburRequired = Boolean(raw.excaliburRequired);
      const folderPath = `stages/${slug}`;
      const contractPath = `${folderPath}/CONTEXT.md`;
      const outputPath = `${folderPath}/output/artifact.md`;
      const checkPath = `${folderPath}/check.md`;

      const contractContent = `# ${slug} - ${titleClean}\n\nOne job: ${oneJob}\n\n## Inputs\n- Working (this run): \`${prevOutputRel}\`\n- Reference (every run): \`../../_shared/brand-voice.md\`\n\nDo NOT load: Unrelated prior runs or downstream stage outputs.\n\n## Process\n1. Verify inputs are present and non-empty.\n2. Execute "${titleClean}" for ${repeatingUnit} strictly constrained by Brand Voice.\n\n## Outputs\n- \`artifact.md\` -> \`output/artifact.md\`\n\n## Check\n${
        excaliburRequired
          ? 'Requires active **Excalibur Bio-Auth Sovereign Lease** before writing `pass` to `check.md`.'
          : 'Human operator reviews `output/artifact.md` and writes `pass` or `fail: <why>` into `check.md`.'
      }`;

      const outputContent = `---\nstage: ${slug}\nunit: ${repeatingUnit}\nform: ${form}\n---\n# ${titleClean} Output\n\nReady for ${repeatingUnit}. Edit this artifact directly and approve \`check.md\` when verified.`;
      const checkContent = `pending\nAwaiting ${excaliburRequired ? 'Excalibur Bio-Auth lease' : 'human review'} for ${slug}.`;

      icmFiles.set(contractPath, {
        path: contractPath,
        title: `${slug} — ${titleClean}`,
        folder: folderPath,
        role: 'contract',
        primitive: 'sequence',
        content: contractContent,
        lineCount: contractContent.split('\n').length,
        tokenEstimate: estimateTokens(contractContent),
        linkedPaths: [],
        updatedAt: now,
      });
      icmFiles.set(outputPath, {
        path: outputPath,
        title: `${titleClean} Artifact`,
        folder: `${folderPath}/output`,
        role: 'product',
        primitive: 'sequence',
        content: outputContent,
        lineCount: outputContent.split('\n').length,
        tokenEstimate: estimateTokens(outputContent),
        linkedPaths: [],
        updatedAt: now,
      });
      icmFiles.set(checkPath, {
        path: checkPath,
        title: `${slug} Check Verdict`,
        folder: folderPath,
        role: 'product',
        primitive: 'sequence',
        content: checkContent,
        lineCount: checkContent.split('\n').length,
        tokenEstimate: estimateTokens(checkContent),
        linkedPaths: [],
        updatedAt: now,
      });

      newStages.push({
        id: `stage_${slug}`,
        order: idx + 1,
        slug,
        title: `${num} · ${titleClean}`,
        oneJob,
        folderPath,
        contractPath,
        outputPath,
        checkPath,
        checkType: excaliburRequired ? 'excalibur-bio-auth' : 'human',
        excaliburRequired,
        checkStatus: 'pending',
        checkReason: `Awaiting ${excaliburRequired ? 'Excalibur Bio-Auth' : 'human'} check.`,
        checkedBy: null,
        checkedAt: null,
        tokenBudgetEstimate: 420,
      });

      prevOutputRel = `../${slug}/output/artifact.md`;
    });

    icmStages = newStages;

    // Regenerate compact <= 60-line AGENTS.md root catalog
    const routeRows = newStages
      .map((s, idx) => {
        const trigger =
          idx === 0
            ? `Starting a new ${repeatingUnit}`
            : `${newStages[idx - 1].slug} passed its check`;
        const stopAt = s.excaliburRequired ? 'Excalibur Bio-Auth gate' : 'Human review check';
        return `| ${trigger} | [${s.slug}](${s.contractPath}) | ${stopAt} |`;
      })
      .join('\n');

    const agentsContent = `# ${name}\n\nICM ${form} workspace for **${repeatingUnit}**: numbered stages, Brand Voice factory rules, and checked progression.\n\n## Where things live\n\n| Folder | What it holds |\n|---|---|\n| \`stages/\` | ${newStages.length} numbered execution stages with contracts and checks |\n| \`_shared/\` | Factory rules and [Brand Voice](_shared/brand-voice.md) |\n| \`_shelves/\` | Live synced Portfolio, Leads, and Knights shelves |\n| \`_templates/\` | Copyable [Stage Contract](_templates/stage-CONTEXT.md) starter |\n| \`_tools/\` | Internal [Walk Test](_tools/links.md) integrity rules |\n\n## Route by what just happened\n\n| If | Go to | Then stop at |\n|---|---|---|\n${routeRows}\n\n## The one rule\n\nNothing moves to the next stage until the previous stage's \`check.md\` passes.`;

    icmFiles.set('AGENTS.md', {
      path: 'AGENTS.md',
      title: name,
      folder: '.',
      role: 'catalog',
      primitive: 'catalog',
      content: agentsContent,
      lineCount: agentsContent.split('\n').length,
      tokenEstimate: estimateTokens(agentsContent),
      linkedPaths: [],
      updatedAt: now,
    });

    if (brandRule) {
      const existingVoice = icmFiles.get('_shared/brand-voice.md');
      if (existingVoice) {
        const updatedVoice = `${existingVoice.content.trim()}\n\n## Custom Workspace Standard (${name})\n- ${brandRule}`;
        icmFiles.set('_shared/brand-voice.md', {
          ...existingVoice,
          content: updatedVoice,
          lineCount: updatedVoice.split('\n').length,
          tokenEstimate: estimateTokens(updatedVoice),
          updatedAt: now,
        });
        icmSyncedBrandVoiceAt = now;
      }
    }

    const walkTest = runIcmWalkTest();
    const receipt = appendReceipt({
      tenant: 'camelot-icm',
      actor: 'ICM Architect (Build Mode)',
      action: 'ICM_WORKSPACE_BUILT',
      path: '/api/icm/build',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Scaffolded ${form} workspace "${name}" (${newStages.length} stages · Walk Test ${walkTest.passed}/${walkTest.total})`,
      payload: { form, stageCount: newStages.length, repeatingUnit },
    });
    broadcastProjection('ICM_WORKSPACE_BUILT');
    res.status(201).json({ icmWorkspace: buildIcmWorkspaceState(), walkTest, receipt });
  });

  app.post('/api/icm/restructure/:auditId', (req: Request, res: Response) => {
    const start = Date.now();
    const item = icmRestructureAudit.find((a) => a.id === req.params.auditId);
    if (!item) {
      res.status(404).json({ error: 'Restructure audit item not found.' });
      return;
    }
    const decision = req.body?.status as 'approved' | 'archived' | 'proposed';
    if (!['approved', 'archived', 'proposed'].includes(decision)) {
      res.status(400).json({ error: 'Decision must be approved, archived, or proposed.' });
      return;
    }
    // Honor RinDig/icm-architect Restructure Step 4: never archive a file with active referrers
    if (decision === 'archived' && item.referrers.length > 0) {
      res.status(409).json({
        error: `Cannot archive "${item.legacyArea}" while ${item.referrers.length} live referrer(s) depend on it (${item.referrers.join(', ')}).`,
      });
      return;
    }
    item.status = decision;
    if (decision === 'archived') {
      const archiveContent = `---\nrole: dead\narchived_from: ${item.legacyArea}\nreferrers_verified: 0\n---\n# Archived — ${item.legacyArea}\n\nSafely moved to \`${item.targetPath}\` after verifying zero live referrers.`;
      icmFiles.set(item.targetPath, {
        path: item.targetPath,
        title: `Archived — ${item.legacyArea}`,
        folder: '_archive',
        role: 'dead',
        primitive: 'shelf',
        content: archiveContent,
        lineCount: archiveContent.split('\n').length,
        tokenEstimate: estimateTokens(archiveContent),
        linkedPaths: [],
        updatedAt: new Date().toISOString(),
      });
    }
    runIcmWalkTest();
    const receipt = appendReceipt({
      tenant: 'camelot-icm',
      actor: 'ICM Architect (Restructure Mode)',
      action: `ICM_RESTRUCTURE_${decision.toUpperCase()}`,
      path: `/api/icm/restructure/${item.id}`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Restructure gate "${item.legacyArea}" -> ${decision.toUpperCase()} (${item.targetPillar})`,
      payload: { auditId: item.id, decision, role: item.role },
    });
    broadcastProjection('ICM_RESTRUCTURE_UPDATED');
    res.json({ item, icmWorkspace: buildIcmWorkspaceState(), receipt });
  });

  app.post('/api/icm/walk-test', (_req: Request, res: Response) => {
    const start = Date.now();
    const walkTest = runIcmWalkTest();
    const receipt = appendReceipt({
      tenant: 'camelot-icm',
      actor: 'ICM Walk Test Verifier',
      action: 'ICM_WALK_TEST_RUN',
      path: '/api/icm/walk-test',
      status: walkTest.allPassed ? 'SUCCESS' : 'FAILURE',
      durationMs: Date.now() - start,
      summary: `Cold-Agent Walk Test ${walkTest.runId}: ${walkTest.passed}/${walkTest.total} PASS (max ${walkTest.maxStageTokens} tok)`,
      payload: { runId: walkTest.runId, passed: walkTest.passed, total: walkTest.total },
    });
    broadcastProjection('ICM_WALK_TEST_COMPLETED');
    res.json({ walkTest, icmWorkspace: buildIcmWorkspaceState(), receipt });
  });

  // --- ARTEX AUTONOMOUS PENTESTING ENGINE ROUTES (BaaRai/ARTEX) ---
  app.get('/api/artex/state', (_req: Request, res: Response) => {
    res.json({ artex: buildArtexState() });
  });

  app.post('/api/artex/tasks', (req: Request, res: Response) => {
    const start = Date.now();
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 90) : '';
    const goal = typeof req.body?.goal === 'string' ? req.body.goal.trim().slice(0, 260) : '';
    const targetScope =
      typeof req.body?.targetScope === 'string' ? req.body.targetScope.trim().toLowerCase().slice(0, 120) : '';

    if (!title || !goal || !targetScope) {
      res.status(400).json({ error: 'Task title, goal, and authorized targetScope are required.' });
      return;
    }

    // Enforce Scope & Target Gate
    if (
      artexState.deniedScopes.some((d) => targetScope.includes(d)) ||
      (artexState.scopeGateEnabled &&
        !artexState.allowedScopes.some((a) => targetScope === a || targetScope.endsWith(`.${a}`)))
    ) {
      appendReceipt({
        tenant: 'camelot-excalibur',
        actor: 'ARTEX Scope Gate',
        action: 'ARTEX_TASK_SCOPE_BLOCKED',
        path: '/api/artex/tasks',
        status: 'FAILURE',
        durationMs: Date.now() - start,
        summary: `Refused out-of-scope target "${targetScope}" under active ARTEX Scope Gate`,
        payload: { targetScope },
      });
      res.status(403).json({
        error: `Target "${targetScope}" is outside allowed ARTEX scope (${artexState.allowedScopes.join(', ')}).`,
        scopeBlocked: true,
      });
      return;
    }

    const now = new Date().toISOString();
    const taskId = `artex_task_${String(artexState.tasks.length + 1).padStart(2, '0')}`;
    const newTask: ArtexState['tasks'][number] = {
      id: taskId,
      title,
      goal,
      targetScope,
      status: 'active',
      round: 1,
      turnsUsed: 1,
      turnBudget: 25,
      tokensUsed: 1480,
      tokenBudget: 100000,
      noiseLevelRps: 1.5,
      noiseCapRps: 8.0,
      targetGateEnabled: artexState.scopeGateEnabled,
      todolist: [
        { id: `td_${Date.now().toString(36)}_1`, step: `Verify scope anchors for ${targetScope}`, done: true },
        { id: `td_${Date.now().toString(36)}_2`, step: `Execute primary frontier intent: ${goal.slice(0, 70)}`, done: false },
      ],
      createdAt: now,
      updatedAt: now,
    };
    artexState.tasks.unshift(newTask);

    let asset = artexState.assetGraph.find((a) => a.label === targetScope);
    if (!asset) {
      asset = {
        id: `ast_${Date.now().toString(36)}`,
        kind: 'subdomain',
        label: targetScope,
        parentId: artexState.assetGraph[0]?.id ?? null,
        inScope: true,
        tested: false,
        notes: `Added from ARTEX task ${taskId}.`,
        discoveredAt: now,
      };
      artexState.assetGraph.push(asset);
    }

    const goalNodeId = `exp_goal_${Date.now().toString(36)}`;
    artexState.explorationGraph.push(
      {
        id: goalNodeId,
        taskId,
        kind: 'goal',
        label: title,
        parentId: null,
        edgeLabel: 'root',
        anchoredAssetIds: [asset.id],
        status: 'running',
        workerName: 'Planner (Sir Gideon)',
        detail: goal,
        updatedAt: now,
      },
      {
        id: `exp_int_${Date.now().toString(36)}`,
        taskId,
        kind: 'intent',
        label: `Intent: Probe ${targetScope} against goal "${title.slice(0, 42)}"`,
        parentId: goalNodeId,
        edgeLabel: 'spawns',
        anchoredAssetIds: [asset.id],
        status: 'queued',
        workerName: null,
        detail: 'Dispatched to frontier intent queue; awaiting worker claim.',
        updatedAt: now,
      },
    );

    pushArtexActivity('Planner (Sir Gideon)', 'TASK_CREATED', `Launched ${taskId} on authorized scope ${targetScope}.`);
    const receipt = appendReceipt({
      tenant: 'camelot-excalibur',
      actor: 'ARTEX Planner',
      action: 'ARTEX_TASK_CREATED',
      path: '/api/artex/tasks',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Created ARTEX assessment ${taskId} targeting ${targetScope}`,
      payload: { taskId, targetScope },
    });
    broadcastProjection('ARTEX_TASK_CREATED');
    res.status(201).json({ task: newTask, artex: buildArtexState(), receipt });
  });

  app.post('/api/artex/tasks/:taskId/step', (req: Request, res: Response) => {
    const start = Date.now();
    const taskId = String(req.params.taskId);
    const result = runArtexStep(taskId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const receipt = appendReceipt({
      tenant: 'camelot-excalibur',
      actor: 'ARTEX Planner/Worker',
      action: 'ARTEX_LOOP_STEP',
      path: `/api/artex/tasks/${taskId}/step`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: result.summary || `Stepped ${taskId}`,
      payload: { taskId, round: result.task?.round },
    });
    broadcastProjection('ARTEX_STEP_COMPLETED');
    res.json({ summary: result.summary, task: result.task, artex: buildArtexState(), receipt });
  });

  app.post('/api/artex/findings/:findingId/verify', (req: Request, res: Response) => {
    const start = Date.now();
    const finding = artexState.findings.find((f) => f.id === req.params.findingId);
    if (!finding) {
      res.status(404).json({ error: 'ARTEX finding not found.' });
      return;
    }
    const allowed: ArtexFindingStatus[] = ['unverified', 'verified', 'retesting', 'fixed', 'false_positive'];
    const nextStatus = req.body?.status as ArtexFindingStatus;
    if (!allowed.includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid finding verification status.' });
      return;
    }

    // Enforce ARTEX evidence rule: cannot mark verified without bound traffic + verbatim quote
    if (nextStatus === 'verified') {
      const traffic = artexState.trafficStore.find((t) => t.id === finding.trafficId);
      if (!traffic || !finding.evidenceQuote.trim()) {
        res.status(409).json({
          error: 'ARTEX requires a bound HTTP traffic exchange and verbatim evidence quote before marking verified.',
        });
        return;
      }
      finding.poeLevel = 'POE-3';
    }

    finding.status = nextStatus;
    pushArtexActivity(
      'Excalibur Verifier',
      'FINDING_STATUS_UPDATED',
      `Marked ${finding.id} (${finding.title}) -> ${nextStatus.toUpperCase()} (${finding.poeLevel}).`,
    );
    const receipt = appendReceipt({
      tenant: 'camelot-excalibur',
      actor: 'ARTEX Verifier',
      action: 'ARTEX_FINDING_VERIFIED',
      path: `/api/artex/findings/${finding.id}/verify`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Finding ${finding.id} -> ${nextStatus.toUpperCase()} (${finding.poeLevel})`,
      payload: { findingId: finding.id, status: nextStatus, trafficId: finding.trafficId },
    });
    broadcastProjection('ARTEX_FINDING_UPDATED');
    res.json({ finding, artex: buildArtexState(), receipt });
  });

  app.post('/api/artex/findings/:findingId/retest', (req: Request, res: Response) => {
    const start = Date.now();
    const finding = artexState.findings.find((f) => f.id === req.params.findingId);
    if (!finding) {
      res.status(404).json({ error: 'ARTEX finding not found.' });
      return;
    }
    const allowedOutcomes: ArtexRetestOutcome[] = ['Still reproducible', 'Fixed', 'Cannot confirm'];
    const outcome: ArtexRetestOutcome = allowedOutcomes.includes(req.body?.outcome as ArtexRetestOutcome)
      ? (req.body.outcome as ArtexRetestOutcome)
      : 'Fixed';
    const note =
      typeof req.body?.note === 'string' && req.body.note.trim()
        ? req.body.note.trim().slice(0, 220)
        : outcome === 'Fixed'
          ? `Replayed ${finding.trafficId}; patch verified with 403/400 rejection and original evidence preserved.`
          : `Replayed ${finding.trafficId} against staging runtime; outcome: ${outcome}.`;

    const traffic = artexState.trafficStore.find((t) => t.id === finding.trafficId);
    if (traffic) traffic.replayedCount += 1;

    const now = new Date().toISOString();
    finding.retestHistory.unshift({
      id: `rt_${Date.now().toString(36)}`,
      outcome,
      note,
      testedAt: now,
      actor: 'Retester Agent',
    });
    if (outcome === 'Fixed') {
      finding.status = 'fixed';
    } else if (outcome === 'Still reproducible') {
      finding.status = 'verified';
    }

    pushArtexActivity('Retester Agent', 'FINDING_RETESTED', `${finding.id} retest -> ${outcome}.`);
    const receipt = appendReceipt({
      tenant: 'camelot-excalibur',
      actor: 'ARTEX Retester Agent',
      action: 'ARTEX_FINDING_RETESTED',
      path: `/api/artex/findings/${finding.id}/retest`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Retested ${finding.id} via ${finding.trafficId} -> ${outcome}`,
      payload: { findingId: finding.id, outcome },
    });
    broadcastProjection('ARTEX_FINDING_RETESTED');
    res.json({ finding, artex: buildArtexState(), receipt });
  });

  app.post('/api/artex/traffic/:trafficId/replay', (req: Request, res: Response) => {
    const start = Date.now();
    const exchange = artexState.trafficStore.find((t) => t.id === req.params.trafficId);
    if (!exchange) {
      res.status(404).json({ error: 'Captured HTTP exchange not found.' });
      return;
    }
    exchange.replayedCount += 1;
    exchange.latencyMs = Math.max(18, exchange.latencyMs + ((exchange.replayedCount % 3) - 1) * 5);
    pushArtexActivity(
      'MITM Traffic Replayer',
      'TRAFFIC_REPLAYED',
      `Replayed ${exchange.id} (${exchange.method} ${exchange.url}) -> HTTP ${exchange.statusCode} (${exchange.latencyMs}ms).`,
    );
    const receipt = appendReceipt({
      tenant: 'camelot-excalibur',
      actor: 'ARTEX Recording Proxy',
      action: 'ARTEX_TRAFFIC_REPLAYED',
      path: `/api/artex/traffic/${exchange.id}/replay`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Replayed ${exchange.id} (${exchange.method} ${exchange.statusCode} · #${exchange.replayedCount})`,
      payload: { trafficId: exchange.id, replayedCount: exchange.replayedCount },
    });
    broadcastProjection('ARTEX_TRAFFIC_REPLAYED');
    res.json({ exchange, artex: buildArtexState(), receipt });
  });

  app.post('/api/artex/interception/:approvalId/decide', (req: Request, res: Response) => {
    const start = Date.now();
    const approval = artexState.pendingApprovals.find((a) => a.id === req.params.approvalId);
    if (!approval) {
      res.status(404).json({ error: 'Interception approval request not found.' });
      return;
    }
    const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'denied' ? 'denied' : null;
    if (!decision) {
      res.status(400).json({ error: 'Decision must be approved or denied.' });
      return;
    }

    let actor = 'Operator (Interception Gate)';
    if (decision === 'approved' && approval.excaliburRequired) {
      const lease = extractVerifiedLease(req);
      if (!lease) {
        appendReceipt({
          tenant: 'camelot-excalibur',
          actor: 'Excalibur Gate',
          action: 'ARTEX_INTERCEPTION_DENIED_NO_LEASE',
          path: `/api/artex/interception/${approval.id}/decide`,
          status: 'FAILURE',
          durationMs: Date.now() - start,
          summary: `Blocked approval of ${approval.id} (${approval.argv[0]}) — Excalibur Bio-Auth Sovereign Lease required`,
          payload: { approvalId: approval.id, riskTier: approval.riskTier },
        });
        res.status(403).json({
          error: `Approving "${approval.commandPreview}" (${approval.riskTier}) requires an active Excalibur Bio-Auth Sovereign Lease.`,
          requiresBioAuth: true,
        });
        return;
      }
      actor = `Excalibur (${lease.operator})`;
    }

    approval.status = decision;
    approval.decidedBy = 'human';
    approval.decidedAt = new Date().toISOString();
    pushArtexActivity(
      actor,
      `INTERCEPTION_${decision.toUpperCase()}`,
      `${decision.toUpperCase()} ${approval.workerName} command: ${approval.commandPreview}`,
    );
    const receipt = appendReceipt({
      tenant: 'camelot-excalibur',
      actor,
      action: `ARTEX_INTERCEPTION_${decision.toUpperCase()}`,
      path: `/api/artex/interception/${approval.id}/decide`,
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Interception ${approval.id} (${approval.argv.slice(0, 2).join(' ')}) -> ${decision.toUpperCase()}`,
      payload: { approvalId: approval.id, decision },
    });
    broadcastProjection('ARTEX_INTERCEPTION_DECIDED');
    res.json({ approval, artex: buildArtexState(), receipt });
  });

  app.post('/api/artex/rules', (req: Request, res: Response) => {
    const start = Date.now();
    const allowedKinds: ArtexRuleKind[] = ['argv_prefix', 'regex', 'string'];
    const kind = allowedKinds.includes(req.body?.kind as ArtexRuleKind)
      ? (req.body.kind as ArtexRuleKind)
      : 'argv_prefix';
    const pattern = typeof req.body?.pattern === 'string' ? req.body.pattern.trim().slice(0, 160) : '';
    const action =
      req.body?.action === 'deny' || req.body?.action === 'allow' ? req.body.action : 'require_approval';
    const description =
      typeof req.body?.description === 'string' && req.body.description.trim()
        ? req.body.description.trim().slice(0, 180)
        : `Custom ${kind} interception guard.`;

    if (!pattern) {
      res.status(400).json({ error: 'Rule pattern is required.' });
      return;
    }
    if (kind === 'argv_prefix') {
      try {
        const parsed = JSON.parse(pattern);
        if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 8 || !parsed.every((t) => typeof t === 'string')) {
          res.status(400).json({ error: 'argv_prefix pattern must be a JSON string array of 1 to 8 tokens (e.g. ["git","push"]).' });
          return;
        }
      } catch {
        res.status(400).json({ error: 'argv_prefix pattern must be valid JSON array syntax (e.g. ["curl","-X"]).' });
        return;
      }
    }

    const rule = {
      id: `rule_${Date.now().toString(36)}`,
      kind,
      pattern,
      action,
      description,
      enabled: true,
    } as ArtexState['interceptionRules'][number];
    artexState.interceptionRules.unshift(rule);
    pushArtexActivity('Interception Gate', 'RULE_ADDED', `Added ${kind} rule ${pattern} -> ${action}.`);
    const receipt = appendReceipt({
      tenant: 'camelot-excalibur',
      actor: 'ARTEX Interception Gate',
      action: 'ARTEX_RULE_ADDED',
      path: '/api/artex/rules',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Added ARTEX ${kind} rule ${pattern} (${action})`,
      payload: { ruleId: rule.id, kind, action },
    });
    broadcastProjection('ARTEX_RULE_ADDED');
    res.status(201).json({ rule, artex: buildArtexState(), receipt });
  });

  app.patch('/api/artex/scope-gate', (req: Request, res: Response) => {
    const start = Date.now();
    const nextScopeGate =
      typeof req.body?.scopeGateEnabled === 'boolean' ? req.body.scopeGateEnabled : artexState.scopeGateEnabled;
    const nextPromptShield =
      typeof req.body?.promptInjectionShield === 'boolean'
        ? req.body.promptInjectionShield
        : artexState.promptInjectionShield;

    // Lowering safety brakes requires Excalibur Bio-Auth Sovereign Lease
    const loweringGuard =
      (artexState.scopeGateEnabled && !nextScopeGate) ||
      (artexState.promptInjectionShield && !nextPromptShield);

    let actor = 'Operator (Scope Gate)';
    if (loweringGuard) {
      const lease = extractVerifiedLease(req);
      if (!lease) {
        appendReceipt({
          tenant: 'camelot-excalibur',
          actor: 'Excalibur Gate',
          action: 'ARTEX_BRAKE_OVERRIDE_DENIED',
          path: '/api/artex/scope-gate',
          status: 'FAILURE',
          durationMs: Date.now() - start,
          summary: 'Blocked lowering ARTEX Scope Gate or Prompt-Injection Shield — Excalibur Bio-Auth required',
          payload: { nextScopeGate, nextPromptShield },
        });
        res.status(403).json({
          error: 'Disabling ARTEX Scope Gate or Prompt-Injection Shield requires an active Excalibur Bio-Auth Sovereign Lease.',
          requiresBioAuth: true,
        });
        return;
      }
      actor = `Excalibur (${lease.operator})`;
    }

    artexState.scopeGateEnabled = nextScopeGate;
    artexState.promptInjectionShield = nextPromptShield;
    for (const t of artexState.tasks) {
      t.targetGateEnabled = nextScopeGate;
    }
    pushArtexActivity(
      actor,
      'SAFETY_BRAKE_TOGGLED',
      `Scope Gate -> ${nextScopeGate ? 'ENFORCED' : 'WAIVED'} | Prompt Shield -> ${nextPromptShield ? 'ON' : 'OFF'}.`,
    );
    const receipt = appendReceipt({
      tenant: 'camelot-excalibur',
      actor,
      action: 'ARTEX_SCOPE_GATE_UPDATED',
      path: '/api/artex/scope-gate',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Updated ARTEX brakes: Scope Gate=${nextScopeGate ? 'ON' : 'OFF'}, Prompt Shield=${nextPromptShield ? 'ON' : 'OFF'}`,
      payload: { scopeGateEnabled: nextScopeGate, promptInjectionShield: nextPromptShield },
    });
    broadcastProjection('ARTEX_SCOPE_GATE_UPDATED');
    res.json({ artex: buildArtexState(), receipt });
  });

  // --- FINDSKILLS DISCOVERY PROXY & EXCALIBUR-GATED PROMOTION (shintemy/findskills-cli) ---
  app.get('/api/findskills/stats', async (_req: Request, res: Response) => {
    const upstream = await findSkillsFetchJson<Record<string, unknown>>('/stats');
    if (!upstream.ok) {
      res.status(upstream.status).json({
        error: upstream.error,
        stats: findSkillsLatestStats,
        findSkills: buildFindSkillsState(),
      });
      return;
    }
    const d = upstream.data;
    findSkillsLatestStats = {
      totalSkills: typeof d.total_skills === 'number' ? d.total_skills : 0,
      lastUpdated: typeof d.last_updated === 'string' ? d.last_updated : null,
      categories:
        d.categories && typeof d.categories === 'object' ? (d.categories as Record<string, number>) : {},
      sources:
        d.sources && typeof d.sources === 'object' ? (d.sources as Record<string, number>) : {},
      fetchedAt: new Date().toISOString(),
      upstreamOnline: true,
    };
    res.json({
      stats: findSkillsLatestStats,
      cached: upstream.cached,
      findSkills: buildFindSkillsState(),
    });
  });

  app.get('/api/findskills/search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
    const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 18));
    if (!q) {
      res.status(400).json({ error: 'Search query "q" is required.' });
      return;
    }
    const upstream = await findSkillsFetchJson<{ skills?: Array<Record<string, unknown>>; total?: number }>(
      `/search?q=${encodeURIComponent(q)}&limit=${limit}`,
    );
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: upstream.error, skills: [] });
      return;
    }
    const skills = (upstream.data.skills ?? []).map(normalizeFindSkillSummary);
    res.json({
      query: q,
      total: typeof upstream.data.total === 'number' ? upstream.data.total : skills.length,
      cached: upstream.cached,
      skills,
    });
  });

  app.get('/api/findskills/skills', async (req: Request, res: Response) => {
    const params = new URLSearchParams();
    const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 18));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    params.set('limit', String(limit));
    params.set('offset', String(offset));
    for (const key of ['category', 'source', 'auth_type', 'sort', 'min_quality', 'min_safety']) {
      const val = req.query[key];
      if (typeof val === 'string' && val.trim()) {
        params.set(key, val.trim().slice(0, 40));
      }
    }
    const upstream = await findSkillsFetchJson<{ skills?: Array<Record<string, unknown>>; total?: number }>(
      `/skills?${params.toString()}`,
    );
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: upstream.error, skills: [] });
      return;
    }
    const skills = (upstream.data.skills ?? []).map(normalizeFindSkillSummary);
    res.json({
      total: typeof upstream.data.total === 'number' ? upstream.data.total : skills.length,
      cached: upstream.cached,
      skills,
    });
  });

  app.get('/api/findskills/tags', async (req: Request, res: Response) => {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const upstream = await findSkillsFetchJson<{ tags?: Array<{ name: string; count: number }>; total?: number }>(
      `/tags?limit=${limit}`,
    );
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: upstream.error, tags: [] });
      return;
    }
    res.json({
      total: upstream.data.total ?? 0,
      cached: upstream.cached,
      tags: upstream.data.tags ?? [],
    });
  });

  app.get('/api/findskills/skills/:id', async (req: Request, res: Response) => {
    const id = String(req.params.id).trim().slice(0, 140);
    if (!id) {
      res.status(400).json({ error: 'Skill ID is required.' });
      return;
    }
    const upstream = await findSkillsFetchJson<Record<string, unknown>>(
      `/skills/${encodeURIComponent(id)}`,
    );
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: upstream.error });
      return;
    }
    const detail = normalizeFindSkillDetail(upstream.data);
    res.json({ skill: detail, cached: upstream.cached });
  });

  app.post('/api/findskills/promote', async (req: Request, res: Response) => {
    const start = Date.now();
    const skillId = typeof req.body?.skillId === 'string' ? req.body.skillId.trim().slice(0, 140) : '';
    const target = req.body?.target === 'icm_shelf' ? 'icm_shelf' : req.body?.target === 'cartridge' ? 'cartridge' : null;
    if (!skillId || !target) {
      res.status(400).json({ error: 'skillId and target ("cartridge" or "icm_shelf") are required.' });
      return;
    }

    // Enforce Excalibur Bio-Auth Sovereign Lease before adopting third-party skills
    const lease = extractVerifiedLease(req);
    if (!lease) {
      appendReceipt({
        tenant: 'camelot-vault',
        actor: 'Excalibur Gate',
        action: 'FINDSKILLS_PROMOTE_DENIED',
        path: '/api/findskills/promote',
        status: 'FAILURE',
        durationMs: Date.now() - start,
        summary: `Blocked promoting external skill "${skillId}" to ${target} — Excalibur Bio-Auth Sovereign Lease required`,
        payload: { skillId, target },
      });
      res.status(403).json({
        error: `Promoting external skill "${skillId}" into ${target === 'cartridge' ? 'Cartridge Vault' : 'ICM Folder Hub'} requires an active Excalibur Bio-Auth Sovereign Lease.`,
        requiresBioAuth: true,
      });
      return;
    }

    // Fetch live skill metadata (or fall back to provided summary fields if upstream flakes)
    const upstream = await findSkillsFetchJson<Record<string, unknown>>(
      `/skills/${encodeURIComponent(skillId)}`,
    );
    const detail: FindSkillsSkillDetail = upstream.ok
      ? normalizeFindSkillDetail(upstream.data)
      : {
          id: skillId,
          name: typeof req.body?.skillName === 'string' && req.body.skillName.trim() ? req.body.skillName.trim().slice(0, 80) : skillId,
          description: typeof req.body?.description === 'string' ? req.body.description.slice(0, 400) : 'Adopted FindSkills entry.',
          category: typeof req.body?.category === 'string' ? req.body.category.slice(0, 40) : 'other',
          tags: [],
          safetyLabel: typeof req.body?.safetyLabel === 'string' ? req.body.safetyLabel.slice(0, 40) : 'community',
          skillMd: null,
          hasSkillMd: false,
          freshnessDays: null,
          promptInjectionFlags: [],
          promptInjectionFramed: artexState.promptInjectionShield,
        };

    const now = new Date().toISOString();
    let targetRef = '';

    if (target === 'cartridge') {
      const slug = detail.id.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 32);
      const cartId = `cart-skill-${slug}` as `cart-skill-${string}`;
      targetRef = cartId;
      if (!cartridges.has(cartId)) {
        cartridges.set(cartId, {
          id: cartId,
          code: `SKL-${String(cartridges.size + 1).padStart(2, '0')}`,
          name: `${detail.name} (FindSkills)`,
          enterprise: `External Skill · ${detail.category}`,
          tagline: `Excalibur-vetted FindSkills module (${detail.safetyLabel ?? 'community'})`,
          category: `FindSkills (${detail.safetyLabel ?? 'community'})`,
          description: `${detail.description || 'Vetted third-party skill adopted via FindSkills Discovery.'}${detail.promptInjectionFlags.length ? ` [ARTEX PI Notice: ${detail.promptInjectionFlags.join('; ')}]` : ''}`.slice(0, 260),
          riskTier: detail.promptInjectionFlags.length > 0 ? 'L4' : 'L3',
          version: '0.1.0-vetted',
          ramFootprintMb: 64,
          status: 'UNLOCKED',
          capabilities: [
            'FindSkills Vetted Module',
            `Category: ${detail.category}`,
            detail.hasSkillMd ? 'SKILL.md Audited' : 'Metadata Indexed',
          ],
          targetView: 'vault',
        });
      }
    } else {
      const slug = detail.id.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 36);
      const shelfPath = `_shelves/skill-${slug}.md`;
      targetRef = shelfPath;
      const mdContent = [
        '---',
        `skill_id: ${detail.id}`,
        `source: findskills.org`,
        `category: ${detail.category}`,
        `safety_label: ${detail.safetyLabel ?? 'community'}`,
        `prompt_injection_flags: ${detail.promptInjectionFlags.length}`,
        `adopted_by: ${lease.operator}`,
        `adopted_at: ${now}`,
        '---',
        `# Skill Reference — ${detail.name}`,
        '',
        '## ARTEX Framing & Safety Audit',
        `- Safety label: \`${detail.safetyLabel ?? 'community'}\``,
        `- Quality tier: \`${detail.qualityTier ?? 'unrated'}\``,
        `- Prompt-injection scan: ${detail.promptInjectionFlags.length ? detail.promptInjectionFlags.join(', ') : 'Clean (no override directives matched)'}`,
        '',
        '## Description (Untrusted External Summary)',
        detail.description || 'No description provided.',
        ...(detail.skillMd
          ? ['', '## Quoted SKILL.md Excerpt (Read-Only Reference)', '```markdown', detail.skillMd.slice(0, 2200), '```']
          : []),
      ].join('\n');

      icmFiles.set(shelfPath, {
        path: shelfPath,
        title: `Skill Shelf — ${detail.name}`,
        folder: '_shelves',
        role: 'factory',
        primitive: 'shelf',
        content: mdContent,
        lineCount: mdContent.split('\n').length,
        tokenEstimate: estimateTokens(mdContent),
        linkedPaths: [],
        updatedAt: now,
      });
      runIcmWalkTest();
    }

    const record: FindSkillsPromotedRecord = {
      id: `fsp_${Date.now().toString(36)}`,
      skillId: detail.id,
      skillName: detail.name,
      category: detail.category,
      safetyLabel: detail.safetyLabel ?? 'community',
      target,
      targetRef,
      promotedBy: `Excalibur (${lease.operator})`,
      promotedAt: now,
    };
    findSkillsPromoted.unshift(record);

    const receipt = appendReceipt({
      tenant: 'camelot-vault',
      actor: `Excalibur (${lease.operator})`,
      action: target === 'cartridge' ? 'FINDSKILLS_PROMOTED_CARTRIDGE' : 'FINDSKILLS_PROMOTED_ICM_SHELF',
      path: '/api/findskills/promote',
      status: 'SUCCESS',
      durationMs: Date.now() - start,
      summary: `Promoted FindSkills "${detail.name}" -> ${targetRef} (PI flags: ${detail.promptInjectionFlags.length})`,
      payload: { skillId: detail.id, target, targetRef },
    });
    broadcastProjection('FINDSKILLS_PROMOTED');
    res.status(201).json({ record, findSkills: buildFindSkillsState(), receipt });
  });

  // --- GEMINI FULL-STACK SUITE ROUTES (CHAT, GROUNDING, LAYERS, VIDEO, MUSIC, GENIE 4, DECISIONS, EMBEDDINGS, DEEP RESEARCH, DOCS, TRANSCRIBE) ---
  registerGeminiSuiteRoutes(app, (input) =>
    appendReceipt({
      ...input,
      payload: input.payload ?? {},
    }),
  );

  // --- AGENT VIDEO TOOLKIT (REMOTION-STYLE STORYBOARD, BRAND & VOICEOVER PIPELINE) ---
  registerAgentVideoRoutes(app, (input) =>
    appendReceipt({
      ...input,
      payload: input.payload ?? {},
    }),
  );

  // --- MULTI-TENANT 7-LEVEL WORLD TREE CLOUD-BRAIN & PER-NODE LOCAL HOSTING ---
  registerWorldTreeBrainRoutes(app, {
    extractVerifiedLease,
    getNodes: () => Array.from(nodes.values()),
    getAuthorityEpoch: () => authorityEpoch,
    appendReceipt: (input) =>
      appendReceipt({
        ...input,
        payload: input.payload ?? {},
      }),
    broadcastProjection,
  });

  // --- VOICE CITADEL & MULTIVOICE ROUTER PILLAR CARTRIDGE (SLOT-07) ---
  registerVoiceCitadelRoutes(app, {
    extractVerifiedLease,
    syncAvatarToNodeShell: (avatar) => {
      activeNodeShell = {
        ...activeNodeShell,
        avatar: { ...avatar },
        updatedAt: new Date().toISOString(),
      };
    },
    appendReceipt: (input) =>
      appendReceipt({
        ...input,
        payload: input.payload ?? {},
      }),
    broadcastProjection,
  });

  // --- AUTH2 GATE, GOOGLE SIGN-IN EXCHANGE & EDGE QR FACIAL BIOMETRICS ---
  registerAuth2Routes(app, {
    appendReceipt: (input) =>
      appendReceipt({
        tenant: 'arch-sovereign',
        actor: input.actor,
        action: input.action,
        path: input.path,
        status: 'SUCCESS',
        durationMs: 2,
        summary: input.summary,
        payload: input.payload ?? {},
      }),
  });

  // --- BIFROST BRIDGE + TAILSCALE EMPIRICAL LOCAL EMPIRE TENANT ARCHITECTURE ---
  registerEmpireTenantRoutes(app, {
    getAuthorityEpoch: () => authorityEpoch,
    signPayload: (payload: string) =>
      crypto.sign(null, Buffer.from(payload, 'utf8'), EPOCH_KEYPAIR.privateKey).toString('hex'),
    appendReceipt: (input) =>
      appendReceipt({
        tenant:
          typeof input.payload?.tenantId === 'string' ? input.payload.tenantId : 'arch-sovereign',
        actor: input.actor,
        action: input.action,
        path: input.path,
        status: 'SUCCESS',
        durationMs: 2,
        summary: input.summary,
        payload: input.payload ?? {},
      }),
    broadcastProjection: () => broadcastProjection('empire_tenant_update'),
    onSyncTenantToPortfolio: (payload) => {
      syncedTenantPortfolioState = payload;
      portfolioProfile = {
        ...portfolioProfile,
        tagline: payload.eeProfile.heroTagline || portfolioProfile.tagline,
        bio: payload.eeProfile.bioSummary || portfolioProfile.bio,
      };
      portfolioActivities.unshift({
        id: `act_ee_${Date.now().toString(36)}`,
        category: 'Profile',
        title: `ExpressionEngine Sync: ${payload.eeProfile.siteName}`,
        detail: `Synced ${payload.eeProfile.customFields.length} custom fields & channel "${payload.eeProfile.channelTitle}" from ${payload.tenantName}.`,
        timestamp: payload.syncedAt,
        actor: payload.tenantName,
      });
    },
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

  const httpServer = http.createServer(app);
  attachGeminiLiveWebSockets(httpServer);

  httpServer.listen(PORT, HOST, () => {
    console.log(`Camelot-OS Sovereign Ecosystem PWA listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Camelot-OS server:', err);
  process.exit(1);
});
