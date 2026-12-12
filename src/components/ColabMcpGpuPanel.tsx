import { useMemo, useState } from 'react';
import {
  Activity,
  Box,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  ExternalLink,
  GitBranch,
  Image as ImageIcon,
  Pause,
  Play,
  Power,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type {
  ColabAgentClientId,
  ColabGpuTierId,
  ColabMcpState,
  ColabPlanTierId,
  ColabWorkloadKind,
} from '../shared/types.ts';

interface ColabMcpGpuPanelProps {
  colabMcp: ColabMcpState;
  onRefresh: () => Promise<void>;
  onFeedback: (fb: { kind: 'ok' | 'err'; text: string }) => void;
}

const AGENT_CLIENTS: Array<{
  id: ColabAgentClientId;
  label: string;
  configPath: string;
  rulesFile: string;
}> = [
  {
    id: 'gemini-cli',
    label: 'Gemini CLI',
    configPath: '~/.gemini/settings.json',
    rulesFile: 'GEMINI.md',
  },
  {
    id: 'antigravity',
    label: 'Google Antigravity',
    configPath: '~/.antigravity/mcp_config.json',
    rulesFile: 'AGENTS.md',
  },
  {
    id: 'claude-code',
    label: 'Claude Code',
    configPath: '~/.claude.json',
    rulesFile: 'CLAUDE.md',
  },
  {
    id: 'codex',
    label: 'OpenAI Codex',
    configPath: '~/.codex/config.toml / mcp.json',
    rulesFile: 'AGENTS.md',
  },
  {
    id: 'cursor',
    label: 'Cursor IDE',
    configPath: '.cursor/mcp.json',
    rulesFile: '.cursor/rules/colab-gpu.mdc',
  },
  {
    id: 'windsurf',
    label: 'Windsurf',
    configPath: '~/.codeium/windsurf/mcp_config.json',
    rulesFile: '.windsurfrules',
  },
  {
    id: 'camelot-harness',
    label: 'Camelot Sovereign Harness',
    configPath: '/etc/camelot/mcp-servers.json',
    rulesFile: 'CAMELOT_GPU_POLICY.md',
  },
];

export function ColabMcpGpuPanel({ colabMcp, onRefresh, onFeedback }: ColabMcpGpuPanelProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [activeWorkflow, setActiveWorkflow] = useState<ColabWorkloadKind>('monte-carlo');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Demo 1: Monte Carlo state
  const [mcPaths, setMcPaths] = useState(500000);
  const [mcWinProb, setMcWinProb] = useState(0.58);
  const [mcBankroll, setMcBankroll] = useState(10000);

  // Demo 2: Ollama state
  const [ollamaModel, setOllamaModel] = useState(
    colabMcp.session.ollamaActiveModel || 'qwen2.5-coder:32b',
  );

  // Demo 3: ComfyUI state
  const [comfyWorkflow, setComfyWorkflow] = useState('Flux.1 Dev · Knight Armor Concept Studio');
  const [comfySteps, setComfySteps] = useState(28);
  const [comfyBatch, setComfyBatch] = useState(4);

  // Demo 4: Blender MCP state
  const [blenderScene, setBlenderScene] = useState('Forged 3D Avatar Knight Turntable');
  const [blenderRes, setBlenderRes] = useState<'1080p' | '4K'>('1080p');
  const [blenderFrames, setBlenderFrames] = useState(24);
  const [blenderSamples, setBlenderSamples] = useState(256);

  const activeGpu = useMemo(
    () => colabMcp.gpuSpecs.find((g) => g.id === colabMcp.session.gpuTier) ?? colabMcp.gpuSpecs[1],
    [colabMcp.gpuSpecs, colabMcp.session.gpuTier],
  );

  const activeClientMeta = useMemo(
    () =>
      AGENT_CLIENTS.find((c) => c.id === colabMcp.session.connectedClient) ?? AGENT_CLIENTS[0],
    [colabMcp.session.connectedClient],
  );

  const estHoursRemaining = useMemo(() => {
    if (activeGpu.computeUnitsPerHour <= 0) return 0;
    return Number((colabMcp.computeUnitsRemaining / activeGpu.computeUnitsPerHour).toFixed(1));
  }, [colabMcp.computeUnitsRemaining, activeGpu.computeUnitsPerHour]);

  const vramPct = Math.min(
    100,
    Math.round((colabMcp.session.vramUsedGb / Math.max(1, colabMcp.session.vramTotalGb)) * 100),
  );
  const cuPct = Math.min(
    100,
    Math.round(
      (colabMcp.computeUnitsRemaining / Math.max(1, colabMcp.computeUnitsMonthlyAllowance)) * 100,
    ),
  );

  const mcpJsonSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            'colab-mcp': {
              command: 'uvx',
              args: ['git+https://github.com/googlecolab/colab-mcp'],
              timeout: 30000,
            },
          },
        },
        null,
        2,
      ),
    [],
  );

  const agentRulesSnippet = useMemo(
    () => `# Cloud GPU Offload Policy (${activeClientMeta.label} -> Colab MCP)
- Always inspect available Colab MCP tools via \`notifications/tools/list_changed\` before running heavy compute locally.
- Offload Monte Carlo simulations (>50k paths), Ollama open-weight inference (>7B), ComfyUI image batches, and Blender Cycles renders to the active ${activeGpu.name} (${activeGpu.vramGb}GB VRAM) Colab session.
- Enforce idle auto-disconnect (${colabMcp.session.autoDisconnectIdleMin} min) and call \`colab stop\` after batch completion to preserve Gemini plan Compute Units (${colabMcp.computeUnitsRemaining.toFixed(1)} CU remaining).`,
    [
      activeClientMeta.label,
      activeGpu.name,
      activeGpu.vramGb,
      colabMcp.session.autoDisconnectIdleMin,
      colabMcp.computeUnitsRemaining,
    ],
  );

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onFeedback({ kind: 'err', text: 'Clipboard copy blocked by browser context.' });
    }
  };

  const handlePlanSwitch = async (planId: ColabPlanTierId) => {
    setBusy(`plan-${planId}`);
    try {
      const res = await fetch('/api/colab-mcp/plan', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onFeedback({
        kind: 'ok',
        text: `Active Gemini/Colab plan updated (${data.colabMcp.computeUnitsRemaining} CU available).`,
      });
      await onRefresh();
    } catch (err) {
      onFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to switch compute plan.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleSessionAction = async (
    action: 'connect' | 'switch-gpu' | 'pause' | 'disconnect' | 'configure',
    extra?: {
      gpuTier?: ColabGpuTierId;
      connectedClient?: ColabAgentClientId;
      autoDisconnectEnabled?: boolean;
      autoDisconnectIdleMin?: number;
    },
  ) => {
    setBusy(`session-${action}-${extra?.gpuTier ?? ''}`);
    try {
      const res = await fetch('/api/colab-mcp/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onFeedback({
        kind: 'ok',
        text: data.receipt?.summary || `Colab MCP session ${action} succeeded.`,
      });
      await onRefresh();
    } catch (err) {
      onFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Colab session update failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleProbeGpu = async () => {
    setBusy('probe');
    try {
      const res = await fetch('/api/colab-mcp/probe', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onFeedback({
        kind: 'ok',
        text: data.receipt?.summary || 'Probed Colab NVIDIA GPU via MCP.',
      });
      await onRefresh();
    } catch (err) {
      onFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'GPU probe failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleRunWorkload = async (kind: ColabWorkloadKind) => {
    setBusy(`run-${kind}`);
    try {
      const body =
        kind === 'monte-carlo'
          ? { kind, paths: mcPaths, winProbability: mcWinProb, bankrollUsd: mcBankroll }
          : kind === 'ollama'
            ? { kind, model: ollamaModel }
            : kind === 'comfyui'
              ? { kind, workflow: comfyWorkflow, steps: comfySteps, batchSize: comfyBatch }
              : {
                  kind,
                  scene: blenderScene,
                  resolution: blenderRes,
                  frames: blenderFrames,
                  samples: blenderSamples,
                };

      const res = await fetch('/api/colab-mcp/workloads/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onFeedback({
        kind: 'ok',
        text: `${data.run.title} completed in ${data.run.durationSec}s (${data.run.speedupLabel} · ${data.run.computeUnitsSpent} CU).`,
      });
      await onRefresh();
    } catch (err) {
      onFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Workload dispatch failed.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleRegisterOllamaBifrost = async () => {
    setBusy('register-bifrost');
    try {
      const res = await fetch('/api/colab-mcp/ollama/register-bifrost', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onFeedback({
        kind: 'ok',
        text: `Colab Ollama endpoint (${data.colabMcp.session.ollamaActiveModel}) registered into Bifrost Bridge routes.`,
      });
      await onRefresh();
    } catch (err) {
      onFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to register Ollama route.',
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive Source Blueprint & Gemini Plan GPU Summary */}
      <div className="glass-panel border border-[#8b5cf6]/35 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.16em] text-cyan-300">
              <Zap className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Integrated System Blueprint · Google Colab MCP Cloud GPU Bridge</span>
            </div>
            <h2 className="font-display text-xl font-semibold text-white">
              Unlock NVIDIA Cloud GPUs Included in Your Gemini Plan
            </h2>
            <p className="text-xs text-neutral-300 leading-relaxed">
              Synthesized from{' '}
              <span className="text-white font-medium">
                &ldquo;{colabMcp.sourceVideo.title}&rdquo;
              </span>{' '}
              ({colabMcp.sourceVideo.author}) and Google&apos;s official{' '}
              <span className="font-mono text-cyan-300">googlecolab/colab-mcp</span> server. Bridge
              local AI agents directly to Colab T4, L4, A100, and H100 GPUs over MCP to run Monte
              Carlo simulations, private Ollama models, ComfyUI studios, and Blender Cycles renders
              from an 8 GB edge host.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={colabMcp.sourceVideo.repoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono border border-cyan-400/35 bg-cyan-950/30 text-cyan-200 hover:bg-cyan-900/40 transition-colors"
            >
              colab-mcp GitHub
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a
              href={colabMcp.sourceVideo.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono border border-white/15 bg-white/[0.04] text-neutral-200 hover:bg-white/[0.08] transition-colors"
            >
              Source Walkthrough
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Live Telemetry & Compute Units Strip */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 pt-1">
          <div className="bg-[#080b10]/90 border border-white/10 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
              <span>ACTIVE RUNTIME</span>
              <span
                className={
                  colabMcp.session.status === 'CONNECTED'
                    ? 'text-emerald-400'
                    : colabMcp.session.status === 'IDLE_PAUSED'
                      ? 'text-amber-300'
                      : 'text-neutral-500'
                }
              >
                {colabMcp.session.status}
              </span>
            </div>
            <div className="font-mono text-base font-semibold text-white">{activeGpu.name}</div>
            <div className="text-[11px] font-mono text-neutral-400">
              {activeGpu.architecture} · CUDA {activeGpu.cudaVersion} ·{' '}
              {colabMcp.session.temperatureC}°C
            </div>
          </div>

          <div className="bg-[#080b10]/90 border border-white/10 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
              <span>VRAM ALLOCATION</span>
              <span className="text-cyan-300 tabular-nums">{vramPct}%</span>
            </div>
            <div className="font-mono text-base font-semibold text-white tabular-nums">
              {colabMcp.session.vramUsedGb.toFixed(1)} / {colabMcp.session.vramTotalGb} GB
            </div>
            <div className="h-1.5 w-full bg-white/10 overflow-hidden">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${vramPct}%`,
                  backgroundImage: 'linear-gradient(90deg, #8b5cf6 0%, #06b6d4 100%)',
                }}
              />
            </div>
          </div>

          <div className="bg-[#080b10]/90 border border-white/10 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
              <span>COMPUTE UNITS (CU)</span>
              <span className="text-[#d4af37] tabular-nums">~{estHoursRemaining}h left</span>
            </div>
            <div className="font-mono text-base font-semibold text-white tabular-nums">
              {colabMcp.computeUnitsRemaining.toFixed(2)} / {colabMcp.computeUnitsMonthlyAllowance}{' '}
              CU
            </div>
            <div className="h-1.5 w-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#d4af37] transition-all duration-300"
                style={{ width: `${cuPct}%` }}
              />
            </div>
          </div>

          <div className="bg-[#080b10]/90 border border-white/10 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
              <span>BURN RATE &amp; GUARD</span>
              <span className="text-emerald-400 tabular-nums">
                {colabMcp.session.status === 'CONNECTED'
                  ? `${activeGpu.computeUnitsPerHour} CU/hr`
                  : '0.00 CU/hr'}
              </span>
            </div>
            <div className="font-mono text-base font-semibold text-white tabular-nums">
              {colabMcp.session.gpuUtilizationPct}% GPU Load
            </div>
            <div className="text-[11px] font-mono text-neutral-400">
              Idle Cut-off:{' '}
              {colabMcp.session.autoDisconnectEnabled
                ? `${colabMcp.session.autoDisconnectIdleMin}m active`
                : 'Disabled'}
            </div>
          </div>
        </div>

        {/* Session Controls + Idle Guard */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleSessionAction('connect', { gpuTier: activeGpu.id })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {colabMcp.session.status === 'CONNECTED' ? 'Refresh Session' : 'Connect Cloud GPU'}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleProbeGpu()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-cyan-400/35 bg-cyan-950/25 text-cyan-200 hover:bg-cyan-900/35 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy === 'probe' ? 'animate-spin' : ''}`} />
              nvidia-smi Probe
            </button>
            <button
              type="button"
              disabled={busy !== null || colabMcp.session.status !== 'CONNECTED'}
              onClick={() => void handleSessionAction('pause')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-amber-400/30 bg-amber-950/20 text-amber-200 hover:bg-amber-900/30 disabled:opacity-40 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause
            </button>
            <button
              type="button"
              disabled={busy !== null || colabMcp.session.status === 'DISCONNECTED'}
              onClick={() => void handleSessionAction('disconnect')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-rose-500/35 bg-rose-950/20 text-rose-200 hover:bg-rose-900/30 disabled:opacity-40 cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" />
              Disconnect (Save CUs)
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-mono text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={colabMcp.session.autoDisconnectEnabled}
              onChange={(e) =>
                void handleSessionAction('configure', {
                  autoDisconnectEnabled: e.target.checked,
                })
              }
              className="accent-[#d4af37]"
            />
            <span>Auto-Disconnect Idle GPU ({colabMcp.session.autoDisconnectIdleMin}m)</span>
          </label>
        </div>
      </div>

      {/* GPU Runtime Tiers + Gemini Plan / Compute Units Switcher */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: NVIDIA GPU Selector & Colab vs RunPod Table */}
        <div className="xl:col-span-7 glass-panel border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-300" />
                Select NVIDIA Cloud GPU Tier &amp; Colab vs. RunPod Economics
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Pick the right GPU for your workload — switch anytime without buying local VRAM.
              </p>
            </div>
            <span className="font-mono text-[11px] text-neutral-400">
              GCP Credits: ${colabMcp.gcpCreditsRemainingUsd}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {colabMcp.gpuSpecs.map((gpu) => {
              const selected = colabMcp.session.gpuTier === gpu.id;
              const colabSaves = gpu.runpodHourlyUsd - gpu.colabEffectiveUsdPerHr;
              return (
                <button
                  key={gpu.id}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleSessionAction('switch-gpu', { gpuTier: gpu.id })}
                  className={`text-left p-3.5 border transition-colors cursor-pointer space-y-2 ${
                    selected
                      ? 'border-[#06b6d4] bg-[#8b5cf6]/15'
                      : 'border-white/10 bg-[#080b10]/70 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-white">{gpu.name}</span>
                    <span className="font-mono text-[11px] text-cyan-300 tabular-nums">
                      {gpu.vramGb} GB VRAM
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#d4af37] tabular-nums">
                      {gpu.computeUnitsPerHour} CU/hr (~${gpu.colabEffectiveUsdPerHr.toFixed(2)}/hr)
                    </span>
                    <span className="text-neutral-400 tabular-nums">
                      RunPod ${gpu.runpodHourlyUsd.toFixed(2)}/hr
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-400 leading-snug">{gpu.recommendedFor}</p>
                  <div className="flex items-center justify-between pt-1 text-[10px] font-mono">
                    <span className={selected ? 'text-emerald-400' : 'text-neutral-500'}>
                      {selected ? '● ACTIVE RUNTIME' : 'Click to Provision'}
                    </span>
                    <span className={colabSaves >= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                      {colabSaves >= 0
                        ? `Saves $${colabSaves.toFixed(2)}/hr vs RunPod`
                        : 'Included in Gemini CU pool'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Gemini Plan & Compute Unit Allowance */}
        <div className="xl:col-span-5 glass-panel border-white/10 p-5 space-y-3.5">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#d4af37]" />
              Gemini Subscription &amp; Compute Unit Pools
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Model your monthly Compute Unit allowance or $300 Google Cloud Developer Credits.
            </p>
          </div>
          <div className="space-y-2.5">
            {colabMcp.planSpecs.map((plan) => {
              const active = colabMcp.activePlan === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handlePlanSwitch(plan.id)}
                  className={`w-full text-left p-3 border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#d4af37]/70 bg-[#d4af37]/10'
                      : 'border-white/10 bg-[#080b10]/70 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{plan.name}</span>
                    <span className="font-mono text-xs text-[#d4af37] tabular-nums">
                      {plan.includedComputeUnits} CU
                    </span>
                  </div>
                  <div className="text-[11px] text-neutral-400 mt-1">{plan.bonusNote}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4 Signature Cloud GPU Workflow Pipelines (Video Demos 1-4) */}
      <div className="glass-panel border-white/10 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#a78bfa]" />
              4 Cloud GPU Workflows via Colab MCP (Offload from Local 8 GB Hardware)
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Dispatch any of the 4 walkthrough workflows to your active{' '}
              <span className="text-cyan-300 font-mono">{activeGpu.name}</span> runtime — every run
              is logged with a SHA-256 ledger receipt.
            </p>
          </div>
          <span className="font-mono text-[11px] text-neutral-400">
            Session Spent: {colabMcp.computeUnitsSpentSession.toFixed(3)} CU
          </span>
        </div>

        {/* Workflow Selector Tabs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {(
            [
              {
                id: 'monte-carlo',
                label: '1. Monte Carlo & Markets',
                sub: 'GPU Stochastic Backtest',
                icon: TrendingUp,
              },
              {
                id: 'ollama',
                label: '2. Self-Hosted Ollama',
                sub: 'Private LLM + Bifrost Mesh',
                icon: Server,
              },
              {
                id: 'comfyui',
                label: '3. ComfyUI AI Studio',
                sub: 'Open-Source Image Gen',
                icon: ImageIcon,
              },
              {
                id: 'blender-mcp',
                label: '4. Blender MCP 3D',
                sub: 'Cycles OptiX Cloud Render',
                icon: Box,
              },
            ] as const
          ).map((wf) => {
            const Icon = wf.icon;
            const active = activeWorkflow === wf.id;
            return (
              <button
                key={wf.id}
                type="button"
                onClick={() => setActiveWorkflow(wf.id)}
                className={`p-3 border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#06b6d4] bg-[#8b5cf6]/20 text-white'
                    : 'border-white/10 bg-[#080b10]/70 text-neutral-300 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Icon className="w-4 h-4 text-cyan-300 shrink-0" />
                  <span className="truncate">{wf.label}</span>
                </div>
                <div className="text-[11px] text-neutral-400 mt-1 truncate">{wf.sub}</div>
              </button>
            );
          })}
        </div>

        {/* Active Workflow Configurator */}
        <div key={activeWorkflow} className="bg-[#080b10]/85 border border-white/10 p-4 animate-tab-fade-enter">
          {activeWorkflow === 'monte-carlo' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="space-y-1.5 text-xs">
                  <span className="font-mono text-neutral-400 block">
                    SIMULATION PATHS ({mcPaths.toLocaleString()})
                  </span>
                  <select
                    value={mcPaths}
                    onChange={(e) => setMcPaths(Number(e.target.value))}
                    className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white font-mono"
                  >
                    <option value={100000}>100,000 Paths</option>
                    <option value={500000}>500,000 Paths</option>
                    <option value={1000000}>1,000,000 Paths</option>
                    <option value={2000000}>2,000,000 Paths</option>
                  </select>
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="font-mono text-neutral-400 block">
                    CONTRACT WIN EDGE ({Math.round(mcWinProb * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={0.45}
                    max={0.72}
                    step={0.01}
                    value={mcWinProb}
                    onChange={(e) => setMcWinProb(Number(e.target.value))}
                    className="w-full accent-[#06b6d4] mt-2"
                  />
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="font-mono text-neutral-400 block">BANKROLL (USD)</span>
                  <input
                    type="number"
                    min={500}
                    max={250000}
                    step={500}
                    value={mcBankroll}
                    onChange={(e) => setMcBankroll(Number(e.target.value) || 10000)}
                    className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white font-mono"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleRunWorkload('monte-carlo')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                style={{
                  backgroundImage: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                }}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                Run GPU Monte Carlo Simulation on {activeGpu.name}
              </button>
            </div>
          )}

          {activeWorkflow === 'ollama' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <label className="space-y-1.5 text-xs">
                  <span className="font-mono text-neutral-400 block">OPEN-WEIGHT MODEL</span>
                  <select
                    value={ollamaModel}
                    onChange={(e) => setOllamaModel(e.target.value)}
                    className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white font-mono"
                  >
                    <option value="qwen2.5-coder:32b">qwen2.5-coder:32b (18.4 GB VRAM)</option>
                    <option value="deepseek-r1:32b">deepseek-r1:32b (19.2 GB VRAM)</option>
                    <option value="gemma3:27b">gemma3:27b (17.5 GB VRAM)</option>
                    <option value="llama3.3:70b-q4">llama3.3:70b-q4 (A100/H100 34 GB VRAM)</option>
                    <option value="llama3.1:8b">llama3.1:8b (T4 Fast · 6.2 GB VRAM)</option>
                  </select>
                </label>
                <div className="text-xs font-mono text-neutral-400 bg-[#0d1219] border border-white/10 px-3 py-2">
                  Tunnel: <span className="text-cyan-300">{colabMcp.session.tunnelUrl}:11434</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleRunWorkload('ollama')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundImage: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                  }}
                >
                  <Server className="w-3.5 h-3.5" />
                  Launch Ollama Model on {activeGpu.name}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleRegisterOllamaBifrost()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer disabled:opacity-50"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  {colabMcp.session.ollamaRegisteredInBifrost
                    ? 'Synced to Bifrost Bridge ✓'
                    : 'Register Ollama in Bifrost Mesh'}
                </button>
              </div>
            </div>
          )}

          {activeWorkflow === 'comfyui' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="space-y-1.5 text-xs">
                  <span className="font-mono text-neutral-400 block">COMFYUI PIPELINE GRAPH</span>
                  <select
                    value={comfyWorkflow}
                    onChange={(e) => setComfyWorkflow(e.target.value)}
                    className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white font-mono"
                  >
                    <option value="Flux.1 Dev · Knight Armor Concept Studio">
                      Flux.1 Dev · Knight Armor Concept Studio
                    </option>
                    <option value="SDXL Lightning · Portfolio Hero Covers">
                      SDXL Lightning · Portfolio Hero Covers
                    </option>
                    <option value="ControlNet Depth + LoRA · Brand Identity Pack">
                      ControlNet Depth + LoRA · Brand Identity Pack
                    </option>
                  </select>
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="font-mono text-neutral-400 block">SAMPLING STEPS ({comfySteps})</span>
                  <input
                    type="range"
                    min={12}
                    max={45}
                    value={comfySteps}
                    onChange={(e) => setComfySteps(Number(e.target.value))}
                    className="w-full accent-[#8b5cf6] mt-2"
                  />
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="font-mono text-neutral-400 block">BATCH SIZE</span>
                  <select
                    value={comfyBatch}
                    onChange={(e) => setComfyBatch(Number(e.target.value))}
                    className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white font-mono"
                  >
                    <option value={1}>1 Image (1024px)</option>
                    <option value={4}>4 Images (1024px)</option>
                    <option value={8}>8 Images (1024px)</option>
                  </select>
                </label>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleRunWorkload('comfyui')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                style={{
                  backgroundImage: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                }}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Dispatch ComfyUI Graph on {activeGpu.name}
              </button>
            </div>
          )}

          {activeWorkflow === 'blender-mcp' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <label className="space-y-1.5 text-xs md:col-span-2">
                  <span className="font-mono text-neutral-400 block">BLENDER MCP SCENE</span>
                  <select
                    value={blenderScene}
                    onChange={(e) => setBlenderScene(e.target.value)}
                    className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white font-mono"
                  >
                    <option value="Forged 3D Avatar Knight Turntable">
                      Forged 3D Avatar Knight Turntable
                    </option>
                    <option value="Holographic Crystal Cube Portfolio Intro">
                      Holographic Crystal Cube Portfolio Intro
                    </option>
                    <option value="Obsidian Spire Citadel Flythrough">
                      Obsidian Spire Citadel Flythrough
                    </option>
                  </select>
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="font-mono text-neutral-400 block">RESOLUTION</span>
                  <select
                    value={blenderRes}
                    onChange={(e) => setBlenderRes(e.target.value as '1080p' | '4K')}
                    className="w-full bg-[#0d1219] border border-white/15 px-3 py-2 text-xs text-white font-mono"
                  >
                    <option value="1080p">1080p Full HD</option>
                    <option value="4K">4K Ultra HD</option>
                  </select>
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="font-mono text-neutral-400 block">FRAMES / SAMPLES</span>
                  <div className="flex gap-2">
                    <select
                      value={blenderFrames}
                      onChange={(e) => setBlenderFrames(Number(e.target.value))}
                      className="w-1/2 bg-[#0d1219] border border-white/15 px-2 py-2 text-xs text-white font-mono"
                    >
                      <option value={1}>1f Still</option>
                      <option value={24}>24f</option>
                      <option value={120}>120f Anim</option>
                    </select>
                    <select
                      value={blenderSamples}
                      onChange={(e) => setBlenderSamples(Number(e.target.value))}
                      className="w-1/2 bg-[#0d1219] border border-white/15 px-2 py-2 text-xs text-white font-mono"
                    >
                      <option value={128}>128 spp</option>
                      <option value={256}>256 spp</option>
                      <option value={512}>512 spp</option>
                    </select>
                  </div>
                </label>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleRunWorkload('blender-mcp')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                style={{
                  backgroundImage: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                }}
              >
                <Box className="w-3.5 h-3.5" />
                Render Cycles OptiX via Blender MCP on {activeGpu.name}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Official Colab MCP Setup Generator + Recent GPU Runs */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Official MCP Setup Config */}
        <div className="xl:col-span-6 glass-panel border-white/10 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Official Google Colab MCP Setup (`uvx`)
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Choose your AI agent to generate its exact{' '}
                <span className="font-mono text-cyan-300">mcp.json</span> &amp; GPU offload rules.
              </p>
            </div>
            <span className="font-mono text-[10px] text-emerald-400">
              {colabMcp.session.mcpProtocol}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {AGENT_CLIENTS.map((client) => {
              const active = colabMcp.session.connectedClient === client.id;
              return (
                <button
                  key={client.id}
                  type="button"
                  onClick={() =>
                    void handleSessionAction('configure', { connectedClient: client.id })
                  }
                  className={`px-2.5 py-1.5 text-[11px] font-mono border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#06b6d4] bg-[#8b5cf6]/20 text-white'
                      : 'border-white/10 bg-[#080b10]/60 text-neutral-400 hover:text-white'
                  }`}
                >
                  {client.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
              <span>1. Install `uv` &amp; add to {activeClientMeta.configPath}</span>
              <button
                type="button"
                onClick={() => void copyText('mcp-json', mcpJsonSnippet)}
                className="inline-flex items-center gap-1 text-cyan-300 hover:text-white cursor-pointer"
              >
                {copiedId === 'mcp-json' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy JSON
                  </>
                )}
              </button>
            </div>
            <pre className="bg-[#05070b] border border-white/10 p-3 text-[11px] font-mono text-cyan-200 overflow-x-auto leading-relaxed">
              {mcpJsonSnippet}
            </pre>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-neutral-400">
              <span>2. Agent GPU Offload Rule ({activeClientMeta.rulesFile})</span>
              <button
                type="button"
                onClick={() => void copyText('agent-rules', agentRulesSnippet)}
                className="inline-flex items-center gap-1 text-[#d4af37] hover:text-white cursor-pointer"
              >
                {copiedId === 'agent-rules' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy Policy
                  </>
                )}
              </button>
            </div>
            <pre className="bg-[#05070b] border border-white/10 p-3 text-[11px] font-mono text-neutral-300 whitespace-pre-wrap leading-relaxed">
              {agentRulesSnippet}
            </pre>
          </div>
        </div>

        {/* Receipt-Verified GPU Workload History */}
        <div className="xl:col-span-6 glass-panel border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Cloud GPU Execution History &amp; Speedup Telemetry
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Every Colab MCP dispatch is tracked against local 8 GB CPU baseline and SHA-256
                sealed.
              </p>
            </div>
            <span className="font-mono text-xs text-neutral-400 tabular-nums">
              {colabMcp.workloadHistory.length} Runs
            </span>
          </div>

          <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
            {colabMcp.workloadHistory.map((run) => (
              <div
                key={run.id}
                className="bg-[#080b10]/85 border border-white/10 p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{run.title}</span>
                    </div>
                    <div className="text-[11px] font-mono text-neutral-400">
                      GPU: {run.gpuTier.toUpperCase()} · {run.durationSec}s vs{' '}
                      {run.estimatedLocalCpuTime}
                    </div>
                  </div>
                  <div className="text-right font-mono text-[11px]">
                    <div className="text-cyan-300 font-semibold">{run.speedupLabel}</div>
                    <div className="text-[#d4af37] tabular-nums">{run.computeUnitsSpent} CU</div>
                  </div>
                </div>

                <p className="text-xs text-neutral-300 leading-relaxed">{run.summary}</p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {run.metrics.map((m) => (
                    <div key={m.label} className="bg-[#0d1219] border border-white/8 px-2.5 py-1.5">
                      <div className="text-[10px] font-mono text-neutral-500 uppercase truncate">
                        {m.label}
                      </div>
                      <div className="text-xs font-mono text-white tabular-nums truncate">
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>

                {run.receiptHash && (
                  <div className="text-[10px] font-mono text-neutral-500 flex items-center justify-between pt-1 border-t border-white/5">
                    <span>Receipt SHA-256: {run.receiptHash}</span>
                    <span>{new Date(run.startedAt).toLocaleTimeString()}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
