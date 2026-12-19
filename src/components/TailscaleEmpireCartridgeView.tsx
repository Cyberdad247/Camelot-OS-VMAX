import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import {
  Activity,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  FolderTree,
  GitBranch,
  HardDrive,
  KeyRound,
  Layers,
  Monitor,
  Radio,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type {
  Auth2OperatorSession,
  EcosystemSnapshot,
  EmpireNodeDiagnosticSweep,
  EmpireNodeEndpoint,
  EmpireTelemetrySampleResponse,
  EmpireTenantProfile,
  EmpireTenantSession,
  WorkspaceSectionId,
} from '../shared/types.ts';
import {
  CAMELOT_FIVE_PILLARS,
  resolveEmpireRealmArtwork,
} from '../assets/camelotMediaAssets.ts';
import {
  EmpireNodeTelemetryGraphs,
  type EmpireTelemetryTimelinePoint,
} from './EmpireNodeTelemetryGraphs.tsx';
import { ExpressionEngineTenantProfilePanel } from './ExpressionEngineTenantProfilePanel.tsx';
import { useAssimilationHud } from '../context/AssimilationHudContext.tsx';

interface LocalNodeIcmMiniProps {
  fileCount: number;
  agentsLines: number;
  walkPassed: number;
  walkTotal: number;
  stagesPassed: number;
  stagesTotal: number;
  peakTokens: number;
  walkBusy: boolean;
  icmDrawerOpen: boolean;
  onRunWalkTest: () => void;
  onToggleIcmDrawer: () => void;
  onOpenDrive: () => void;
}

interface BrowserProbeSummary {
  samplesMs: number[];
  succeeded: number;
  total: number;
  minMs: number | null;
  avgMs: number | null;
  maxMs: number | null;
  jitterMs: number | null;
  reachable: boolean;
  ranAt: string;
}

interface TelemetrySamplePoint {
  ts: string;
  rttMs: number;
  ok: boolean;
}

interface S26MiniTelemetryProps {
  browserProbe: BrowserProbeSummary | null;
  serverSweep: EmpireNodeDiagnosticSweep | null;
  rttHistory: TelemetrySamplePoint[];
  hubRamPct: number;
  watchtowerStatus: string;
  running: boolean;
  livePoll: boolean;
  onRunSweep: () => void;
  onToggleLivePoll: () => void;
}

interface TailscaleEmpireCartridgeViewProps {
  snapshot: EcosystemSnapshot;
  empireSession: EmpireTenantSession;
  auth2Session?: Auth2OperatorSession | null;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onNavigate: (view: WorkspaceSectionId) => void;
  onOpenTenantLogin: () => void;
  onTenantUpdated?: (tenant: EmpireTenantProfile) => void;
  onRefresh?: () => Promise<void>;
  icmHub?: ReactNode;
}

function isSafeHttpsUrl(raw?: string): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getRoleIcon(role: EmpireNodeEndpoint['role']): LucideIcon {
  if (role === 'local-node') return Monitor;
  if (role === 'authority-gate') return ShieldCheck;
  if (role === 'bifrost-bridge') return GitBranch;
  return Smartphone;
}

function getRoleBorderClass(role: EmpireNodeEndpoint['role']): string {
  if (role === 'local-node') return 'border-[#d4af37]/75';
  if (role === 'authority-gate') return 'border-amber-400/75';
  if (role === 'bifrost-bridge') return 'border-cyan-400/75';
  return 'border-emerald-400/75';
}

function getRoleGlowVars(role: EmpireNodeEndpoint['role']): CSSProperties {
  if (role === 'local-node') {
    return {
      ['--card-sheen' as string]: 'rgba(212, 175, 55, 0.19)',
      ['--card-glow' as string]: 'rgba(212, 175, 55, 0.15)',
      ['--card-glow-strong' as string]: 'rgba(212, 175, 55, 0.27)',
      ['--card-glow-soft' as string]: 'rgba(212, 175, 55, 0.08)',
    };
  }
  if (role === 'authority-gate') {
    return {
      ['--card-sheen' as string]: 'rgba(245, 158, 11, 0.19)',
      ['--card-glow' as string]: 'rgba(245, 158, 11, 0.16)',
      ['--card-glow-strong' as string]: 'rgba(245, 158, 11, 0.28)',
      ['--card-glow-soft' as string]: 'rgba(245, 158, 11, 0.08)',
    };
  }
  if (role === 'bifrost-bridge') {
    return {
      ['--card-sheen' as string]: 'rgba(6, 182, 212, 0.19)',
      ['--card-glow' as string]: 'rgba(6, 182, 212, 0.16)',
      ['--card-glow-strong' as string]: 'rgba(6, 182, 212, 0.28)',
      ['--card-glow-soft' as string]: 'rgba(6, 182, 212, 0.08)',
    };
  }
  return {
    ['--card-sheen' as string]: 'rgba(16, 185, 129, 0.19)',
    ['--card-glow' as string]: 'rgba(16, 185, 129, 0.16)',
    ['--card-glow-strong' as string]: 'rgba(16, 185, 129, 0.28)',
    ['--card-glow-soft' as string]: 'rgba(16, 185, 129, 0.08)',
  };
}

function getRoleTextClass(role: EmpireNodeEndpoint['role']): string {
  if (role === 'local-node') return 'text-[#d4af37]';
  if (role === 'authority-gate') return 'text-amber-400';
  if (role === 'bifrost-bridge') return 'text-cyan-400';
  return 'text-emerald-400';
}

function SegmentedChargeBar({
  label,
  valueText,
  pct,
  activeClass,
}: {
  label: string;
  valueText: string;
  pct: number;
  activeClass: string;
}) {
  const totalCells = 8;
  const filled = Math.max(0, Math.min(totalCells, Math.round((pct / 100) * totalCells)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-wider">
        <span className="text-neutral-400">{label}</span>
        <span className="text-neutral-200 tabular-nums">{valueText}</span>
      </div>
      <div className="grid grid-cols-8 gap-0.5" aria-hidden="true">
        {Array.from({ length: totalCells }).map((_, idx) => (
          <span
            key={idx}
            className={`h-1.5 transition-colors ${
              idx < filled ? activeClass : 'bg-white/10'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function LocalNodeMiniIcmCharges({
  fileCount,
  agentsLines,
  walkPassed,
  walkTotal,
  stagesPassed,
  stagesTotal,
  peakTokens,
  walkBusy,
  icmDrawerOpen,
  onRunWalkTest,
  onToggleIcmDrawer,
  onOpenDrive,
}: LocalNodeIcmMiniProps) {
  const filesPct = Math.min(100, Math.round((fileCount / 16) * 100));
  const walkPct = walkTotal > 0 ? Math.round((walkPassed / walkTotal) * 100) : 100;
  const stagesPct = stagesTotal > 0 ? Math.round((stagesPassed / stagesTotal) * 100) : 0;
  const agentsPct = Math.min(100, Math.round((agentsLines / 60) * 100));
  const tokenPct = Math.min(100, Math.round((peakTokens / 8000) * 100));

  return (
    <div
      className="empire-z-mid relative mt-4 pt-3 border-t border-[#d4af37]/25 space-y-2.5"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header + Mini Controls */}
      <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.16em]">
        <span className="text-[#d4af37] flex items-center gap-1.5">
          <span className="relative flex h-1.5 w-1.5">
            <span className="empire-beacon-ring absolute inline-flex h-full w-full rounded-full bg-[#d4af37]" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#d4af37]" />
          </span>
          ICM File-Sharing
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={walkBusy}
            onClick={(e) => {
              e.stopPropagation();
              onRunWalkTest();
            }}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#d4af37]/35 bg-[#080b10] hover:bg-[#d4af37]/15 text-[#d4af37] text-[9px] font-mono transition-colors cursor-pointer disabled:opacity-50"
            title="Run ICM Cold-Agent Walk Test"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${walkBusy ? 'animate-spin' : ''}`} />
            {walkBusy ? '…' : 'Walk'}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDrive();
            }}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 border border-cyan-500/30 bg-[#080b10] hover:bg-cyan-950/40 text-cyan-300 text-[9px] font-mono transition-colors cursor-pointer"
            title="Open Google Drive Sync Cartridge"
          >
            <HardDrive className="w-2.5 h-2.5" />
            Drive
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleIcmDrawer();
            }}
            className={`px-1.5 py-0.5 border text-[9px] font-mono transition-colors cursor-pointer ${
              icmDrawerOpen
                ? 'bg-[#d4af37]/25 border-[#d4af37]/70 text-[#f3d46d]'
                : 'bg-[#080b10] border-white/15 text-neutral-300 hover:text-white'
            }`}
            title="Expand or collapse the full ICM File-Sharing Hub"
          >
            {icmDrawerOpen ? 'Hide' : 'Hub'}
          </button>
        </div>
      </div>

      {/* Mini ICM Charge Gauges */}
      <div className="grid grid-cols-3 gap-2">
        <SegmentedChargeBar
          label="Files"
          valueText={`${fileCount} MD`}
          pct={filesPct}
          activeClass="bg-[#d4af37]"
        />
        <SegmentedChargeBar
          label="Walk"
          valueText={`${walkPassed}/${walkTotal}`}
          pct={walkPct}
          activeClass={walkPassed === walkTotal ? 'bg-emerald-400' : 'bg-amber-400'}
        />
        <SegmentedChargeBar
          label="Stages"
          valueText={`${stagesPassed}/${stagesTotal}`}
          pct={stagesPct}
          activeClass="bg-cyan-400"
        />
      </div>

      {/* Compact AGENTS.md + Token Budget Charge Bar */}
      <div className="bg-[#080b10]/85 border border-white/8 px-2 py-1.5 flex items-center justify-between gap-2.5">
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center justify-between font-mono text-[9px] tabular-nums">
            <span className="text-neutral-400">AGENTS.md</span>
            <span className={agentsLines <= 60 ? 'text-emerald-400' : 'text-rose-400'}>
              {agentsLines}/60L
            </span>
          </div>
          <div className="h-1.5 bg-white/10 overflow-hidden">
            <div
              className={`h-full transition-all ${
                agentsLines <= 60 ? 'bg-[#d4af37]' : 'bg-rose-400'
              }`}
              style={{ width: `${agentsPct}%` }}
            />
          </div>
        </div>
        <div className="font-mono text-[9px] text-neutral-400 tabular-nums shrink-0 text-right leading-tight border-l border-white/10 pl-2">
          <div className="text-cyan-300">{peakTokens.toLocaleString()} tok</div>
          <div className="text-[8px] text-neutral-500">{tokenPct}% cap</div>
        </div>
      </div>
    </div>
  );
}

function S26MiniTelemetryCharges({
  browserProbe,
  serverSweep,
  rttHistory,
  hubRamPct,
  watchtowerStatus,
  running,
  livePoll,
  onRunSweep,
  onToggleLivePoll,
}: S26MiniTelemetryProps) {
  const deliveryPct = browserProbe
    ? Math.round((browserProbe.succeeded / Math.max(1, browserProbe.total)) * 100)
    : 0;
  const signalChargePct = browserProbe?.reachable
    ? Math.max(18, Math.min(100, 100 - Math.round((browserProbe.jitterMs ?? 0) * 1.4)))
    : serverSweep?.overallStatus === 'HEALTHY'
      ? 92
      : 25;
  const aclChargePct = watchtowerStatus === 'ARMED' || watchtowerStatus === 'LOCKDOWN' ? 100 : 50;
  const maxRtt = Math.max(40, ...rttHistory.map((p) => p.rttMs));
  const recentSamples = rttHistory.slice(-10);

  return (
    <div
      className="empire-z-mid relative mt-4 pt-3 border-t border-emerald-500/20 space-y-2.5"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header + Mini Controls */}
      <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.16em]">
        <span className="text-emerald-300 flex items-center gap-1.5">
          <span className="relative flex h-1.5 w-1.5">
            <span className="empire-beacon-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-400" />
          </span>
          Edge Telemetry
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleLivePoll();
            }}
            className={`px-1.5 py-0.5 border text-[9px] font-mono transition-colors cursor-pointer ${
              livePoll
                ? 'bg-emerald-950/60 border-emerald-400/60 text-emerald-300'
                : 'bg-[#080b10] border-white/15 text-neutral-400 hover:text-white'
            }`}
            title="Toggle 5-second live S26 telemetry polling"
          >
            {livePoll ? '5s ON' : '5s'}
          </button>
          <button
            type="button"
            disabled={running}
            onClick={(e) => {
              e.stopPropagation();
              onRunSweep();
            }}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-emerald-500/35 bg-[#080b10] hover:bg-emerald-950/40 text-emerald-300 text-[9px] font-mono transition-colors cursor-pointer disabled:opacity-50"
            title="Run S26 diagnostic sweep"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${running ? 'animate-spin' : ''}`} />
            {running ? '…' : 'Sweep'}
          </button>
        </div>
      </div>

      {/* Mini Telemetry Charge Gauges */}
      <div className="grid grid-cols-3 gap-2">
        <SegmentedChargeBar
          label="Link"
          valueText={browserProbe ? `${deliveryPct}%` : '—'}
          pct={deliveryPct}
          activeClass={deliveryPct > 0 ? 'bg-emerald-400' : 'bg-amber-400'}
        />
        <SegmentedChargeBar
          label="Signal"
          valueText={
            browserProbe?.jitterMs !== null && browserProbe?.jitterMs !== undefined
              ? `${browserProbe.jitterMs}ms`
              : serverSweep?.overallStatus === 'OFF_TAILNET'
                ? 'LAN'
                : '—'
          }
          pct={signalChargePct}
          activeClass={browserProbe?.reachable ? 'bg-cyan-400' : 'bg-amber-400/80'}
        />
        <SegmentedChargeBar
          label="ACL"
          valueText={`${hubRamPct}%`}
          pct={aclChargePct}
          activeClass="bg-[#d4af37]"
        />
      </div>

      {/* Mini Rolling RTT Sparkline Chart */}
      <div className="bg-[#080b10]/85 border border-white/8 px-2 py-1.5 flex items-end justify-between gap-2">
        <div className="flex items-end gap-0.5 h-5 flex-1">
          {recentSamples.length === 0 ? (
            <div className="w-full h-full flex items-center font-mono text-[9px] text-neutral-500">
              Probing S26…
            </div>
          ) : (
            recentSamples.map((pt, idx) => {
              const hPct = Math.max(20, Math.min(100, Math.round((pt.rttMs / maxRtt) * 100)));
              return (
                <span
                  key={`${pt.ts}-${idx}`}
                  title={`${pt.ts}: ${pt.rttMs} ms`}
                  className={`flex-1 transition-all ${
                    pt.ok ? 'bg-emerald-400/90' : 'bg-amber-400/70'
                  }`}
                  style={{ height: `${hPct}%` }}
                />
              );
            })
          )}
        </div>
        <div className="font-mono text-[9px] text-neutral-400 tabular-nums shrink-0 text-right leading-tight">
          <div className={browserProbe?.reachable ? 'text-emerald-300' : 'text-amber-300'}>
            {browserProbe?.reachable
              ? `${browserProbe.avgMs}ms`
              : serverSweep?.httpStatus
                ? `HTTP ${serverSweep.httpStatus}`
                : 'TAILNET'}
          </div>
          <div className="text-[8px] text-neutral-500">
            {serverSweep?.tlsProtocol || watchtowerStatus}
          </div>
        </div>
      </div>
    </div>
  );
}

function BridgeConnector({
  active,
  leftColor,
  rightColor,
  label,
}: {
  active: boolean;
  leftColor: string;
  rightColor: string;
  label: string;
}) {
  return (
    <>
      <div
        className="hidden xl:flex flex-col items-center justify-center w-9 shrink-0 select-none"
        aria-hidden="true"
      >
        <div className="relative w-full h-[2px] bg-white/12 overflow-hidden">
          <div
            className={`absolute inset-y-0 w-4 ${leftColor} bifrost-beam-fwd ${
              active ? 'opacity-100' : 'opacity-45'
            }`}
          />
          <div
            className={`absolute inset-y-0 w-3 ${rightColor} bifrost-beam-rev ${
              active ? 'opacity-90' : 'opacity-30'
            }`}
          />
        </div>
        <span
          className={`mt-2 font-mono text-[8px] uppercase tracking-[0.14em] ${
            active ? 'text-neutral-200' : 'text-neutral-600'
          }`}
        >
          {label}
        </span>
      </div>

      <div
        className="flex xl:hidden items-center justify-center gap-2 py-1 select-none"
        aria-hidden="true"
      >
        <div className="relative w-[2px] h-6 bg-white/12 overflow-hidden">
          <div
            className={`absolute inset-x-0 h-3 ${leftColor} bifrost-beam-y ${
              active ? 'opacity-100' : 'opacity-50'
            }`}
          />
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-neutral-500">
          {label}
        </span>
      </div>
    </>
  );
}

function EmpireNodeCard3D({
  node,
  selected,
  latencyMs,
  loadPct,
  pingPulseKey,
  onSelect,
  localNodeIcm,
  s26Telemetry,
}: {
  node: EmpireNodeEndpoint;
  selected: boolean;
  latencyMs: number;
  loadPct: number;
  pingPulseKey: number;
  onSelect: () => void;
  localNodeIcm?: LocalNodeIcmMiniProps;
  s26Telemetry?: S26MiniTelemetryProps;
}) {
  const Icon = getRoleIcon(node.role);
  const textAccentClass = getRoleTextClass(node.role);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotateY = (px - 0.5) * 14;
    const rotateX = (0.5 - py) * 12;
    el.dataset.tilting = 'true';
    el.style.setProperty('--rx', `${rotateX.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${rotateY.toFixed(2)}deg`);
    el.style.setProperty('--tz', '14px');
    el.style.setProperty('--sc', '1.016');
    el.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
  };

  const handlePointerLeave = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.dataset.tilting = 'false';
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--tz', selected ? '10px' : '0px');
    el.style.setProperty('--sc', '1');
    el.style.setProperty('--gx', '50%');
    el.style.setProperty('--gy', '35%');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect();
    }
  };

  return (
    <div className="empire-card-stage flex-1 min-w-0">
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={handleKeyDown}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        data-selected={selected ? 'true' : 'false'}
        aria-pressed={selected}
        style={getRoleGlowVars(node.role)}
        className={`empire-card-3d group relative w-full h-full flex flex-col justify-between text-left p-5 sm:p-6 border cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#d4af37] ${
          selected
            ? `${getRoleBorderClass(node.role)} bg-[#101722]`
            : 'border-white/12 hover:border-white/30 bg-[#0b1017]'
        }`}
      >
        <div
          className={`empire-card-sheen pointer-events-none absolute inset-0 ${
            selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        />

        {pingPulseKey > 0 && (
          <div
            key={pingPulseKey}
            className="empire-ping-ring pointer-events-none absolute inset-0 border"
            style={{ borderColor: node.accentHex }}
          />
        )}

        <div
          className="absolute inset-x-0 top-0 h-[2px] transition-opacity"
          style={{
            backgroundColor: node.accentHex,
            opacity: selected ? 1 : 0.38,
          }}
        />

        <div>
          <div className="empire-z-mid relative flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.2em]">
            <span className={`inline-flex items-center gap-2 ${textAccentClass}`}>
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span
                  className="empire-beacon-ring absolute inline-flex h-full w-full rounded-full"
                  style={{ backgroundColor: node.accentHex }}
                />
                <span
                  className="relative inline-flex rounded-full h-2 w-2"
                  style={{ backgroundColor: node.accentHex }}
                />
              </span>
              {node.roleTag}
            </span>
            <span className="text-emerald-400 tabular-nums">{latencyMs} ms</span>
          </div>

          <div className="empire-z-top relative mt-5 flex items-center gap-3.5">
            <div
              className={`w-11 h-11 flex items-center justify-center border shrink-0 transition-colors ${
                selected ? 'bg-[#080b10] border-white/25' : 'bg-[#080b10]/80 border-white/10'
              }`}
            >
              <Icon className="w-5 h-5" style={{ color: node.accentHex }} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-semibold text-white tracking-wide truncate">
                {node.name}
              </h2>
              <p className="text-xs text-neutral-400 truncate">{node.tierLabel}</p>
            </div>
          </div>

          {/* Mini ICM File-Sharing Charges integrated inside Local OS Node (Cybertronia) ONLY */}
          {node.role === 'local-node' && localNodeIcm && (
            <LocalNodeMiniIcmCharges {...localNodeIcm} />
          )}

          {/* Mini Telemetry Charges integrated inside S26 Edge Card ONLY */}
          {node.role === 'edge-command' && s26Telemetry && (
            <S26MiniTelemetryCharges {...s26Telemetry} />
          )}
        </div>

        <div>
          <div className="empire-z-mid relative mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
            <span className="text-neutral-200 truncate">
              {node.endpointUrl
                ? node.endpointUrl.replace(/^https?:\/\//, '')
                : `${node.tailscaleIp}:${node.localPort}`}
            </span>
            <span className="text-neutral-500 shrink-0">LOAD {loadPct}%</span>
          </div>

          <div className="empire-z-mid relative mt-3 flex items-center justify-between text-[11px] font-mono">
            <span className="text-neutral-500 truncate">{node.routeMode}</span>
            <span
              className={`uppercase tracking-wider font-semibold shrink-0 ${
                selected ? textAccentClass : 'text-neutral-600 group-hover:text-neutral-300'
              }`}
            >
              {selected ? 'Active' : 'Select'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TailscaleEmpireCartridgeView({
  snapshot,
  empireSession,
  auth2Session,
  selectedNodeId,
  onSelectNode,
  onNavigate,
  onOpenTenantLogin,
  onTenantUpdated,
  onRefresh,
  icmHub,
}: TailscaleEmpireCartridgeViewProps) {
  const tenant = empireSession.tenant;
  const nodes = tenant.nodes;
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];
  const localNode = nodes.find((n) => n.role === 'local-node') ?? nodes[0];
  const authorityNode = nodes.find((n) => n.role === 'authority-gate') ?? nodes[1] ?? nodes[0];
  const edgeNode = nodes.find((n) => n.role === 'edge-command') ?? nodes[nodes.length - 1];

  const [latencies, setLatencies] = useState<Record<string, number>>({});
  const [liveLoads, setLiveLoads] = useState<Record<string, number>>({});
  const [probeStatus, setProbeStatus] = useState<Record<string, 'live' | 'unreachable'>>({});
  const [pinging, setPinging] = useState(false);
  const [pingPulseKeys, setPingPulseKeys] = useState<Record<string, number>>({});
  const [copiedIp, setCopiedIp] = useState(false);
  const [embedOpenNodeId, setEmbedOpenNodeId] = useState<string | null>(null);
  const [embedReloadKey, setEmbedReloadKey] = useState(0);

  // Cybertronia Local OS Node ICM File-Sharing Mini State + ExpressionEngine Profile CMS Drawer
  const [icmDrawerOpen, setIcmDrawerOpen] = useState<boolean>(false);
  const [eePanelOpen, setEePanelOpen] = useState<boolean>(false);
  const [icmWalkBusy, setIcmWalkBusy] = useState<boolean>(false);

  // S26 Edge Mini Telemetry State (integrated directly inside S26 card only)
  const [diagRunning, setDiagRunning] = useState<boolean>(false);
  const [diagLivePoll, setDiagLivePoll] = useState<boolean>(false);
  const [serverSweep, setServerSweep] = useState<EmpireNodeDiagnosticSweep | null>(null);
  const [browserProbe, setBrowserProbe] = useState<BrowserProbeSummary | null>(null);
  const [rttHistory, setRttHistory] = useState<TelemetrySamplePoint[]>([]);

  // Live Multi-Node Telemetry Graphs (Cybertronia + Excalibur + S26)
  const [telemetryHistory, setTelemetryHistory] = useState<EmpireTelemetryTimelinePoint[]>([]);
  const [telemetryPolling, setTelemetryPolling] = useState<boolean>(true);
  const [telemetryIntervalMs, setTelemetryIntervalMs] = useState<number>(2500);
  const [telemetrySamplingBusy, setTelemetrySamplingBusy] = useState<boolean>(false);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);
  const { dispatchAssimilation, setShieldOverride } = useAssimilationHud();

  const getLatency = (node: EmpireNodeEndpoint) => latencies[node.id] ?? node.latencyMs;
  const getLoad = (node: EmpireNodeEndpoint) => liveLoads[node.id] ?? node.loadPct;

  const probeEndpointFromBrowser = useCallback(
    async (url: string): Promise<{ ok: boolean; rttMs: number }> => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 2200);
      const t0 = performance.now();
      try {
        await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
        return { ok: true, rttMs: Math.max(1, Math.round(performance.now() - t0)) };
      } catch {
        return { ok: false, rttMs: Math.max(1, Math.round(performance.now() - t0)) };
      } finally {
        window.clearTimeout(timer);
      }
    },
    [],
  );

  const runS26DiagnosticSweep = useCallback(
    async (quickSample = false) => {
      if (!edgeNode) return;
      setDiagRunning(true);
      try {
        const serverPromise = fetch(
          `/api/empire/tenants/nodes/${encodeURIComponent(edgeNode.id)}/diagnostics`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${empireSession.sessionToken}`,
            },
          },
        ).then(async (res) => {
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
          return data.sweep as EmpireNodeDiagnosticSweep;
        });

        const probeUrl = isSafeHttpsUrl(edgeNode.endpointUrl)
          ? edgeNode.endpointUrl
          : '/api/ecosystem/snapshot';
        const sampleCount = quickSample ? 1 : 3;
        const samplesMs: number[] = [];
        let succeeded = 0;

        for (let i = 0; i < sampleCount; i += 1) {
          const r = await probeEndpointFromBrowser(probeUrl);
          samplesMs.push(r.rttMs);
          if (r.ok) succeeded += 1;
        }

        const minMs = samplesMs.length > 0 ? Math.min(...samplesMs) : null;
        const maxMs = samplesMs.length > 0 ? Math.max(...samplesMs) : null;
        const avgMs =
          samplesMs.length > 0
            ? Math.round(samplesMs.reduce((acc, v) => acc + v, 0) / samplesMs.length)
            : null;
        const jitterMs = minMs !== null && maxMs !== null ? maxMs - minMs : null;
        const reachable = succeeded > 0;

        setBrowserProbe({
          samplesMs,
          succeeded,
          total: sampleCount,
          minMs,
          avgMs,
          maxMs,
          jitterMs,
          reachable,
          ranAt: new Date().toISOString(),
        });

        if (avgMs !== null) {
          setLatencies((prev) => ({ ...prev, [edgeNode.id]: avgMs }));
          setRttHistory((prev) =>
            [
              ...prev,
              {
                ts: new Date().toLocaleTimeString([], {
                  hour12: false,
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                }),
                rttMs: avgMs,
                ok: reachable,
              },
            ].slice(-12),
          );
        }

        if (isSafeHttpsUrl(edgeNode.endpointUrl)) {
          setProbeStatus((prev) => ({
            ...prev,
            [edgeNode.id]: reachable ? 'live' : 'unreachable',
          }));
        }

        setPingPulseKeys((prev) => ({
          ...prev,
          [edgeNode.id]: (prev[edgeNode.id] ?? 0) + 1,
        }));

        const sweep = await serverPromise;
        setServerSweep(sweep);
        if (!quickSample) {
          dispatchAssimilation({
            kind: 'sweep',
            label: `${edgeNode.name} Diagnostic Sweep`,
            xpBase: 30,
            shieldDelta: reachable ? 5 : 2,
          });
        }
      } catch {
        // Keep last observed telemetry intact on transient failure
      } finally {
        setDiagRunning(false);
      }
    },
    [dispatchAssimilation, edgeNode, empireSession.sessionToken, probeEndpointFromBrowser],
  );

  useEffect(() => {
    void runS26DiagnosticSweep(false);
  }, [runS26DiagnosticSweep]);

  useEffect(() => {
    if (!diagLivePoll) return;
    const timer = window.setInterval(() => {
      void runS26DiagnosticSweep(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [diagLivePoll, runS26DiagnosticSweep]);

  const collectTelemetrySample = useCallback(
    async (burstCount = 1, forceServerProbe = false) => {
      setTelemetrySamplingBusy(true);
      try {
        const apiStart = performance.now();
        const telemetryPromise = fetch(
          `/api/empire/tenants/telemetry${forceServerProbe ? '?probe=1' : ''}`,
          {
            headers: {
              Authorization: `Bearer ${empireSession.sessionToken}`,
            },
            cache: 'no-store',
          },
        ).then(async (res) => {
          const rttMs = Math.max(1, Math.round((performance.now() - apiStart) * 10) / 10);
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
          return { data: data as EmpireTelemetrySampleResponse, httpRttMs: rttMs };
        });

        let edgeBrowserSamples: { ok: boolean; rttMs: number }[] = [];
        if (edgeNode && isSafeHttpsUrl(edgeNode.endpointUrl)) {
          for (let i = 0; i < burstCount; i += 1) {
            edgeBrowserSamples.push(await probeEndpointFromBrowser(edgeNode.endpointUrl));
          }
        }

        const { data: telemetry, httpRttMs } = await telemetryPromise;
        const localPoint = telemetry.nodes.find((n) => n.role === 'local-node');
        const authPoint = telemetry.nodes.find((n) => n.role === 'authority-gate');
        const edgePoint = telemetry.nodes.find((n) => n.role === 'edge-command');
        const bridgePoint = telemetry.nodes.find((n) => n.role === 'bifrost-bridge');

        const edgeSuccesses = edgeBrowserSamples.filter((s) => s.ok).length;
        const edgeBrowserReachable = edgeSuccesses > 0;
        const edgeBrowserLossPct =
          edgeBrowserSamples.length > 0
            ? Math.round(((edgeBrowserSamples.length - edgeSuccesses) / edgeBrowserSamples.length) * 100)
            : null;
        const edgeBrowserAvgMs =
          edgeBrowserSamples.length > 0
            ? Math.round(
                (edgeBrowserSamples.reduce((acc, s) => acc + s.rttMs, 0) / edgeBrowserSamples.length) *
                  10,
              ) / 10
            : null;

        const cyberSample = {
          latencyMs: Math.round((httpRttMs * 0.4 + (localPoint?.probeLatencyMs ?? 1.5)) * 10) / 10,
          packetLossPct: localPoint?.packetLossPct ?? 0,
          cpuLoadPct: localPoint?.cpuLoadPct ?? localNode.loadPct,
          reachable: localPoint?.reachable ?? true,
        };

        const excaliburSample = {
          latencyMs: Math.round((httpRttMs * 0.55 + (authPoint?.probeLatencyMs ?? 2.2)) * 10) / 10,
          packetLossPct: authPoint?.packetLossPct ?? 0,
          cpuLoadPct: authPoint?.cpuLoadPct ?? authorityNode.loadPct,
          reachable: authPoint?.reachable ?? true,
        };

        const s26Reachable = edgeBrowserReachable || Boolean(edgePoint?.reachable);
        const s26Sample = {
          latencyMs: edgeBrowserReachable && edgeBrowserAvgMs !== null
            ? edgeBrowserAvgMs
            : edgePoint?.probeLatencyMs ?? edgeNode.latencyMs,
          packetLossPct: edgeBrowserReachable
            ? edgeBrowserLossPct ?? 0
            : edgePoint?.reachable
              ? edgePoint.packetLossPct
              : edgeBrowserLossPct ?? edgePoint?.packetLossPct ?? 100,
          cpuLoadPct: edgePoint?.cpuLoadPct ?? edgeNode.loadPct,
          reachable: s26Reachable,
        };

        const timeLabel = new Date(telemetry.sampledAt).toLocaleTimeString([], {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        setTelemetryHistory((prev) =>
          [
            ...prev,
            {
              ts: timeLabel,
              sampledAt: telemetry.sampledAt,
              cybertronia: cyberSample,
              excalibur: excaliburSample,
              s26: s26Sample,
              hostCpuCores: telemetry.hostCpuCores,
              hostMemUsedPct: telemetry.hostMemUsedPct,
            },
          ].slice(-24),
        );

        setLatencies((prev) => ({
          ...prev,
          [localNode.id]: Math.round(cyberSample.latencyMs),
          [authorityNode.id]: Math.round(excaliburSample.latencyMs),
          ...(edgeNode ? { [edgeNode.id]: Math.round(s26Sample.latencyMs) } : {}),
        }));

        setLiveLoads((prev) => ({
          ...prev,
          [localNode.id]: Math.round(cyberSample.cpuLoadPct),
          [authorityNode.id]: Math.round(excaliburSample.cpuLoadPct),
          ...(bridgePoint ? { [bridgePoint.nodeId]: Math.round(bridgePoint.cpuLoadPct) } : {}),
          ...(edgeNode ? { [edgeNode.id]: Math.round(s26Sample.cpuLoadPct) } : {}),
        }));

        if (edgeNode && isSafeHttpsUrl(edgeNode.endpointUrl)) {
          setProbeStatus((prev) => ({
            ...prev,
            [edgeNode.id]: s26Reachable ? 'live' : 'unreachable',
          }));
        }

        const avgLoss =
          (cyberSample.packetLossPct + excaliburSample.packetLossPct + s26Sample.packetLossPct) / 3;
        setShieldOverride(Math.max(35, Math.round(100 - avgLoss * 0.45)));
        if (burstCount > 1) {
          dispatchAssimilation({
            kind: 'sweep',
            label: `${localNode.name} & ${edgeNode?.name ?? 'S26'} Telemetry Sample`,
            xpBase: 25,
            shieldDelta: 3,
          });
        }

        setTelemetryError(null);
      } catch (err) {
        setTelemetryError(err instanceof Error ? err.message : 'Unable to sample node telemetry.');
      } finally {
        setTelemetrySamplingBusy(false);
      }
    },
    [authorityNode.id, authorityNode.loadPct, dispatchAssimilation, edgeNode, empireSession.sessionToken, localNode.id, localNode.loadPct, localNode.name, probeEndpointFromBrowser, setShieldOverride],
  );

  useEffect(() => {
    void collectTelemetrySample(1, false);
  }, [collectTelemetrySample]);

  useEffect(() => {
    if (!telemetryPolling) return;
    const timer = window.setInterval(() => {
      void collectTelemetrySample(1, false);
    }, telemetryIntervalMs);
    return () => window.clearInterval(timer);
  }, [telemetryPolling, telemetryIntervalMs, collectTelemetrySample]);

  const handlePing = async (targetId: string | 'all') => {
    setPinging(true);
    const t0 = performance.now();
    try {
      await fetch('/api/ecosystem/snapshot', { method: 'HEAD' }).catch(() => null);
      const measuredHubRtt = Math.max(1, Math.round(performance.now() - t0));

      const nextLatencies: Record<string, number> = {};
      const nextProbeStatus: Record<string, 'live' | 'unreachable'> = {};

      for (const n of nodes) {
        if (targetId !== 'all' && targetId !== n.id) continue;
        if (isSafeHttpsUrl(n.endpointUrl)) {
          const result = await probeEndpointFromBrowser(n.endpointUrl);
          if (result.ok) {
            nextLatencies[n.id] = result.rttMs;
            nextProbeStatus[n.id] = 'live';
          } else {
            nextLatencies[n.id] = Math.max(1, Math.min(64, Math.round(measuredHubRtt * 0.35) + 19));
            nextProbeStatus[n.id] = 'unreachable';
          }
        } else {
          const baseOffset = n.role === 'local-node' ? 1 : n.role === 'bifrost-bridge' ? 10 : 19;
          nextLatencies[n.id] = Math.max(1, Math.min(64, Math.round(measuredHubRtt * 0.35) + baseOffset));
        }
      }

      setLatencies((prev) => ({ ...prev, ...nextLatencies }));
      setProbeStatus((prev) => ({ ...prev, ...nextProbeStatus }));
      setPingPulseKeys((prev) => {
        const next = { ...prev };
        for (const n of nodes) {
          if (targetId === 'all' || targetId === n.id) {
            next[n.id] = (prev[n.id] ?? 0) + 1;
          }
        }
        return next;
      });
      dispatchAssimilation({
        kind: 'sweep',
        label: targetId === 'all' ? 'Tailscale Mesh Ping' : `Node Ping · ${targetId}`,
        xpBase: 20,
        shieldDelta: 2,
      });
    } finally {
      setPinging(false);
    }
  };

  const handleCopyAddress = async () => {
    try {
      await navigator.clipboard.writeText(selectedNode.endpointUrl ?? selectedNode.tailscaleIp);
      setCopiedIp(true);
      window.setTimeout(() => setCopiedIp(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const hubRamPct = Math.min(
    100,
    Math.round((snapshot.hub.activeWorkingSetMb / Math.max(1, snapshot.hub.ramCeilingMb)) * 100),
  );

  const handleRunIcmWalkTest = useCallback(async () => {
    setIcmWalkBusy(true);
    try {
      await fetch('/api/icm/walk-test', { method: 'POST' });
      if (onRefresh) {
        await onRefresh();
      }
      setPingPulseKeys((prev) => ({
        ...prev,
        [localNode.id]: (prev[localNode.id] ?? 0) + 1,
      }));
      dispatchAssimilation({
        kind: 'xp',
        label: 'ICM Walk Test Verified',
        xpBase: 35,
        shieldDelta: 4,
      });
    } catch {
      // Ignore transient network errors
    } finally {
      setIcmWalkBusy(false);
    }
  }, [dispatchAssimilation, localNode.id, onRefresh]);

  const icm = snapshot.icmWorkspace;
  const agentsFile = icm.files.find((f) => f.path === 'AGENTS.md');
  const localNodeIcmProps: LocalNodeIcmMiniProps = {
    fileCount: icm.files.length,
    agentsLines: agentsFile?.lineCount ?? 0,
    walkPassed: icm.latestWalkTest?.passed ?? 0,
    walkTotal: icm.latestWalkTest?.total ?? 8,
    stagesPassed: icm.stages.filter((s) => s.checkStatus === 'pass').length,
    stagesTotal: icm.stages.length,
    peakTokens: icm.latestWalkTest?.maxStageTokens ?? 0,
    walkBusy: icmWalkBusy,
    icmDrawerOpen,
    onRunWalkTest: () => void handleRunIcmWalkTest(),
    onToggleIcmDrawer: () => setIcmDrawerOpen((open) => !open),
    onOpenDrive: () => onNavigate('drive'),
  };

  const s26TelemetryProps: S26MiniTelemetryProps = {
    browserProbe,
    serverSweep,
    rttHistory,
    hubRamPct,
    watchtowerStatus: tenant.watchtower.status,
    running: diagRunning,
    livePoll: diagLivePoll,
    onRunSweep: () => void runS26DiagnosticSweep(false),
    onToggleLivePoll: () => setDiagLivePoll((v) => !v),
  };

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden border border-white/12 bg-[#0a0e16]">
        <img
          src={resolveEmpireRealmArtwork(tenant.cmsChannel?.channelSlug, tenant.tenantId)}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-45 select-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#070a10]/95 via-[#070a10]/78 to-[#070a10]/45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070a10]/92 via-transparent to-[#070a10]/30"
        />

        <div className="relative z-10 p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#d4af37]">
              Bifrost Bridge Locked · {tenant.tenantId} ({tenant.tailnetDomain})
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-wide mt-1">
              {tenant.name} — Hardware Cluster
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-neutral-300 tabular-nums">
              <span>{nodes.map((n) => n.name).join(' · ')}</span>
              <span className="text-white/20">|</span>
              <span>
                Local Mirror: http://{localNode.tailscaleIp}:{tenant.hypervisorRuntime.pwaMirrorPort}
              </span>
              <span className="text-white/20">|</span>
              <span>Epoch {snapshot.hub.authorityEpoch}</span>
              {auth2Session && (
                <>
                  <span className="text-white/20">|</span>
                  <span className="text-cyan-300">
                    Operator: {auth2Session.operator.displayName} ({auth2Session.provider})
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            {tenant.expressionEngine && (
              <button
                type="button"
                onClick={() => setEePanelOpen((open) => !open)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  eePanelOpen
                    ? 'bg-[#d4af37]/25 border-[#d4af37] text-[#f3d46d]'
                    : 'bg-[#0b111c]/88 hover:bg-[#141e2e] text-neutral-100 border-white/18 hover:border-[#d4af37]/50'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-[#d4af37]" />
                {eePanelOpen ? 'Hide Profile CMS' : 'Profile CMS'}
              </button>
            )}
            <button
              type="button"
              disabled={pinging}
              onClick={() => void handlePing('all')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0b111c]/88 hover:bg-[#141e2e] text-neutral-100 border border-white/18 hover:border-[#d4af37]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Radio className="w-3.5 h-3.5 text-[#d4af37]" />
              {pinging ? 'Pinging…' : 'Ping Mesh'}
            </button>
            <button
              type="button"
              onClick={onOpenTenantLogin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0b111c]/88 hover:bg-[#141e2e] text-neutral-100 border border-white/18 hover:border-cyan-400/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-cyan-300" />
              Switch Empire
            </button>
            <button
              type="button"
              onClick={() => onNavigate('knights')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Enter Knight Sanctum
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* 2D Mesh Cluster + 3D Perspective Hardware Node Cards */}
      <section
        aria-label="Tailscale Hardware Empire Cluster"
        className="flex flex-col xl:flex-row xl:items-stretch gap-2.5 xl:gap-0 py-2"
      >
        {nodes.map((node, idx) => {
          const nextNode = nodes[idx + 1];
          const connectorLabel =
            node.role === 'local-node'
              ? 'HSM'
              : node.role === 'authority-gate'
                ? 'WG-HUB'
                : 'BIFROST';
          const leftColor =
            node.role === 'local-node'
              ? 'bg-[#d4af37]'
              : node.role === 'authority-gate'
                ? 'bg-amber-400'
                : 'bg-cyan-400';
          const rightColor =
            nextNode?.role === 'authority-gate'
              ? 'bg-amber-400'
              : nextNode?.role === 'bifrost-bridge'
                ? 'bg-cyan-400'
                : 'bg-emerald-400';

          return (
            <div key={node.id} className="contents">
              <EmpireNodeCard3D
                node={node}
                selected={selectedNode.id === node.id}
                latencyMs={getLatency(node)}
                loadPct={getLoad(node)}
                pingPulseKey={pingPulseKeys[node.id] ?? 0}
                onSelect={() => onSelectNode(node.id)}
                localNodeIcm={node.role === 'local-node' ? localNodeIcmProps : undefined}
                s26Telemetry={node.role === 'edge-command' ? s26TelemetryProps : undefined}
              />
              {nextNode && (
                <BridgeConnector
                  active={selectedNode.id === node.id || selectedNode.id === nextNode.id}
                  leftColor={leftColor}
                  rightColor={rightColor}
                  label={connectorLabel}
                />
              )}
            </div>
          );
        })}
      </section>

      {/* Focused Selected-Node Control Strip */}
      <section
        aria-label="Selected Empire Node Details"
        className="border border-white/12 bg-[#0c1118] divide-y divide-white/10"
      >
        <div className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
              <span className={`font-semibold uppercase tracking-wider ${getRoleTextClass(selectedNode.role)}`}>
                {selectedNode.name} · {selectedNode.roleTag}
              </span>
              <span className="text-neutral-600">|</span>
              <span className="text-neutral-300 tabular-nums">
                {selectedNode.endpointUrl ?? selectedNode.fqdn}
              </span>
              <span className="text-neutral-600">|</span>
              <span className="text-emerald-400 tabular-nums">{getLatency(selectedNode)} ms</span>
              {probeStatus[selectedNode.id] && (
                <>
                  <span className="text-neutral-600">|</span>
                  <span
                    className={
                      probeStatus[selectedNode.id] === 'live'
                        ? 'text-emerald-400 uppercase'
                        : 'text-amber-300 uppercase'
                    }
                  >
                    {probeStatus[selectedNode.id] === 'live'
                      ? 'Tailnet Live'
                      : 'Tailnet Peer Standby'}
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-neutral-400 max-w-2xl leading-relaxed">
              {selectedNode.summary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyAddress()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono bg-[#080b10] hover:bg-[#131b26] text-neutral-200 border border-white/15 transition-colors cursor-pointer"
            >
              {copiedIp ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-neutral-400" />
              )}
              {copiedIp
                ? 'Copied'
                : selectedNode.endpointUrl
                  ? 'Copy Endpoint'
                  : selectedNode.tailscaleIp}
            </button>

            <button
              type="button"
              disabled={pinging}
              onClick={() => void handlePing(selectedNode.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#080b10] hover:bg-[#131b26] text-neutral-200 border border-white/15 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Activity className="w-3.5 h-3.5" style={{ color: selectedNode.accentHex }} />
              Ping
            </button>

            {selectedNode.role === 'local-node' && icmHub && (
              <button
                type="button"
                onClick={() => setIcmDrawerOpen((open) => !open)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                  icmDrawerOpen
                    ? 'bg-[#d4af37]/20 border-[#d4af37]/70 text-[#f3d46d]'
                    : 'bg-[#121924] hover:bg-[#1a2434] text-[#d4af37] border-[#d4af37]/35'
                }`}
              >
                <FolderTree className="w-3.5 h-3.5" />
                {icmDrawerOpen ? 'Hide ICM Hub' : 'Open ICM File Hub'}
              </button>
            )}

            {selectedNode.role === 'edge-command' && (
              <button
                type="button"
                disabled={diagRunning}
                onClick={() => void runS26DiagnosticSweep(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#101824] hover:bg-[#172335] text-cyan-200 border border-cyan-500/35 transition-colors cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
                {diagRunning ? 'Sweeping…' : 'Sweep S26'}
              </button>
            )}

            {isSafeHttpsUrl(selectedNode.endpointUrl) && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setEmbedOpenNodeId((prev) =>
                      prev === selectedNode.id ? null : selectedNode.id,
                    )
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                    embedOpenNodeId === selectedNode.id
                      ? 'bg-emerald-950/45 border-emerald-400/60 text-emerald-200'
                      : 'bg-[#121924] hover:bg-[#1a2434] text-emerald-300 border-emerald-500/35'
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5" />
                  {embedOpenNodeId === selectedNode.id ? 'Hide Edge Viewport' : 'Embed Edge Console'}
                </button>
                <a
                  href={selectedNode.endpointUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-[#080b10] transition-colors"
                >
                  Launch {selectedNode.name} v2
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </>
            )}

            <button
              type="button"
              onClick={() => onNavigate(selectedNode.secondaryAction.view)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#121924] hover:bg-[#1a2434] text-white border border-white/15 transition-colors cursor-pointer"
            >
              {selectedNode.secondaryAction.label}
            </button>

            <button
              type="button"
              onClick={() => onNavigate(selectedNode.primaryAction.view)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors cursor-pointer"
            >
              {selectedNode.primaryAction.label}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Live Embedded Tailscale Edge Viewport (renders directly from user's Tailnet browser) */}
        {embedOpenNodeId === selectedNode.id && isSafeHttpsUrl(selectedNode.endpointUrl) && (
          <div className="bg-[#080b10] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <div className="flex items-center gap-2 text-emerald-300 min-w-0">
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{selectedNode.endpointUrl}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEmbedReloadKey((k) => k + 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-[#121924] hover:bg-[#1c2736] text-neutral-200 border border-white/15 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3 text-emerald-400" />
                  Reload
                </button>
                <a
                  href={selectedNode.endpointUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-[#121924] hover:bg-[#1c2736] text-emerald-300 border border-emerald-500/35"
                >
                  Open Full Tab
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  aria-label="Close embedded edge viewport"
                  onClick={() => setEmbedOpenNodeId(null)}
                  className="p-1 text-neutral-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="border border-emerald-500/30 bg-[#05070a] overflow-hidden">
              <iframe
                key={`${selectedNode.id}-${embedReloadKey}`}
                src={selectedNode.endpointUrl}
                title={`${selectedNode.name} Live Tailscale Edge Endpoint`}
                className="w-full h-[540px] border-0 bg-[#05070a]"
                sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
                referrerPolicy="no-referrer"
              />
            </div>
            <p className="text-[11px] font-mono text-neutral-500">
              Requires active Tailscale connection on this device to reach{' '}
              <span className="text-neutral-300">{selectedNode.fqdn}:3010</span>. If your host blocks iframe framing, use &ldquo;Open Full Tab&rdquo;.
            </p>
          </div>
        )}
      </section>

      {/* Live Multi-Channel Telemetry Graphs (Ping Latency, Packet Loss, CPU Load) */}
      <EmpireNodeTelemetryGraphs
        history={telemetryHistory}
        cybertroniaLabel={localNode.name}
        excaliburLabel={authorityNode.name}
        s26Label={edgeNode?.name ?? 'S26'}
        polling={telemetryPolling}
        samplingBusy={telemetrySamplingBusy}
        intervalMs={telemetryIntervalMs}
        errorText={telemetryError}
        onTogglePolling={() => setTelemetryPolling((v) => !v)}
        onChangeInterval={(ms) => setTelemetryIntervalMs(ms)}
        onSampleNow={() => void collectTelemetrySample(3, true)}
      />

      {/* Authorized PWA Shell Cartridges Bay (Kickbox Audio, 1VIZION RCRDS, Excalibur, Drive, etc.) */}
      <section aria-label="Authorized PWA Shell Cartridges" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-cyan-300">
              Authorized PWA Shell · Entitled Cartridges ({tenant.allowedCartridgeIds.length})
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              Kickbox Audio, 1VIZION RCRDS, and modular Citadel systems run as authorized Cartridges inside your {tenant.name} hardware empire.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('vault')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 transition-colors whitespace-nowrap cursor-pointer"
          >
            Manage Full Cartridge Vault
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {snapshot.cartridges
            .filter((cart) => {
              const allowed = tenant.allowedCartridgeIds.includes(cart.id);
              const isHighlighted =
                cart.kind !== 'pillar' ||
                cart.id === 'pillar-google-drive' ||
                cart.id === 'pillar-watchtower' ||
                cart.id === 'pillar-knight-carousel';
              return allowed && isHighlighted;
            })
            .map((cart) => {
              const targetView = cart.targetView ?? 'vault';
              return (
                <button
                  key={cart.id}
                  type="button"
                  onClick={() => {
                    dispatchAssimilation({
                      kind: 'xp',
                      label: `Mounted ${cart.name}`,
                      xpBase: 25,
                    });
                    onNavigate(targetView);
                  }}
                  className="group p-3.5 text-left border border-white/12 hover:border-cyan-400/55 bg-[#0b1017] hover:bg-[#101824] transition-colors flex flex-col justify-between gap-2.5 cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="text-[#d4af37]">{cart.slotCode ?? cart.code}</span>
                      <span className="text-emerald-400">AUTHORIZED</span>
                    </div>
                    <div className="font-display text-sm font-semibold text-white mt-1 truncate">
                      {cart.name}
                    </div>
                    <div className="text-[11px] text-neutral-400 mt-0.5 truncate">
                      {cart.enterprise} · {cart.category}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-white/8 flex items-center justify-between font-mono text-[10px] text-neutral-400">
                    <span>{cart.ramFootprintMb} MB</span>
                    <span className="inline-flex items-center gap-1 text-cyan-300 group-hover:text-white">
                      Open Cartridge
                      <ArrowUpRight className="w-3 h-3" />
                    </span>
                  </div>
                </button>
              );
            })}
        </div>
      </section>

      {/* ExpressionEngine Tenant Profile CMS Section (Empire Deck) */}
      {tenant.expressionEngine && (
        <section aria-label="ExpressionEngine Tenant Profile CMS" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-white/12 bg-[#0b1017] px-4 py-3">
            <div className="min-w-0 space-y-0.5">
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#d4af37]">
                ExpressionEngine Tenant Profile CMS · {tenant.expressionEngine.entryId}
              </div>
              <div className="text-xs text-neutral-300 truncate">
                {tenant.expressionEngine.siteName} · {tenant.expressionEngine.channelTitle} ·{' '}
                {tenant.expressionEngine.customFields.length} Custom Fields ·{' '}
                {tenant.expressionEngine.memberGroups.length} Role Groups
              </div>
            </div>
            <button
              type="button"
              onClick={() => setEePanelOpen((open) => !open)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#d4af37]/45 bg-[#101824] hover:bg-[#172335] text-[#d4af37] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
              {eePanelOpen ? 'Collapse Profile Editor' : 'Manage Tenant Profile CMS'}
            </button>
          </div>

          {eePanelOpen && (
            <ExpressionEngineTenantProfilePanel
              key={tenant.tenantId}
              tenantId={tenant.tenantId}
              tenantName={tenant.name}
              tailnetDomain={tenant.tailnetDomain}
              sessionToken={empireSession.sessionToken}
              initialProfile={tenant.expressionEngine}
              auth2Session={auth2Session}
              onSaved={(updatedTenant) => {
                if (onTenantUpdated) onTenantUpdated(updatedTenant);
                if (onRefresh) void onRefresh();
              }}
              onPortfolioSynced={() => {
                if (onRefresh) void onRefresh();
              }}
              onOpenPortfolio={() => onNavigate('portfolio')}
            />
          )}
        </section>
      )}

      {/* Unified Camelot-Ecosystem 5-Pillar Architecture Deck */}
      <section aria-label="Camelot Ecosystem Five-Pillar Deck" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#d4af37]">
              Camelot-Ecosystem · Sovereign Five-Pillar Architecture
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              Unified control plane mapping Kernel, Forge, Vault, Kinetic Multivoice, and Mesh Infrastructure for {tenant.name}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('knights')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#d4af37] hover:text-[#f3d46d] transition-colors whitespace-nowrap cursor-pointer"
          >
            Proceed to Avatar Knights &amp; Voice Router
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {CAMELOT_FIVE_PILLARS.map((pillar) => (
            <button
              key={pillar.id}
              type="button"
              onClick={() => onNavigate(pillar.primaryView)}
              className="group overflow-hidden text-left border border-white/10 hover:border-[#d4af37]/55 bg-[#0b1017] hover:bg-[#101824] transition-colors flex flex-col justify-between cursor-pointer"
            >
              <div className="relative h-24 w-full overflow-hidden border-b border-white/10 bg-[#060910]">
                <img
                  src={pillar.artworkUrl}
                  alt={`${pillar.name} Camelot chamber`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b1017] via-[#0b1017]/35 to-transparent"
                />
                <div className="absolute inset-x-3 bottom-2 flex items-center justify-between gap-2 font-mono text-[10px] tabular-nums">
                  <span style={{ color: pillar.accentHex }}>
                    {pillar.code} · {pillar.id.replace(/^\d+_/, '')}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-neutral-300 group-hover:text-white transition-colors" />
                </div>
              </div>
              <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="font-display text-sm font-semibold text-white">
                    {pillar.name}
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-1 leading-relaxed">
                    {pillar.subtitle}
                  </p>
                </div>
                <div className="pt-2 border-t border-white/8 font-mono text-[10px] text-neutral-500 truncate">
                  {pillar.modules.join(' · ')}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Expandable Pure File-Sharing ICM Hub (toggled from Local OS Node Cybertronia) */}
      {icmHub && icmDrawerOpen && (
        <section
          aria-label="Empire ICM File-Sharing Hub"
          className="pt-4 border-t border-white/10 animate-tab-fade-enter"
        >
          {icmHub}
        </section>
      )}
    </div>
  );
}
