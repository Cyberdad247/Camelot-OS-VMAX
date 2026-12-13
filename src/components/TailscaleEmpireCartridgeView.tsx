import { useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import {
  Activity,
  ArrowUpRight,
  Check,
  Copy,
  GitBranch,
  KeyRound,
  Monitor,
  Radio,
  Smartphone,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type {
  EcosystemSnapshot,
  EmpireNodeEndpoint,
  EmpireTenantSession,
  WorkspaceSectionId,
} from '../shared/types.ts';

interface TailscaleEmpireCartridgeViewProps {
  snapshot: EcosystemSnapshot;
  empireSession: EmpireTenantSession;
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
  onNavigate: (view: WorkspaceSectionId) => void;
  onOpenTenantLogin: () => void;
  icmHub?: ReactNode;
}

function getRoleIcon(role: EmpireNodeEndpoint['role']): LucideIcon {
  if (role === 'local-node') return Monitor;
  if (role === 'bifrost-bridge') return GitBranch;
  return Smartphone;
}

function getRoleBorderClass(role: EmpireNodeEndpoint['role']): string {
  if (role === 'local-node') {
    return 'border-[#d4af37]/75 shadow-[0_18px_42px_rgba(212,175,55,0.16)]';
  }
  if (role === 'bifrost-bridge') {
    return 'border-cyan-400/75 shadow-[0_18px_42px_rgba(6,182,212,0.18)]';
  }
  return 'border-emerald-400/75 shadow-[0_18px_42px_rgba(16,185,129,0.17)]';
}

function getRoleSheenRgba(role: EmpireNodeEndpoint['role']): string {
  if (role === 'local-node') return 'rgba(212, 175, 55, 0.18)';
  if (role === 'bifrost-bridge') return 'rgba(6, 182, 212, 0.18)';
  return 'rgba(16, 185, 129, 0.18)';
}

function getRoleTextClass(role: EmpireNodeEndpoint['role']): string {
  if (role === 'local-node') return 'text-[#d4af37]';
  if (role === 'bifrost-bridge') return 'text-cyan-400';
  return 'text-emerald-400';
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
        className="hidden lg:flex flex-col items-center justify-center w-14 shrink-0 select-none"
        aria-hidden="true"
      >
        <div className="relative w-full h-[2px] bg-white/12 overflow-hidden">
          <div
            className={`absolute inset-y-0 w-5 ${leftColor} bifrost-beam-fwd ${
              active ? 'opacity-100' : 'opacity-45'
            }`}
          />
          <div
            className={`absolute inset-y-0 w-4 ${rightColor} bifrost-beam-rev ${
              active ? 'opacity-90' : 'opacity-30'
            }`}
          />
        </div>
        <span
          className={`mt-2 font-mono text-[9px] uppercase tracking-[0.18em] ${
            active ? 'text-neutral-200' : 'text-neutral-600'
          }`}
        >
          {label}
        </span>
      </div>

      <div
        className="flex lg:hidden items-center justify-center gap-2 py-1 select-none"
        aria-hidden="true"
      >
        <div className="relative w-[2px] h-7 bg-white/12 overflow-hidden">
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
  pingPulseKey,
  onSelect,
}: {
  node: EmpireNodeEndpoint;
  selected: boolean;
  latencyMs: number;
  pingPulseKey: number;
  onSelect: () => void;
}) {
  const Icon = getRoleIcon(node.role);
  const textAccentClass = getRoleTextClass(node.role);

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotateY = (px - 0.5) * 14;
    const rotateX = (0.5 - py) * 12;
    el.dataset.tilting = 'true';
    el.style.setProperty('--rx', `${rotateX.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${rotateY.toFixed(2)}deg`);
    el.style.setProperty('--tz', '12px');
    el.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
  };

  const handlePointerLeave = (e: PointerEvent<HTMLButtonElement>) => {
    const el = e.currentTarget;
    el.dataset.tilting = 'false';
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--tz', selected ? '10px' : '0px');
    el.style.setProperty('--gx', '50%');
    el.style.setProperty('--gy', '35%');
  };

  return (
    <div className="empire-card-stage flex-1 min-w-0">
      <button
        type="button"
        onClick={onSelect}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        data-selected={selected ? 'true' : 'false'}
        aria-pressed={selected}
        style={{ ['--card-sheen' as string]: getRoleSheenRgba(node.role) }}
        className={`empire-card-3d group relative w-full text-left p-5 sm:p-6 border cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#d4af37] ${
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
            opacity: selected ? 1 : 0.3,
          }}
        />

        <div className="empire-z-mid relative flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.2em]">
          <span className={textAccentClass}>{node.roleTag}</span>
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

        <div className="empire-z-mid relative mt-6 pt-4 border-t border-white/10 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
          <span className="text-neutral-200 truncate">
            {node.tailscaleIp}:{node.localPort}
          </span>
          <span className="text-neutral-500">LOAD {node.loadPct}%</span>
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
      </button>
    </div>
  );
}

export function TailscaleEmpireCartridgeView({
  snapshot,
  empireSession,
  selectedNodeId,
  onSelectNode,
  onNavigate,
  onOpenTenantLogin,
  icmHub,
}: TailscaleEmpireCartridgeViewProps) {
  const tenant = empireSession.tenant;
  const nodes = tenant.nodes;
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];
  const localNode = nodes.find((n) => n.role === 'local-node') ?? nodes[0];

  const [latencies, setLatencies] = useState<Record<string, number>>({});
  const [pinging, setPinging] = useState(false);
  const [pingPulseKeys, setPingPulseKeys] = useState<Record<string, number>>({});
  const [copiedIp, setCopiedIp] = useState(false);

  const getLatency = (node: EmpireNodeEndpoint) => latencies[node.id] ?? node.latencyMs;

  const handlePing = async (targetId: string | 'all') => {
    setPinging(true);
    const t0 = performance.now();
    try {
      await fetch('/api/ecosystem', { method: 'HEAD' }).catch(() => null);
    } finally {
      const measuredRtt = Math.max(1, Math.round(performance.now() - t0));
      setLatencies((prev) => {
        const next = { ...prev };
        for (const n of nodes) {
          if (targetId === 'all' || targetId === n.id) {
            const baseOffset = n.role === 'local-node' ? 1 : n.role === 'bifrost-bridge' ? 10 : 19;
            next[n.id] = Math.max(1, Math.min(64, Math.round(measuredRtt * 0.35) + baseOffset));
          }
        }
        return next;
      });
      setPingPulseKeys((prev) => {
        const next = { ...prev };
        for (const n of nodes) {
          if (targetId === 'all' || targetId === n.id) {
            next[n.id] = (prev[n.id] ?? 0) + 1;
          }
        }
        return next;
      });
      setPinging(false);
    }
  };

  const handleCopyIp = async () => {
    try {
      await navigator.clipboard.writeText(selectedNode.tailscaleIp);
      setCopiedIp(true);
      window.setTimeout(() => setCopiedIp(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#d4af37]">
            SLOT-08 Cartridge · Tailscale Local Empire ({tenant.tailnetDomain})
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-wide mt-1">
            {tenant.name} — Node Triad
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-neutral-400 tabular-nums">
            <span>{tenant.hypervisorRuntime.osImage}</span>
            <span className="text-white/15">|</span>
            <span>
              Local Mirror: http://{localNode.tailscaleIp}:{tenant.hypervisorRuntime.pwaMirrorPort}
            </span>
            <span className="text-white/15">|</span>
            <span>Epoch {snapshot.hub.authorityEpoch}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <button
            type="button"
            disabled={pinging}
            onClick={() => void handlePing('all')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#101722] hover:bg-[#162030] text-neutral-100 border border-white/15 hover:border-[#d4af37]/50 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Radio className="w-3.5 h-3.5 text-[#d4af37]" />
            {pinging ? 'Pinging…' : 'Ping Mesh'}
          </button>
          <button
            type="button"
            onClick={onOpenTenantLogin}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Switch / Forge Tenant
          </button>
        </div>
      </header>

      {/* 2D Mesh Triad + 3D Perspective Node Selector Cards */}
      <section
        aria-label="Tailscale Local Empire Node Triad"
        className="flex flex-col lg:flex-row lg:items-stretch gap-2 lg:gap-0 py-2"
      >
        <EmpireNodeCard3D
          node={nodes[0]}
          selected={selectedNode.id === nodes[0].id}
          latencyMs={getLatency(nodes[0])}
          pingPulseKey={pingPulseKeys[nodes[0].id] ?? 0}
          onSelect={() => onSelectNode(nodes[0].id)}
        />

        <BridgeConnector
          active={selectedNode.id === nodes[0].id || selectedNode.id === nodes[1].id}
          leftColor="bg-[#d4af37]"
          rightColor="bg-cyan-400"
          label="WG-LAN"
        />

        <EmpireNodeCard3D
          node={nodes[1]}
          selected={selectedNode.id === nodes[1].id}
          latencyMs={getLatency(nodes[1])}
          pingPulseKey={pingPulseKeys[nodes[1].id] ?? 0}
          onSelect={() => onSelectNode(nodes[1].id)}
        />

        <BridgeConnector
          active={selectedNode.id === nodes[1].id || selectedNode.id === nodes[2].id}
          leftColor="bg-cyan-400"
          rightColor="bg-emerald-400"
          label="BIFROST"
        />

        <EmpireNodeCard3D
          node={nodes[2]}
          selected={selectedNode.id === nodes[2].id}
          latencyMs={getLatency(nodes[2])}
          pingPulseKey={pingPulseKeys[nodes[2].id] ?? 0}
          onSelect={() => onSelectNode(nodes[2].id)}
        />
      </section>

      {/* Focused Selected-Node Control Strip */}
      <section
        aria-label="Selected Empire Node Details"
        className="border border-white/12 bg-[#0c1118] px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
            <span className={`font-semibold uppercase tracking-wider ${getRoleTextClass(selectedNode.role)}`}>
              {selectedNode.name} · {selectedNode.roleTag}
            </span>
            <span className="text-neutral-600">|</span>
            <span className="text-neutral-300 tabular-nums">{selectedNode.fqdn}</span>
            <span className="text-neutral-600">|</span>
            <span className="text-emerald-400 tabular-nums">{getLatency(selectedNode)} ms</span>
          </div>
          <p className="text-xs text-neutral-400 max-w-2xl leading-relaxed">
            {selectedNode.summary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyIp()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono bg-[#080b10] hover:bg-[#131b26] text-neutral-200 border border-white/15 transition-colors cursor-pointer"
          >
            {copiedIp ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-neutral-400" />
            )}
            {copiedIp ? 'Copied IP' : selectedNode.tailscaleIp}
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
      </section>

      {/* Pure File-Sharing ICM Hub embedded inside the Empire Page */}
      {icmHub && (
        <section
          aria-label="Empire ICM File-Sharing Hub"
          className="pt-4 border-t border-white/10"
        >
          {icmHub}
        </section>
      )}
    </div>
  );
}
