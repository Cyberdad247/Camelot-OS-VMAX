import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  Building2,
  Compass,
  Filter,
  HardDrive,
  Layers,
  Lock,
  Search,
  Server,
  Shield,
  Sparkles,
} from 'lucide-react';
import type {
  ArmorAlloyId,
  CoreColorId,
  EcosystemSnapshot,
  HelmStyleId,
  KnightDivision,
  SwarmKnight,
  VoicePersonaId,
  WorkspaceSectionId,
  WorldTreeCloudBrainPayload,
  WorldTreeIsolationPolicy,
  WorldTreeNodeHost,
  WorldTreeTenantSummary,
} from '../shared/types.ts';
import { KnightProfileCard } from './KnightProfileCard.tsx';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';

interface WorldTreeViewProps {
  snapshot: EcosystemSnapshot;
  onNavigate: (view: WorkspaceSectionId) => void;
  onRefresh?: () => Promise<void>;
  onOpenWorldTreeBrain?: (tenantId?: string, nodeId?: string) => void;
}

const DIVISIONS: Array<'All' | KnightDivision> = [
  'All',
  'Authority Chain',
  'Executive Knights',
  'Streaming & Customer Ops',
  'Property & Asset Logistics',
  'Core Engineering Vanguard',
];

const AUTHORITY_STEPS = [
  { name: 'Anya', role: 'Proposal' },
  { name: 'Sentinel', role: 'Policy & Lease' },
  { name: 'Excalibur', role: 'Human Approval' },
  { name: 'Gideon', role: 'Verification' },
  { name: 'Arthur', role: 'Resolution' },
  { name: 'Ledger', role: 'Signed Receipt' },
];

function mapKnightToForgeSpec(knight: SwarmKnight): {
  armorAlloy: ArmorAlloyId;
  helmStyle: HelmStyleId;
  coreColor: CoreColorId;
  voicePersonaId: VoicePersonaId;
  callsign: string;
  emblemCode: string;
} {
  const divisionMap: Record<
    KnightDivision,
    { armorAlloy: ArmorAlloyId; helmStyle: HelmStyleId; coreColor: CoreColorId }
  > = {
    'Authority Chain': {
      armorAlloy: 'obsidian-steel',
      helmStyle: 'sovereign',
      coreColor: 'luxora-gold',
    },
    'Executive Knights': {
      armorAlloy: 'burnished-gold',
      helmStyle: 'sovereign',
      coreColor: 'luxora-gold',
    },
    'Streaming & Customer Ops': {
      armorAlloy: 'emerald-plate',
      helmStyle: 'sentinel',
      coreColor: 'emerald-pulse',
    },
    'Property & Asset Logistics': {
      armorAlloy: 'titanium-slate',
      helmStyle: 'sentinel',
      coreColor: 'luxora-gold',
    },
    'Core Engineering Vanguard': {
      armorAlloy: 'titanium-slate',
      helmStyle: 'valkyrie',
      coreColor: 'frost-silver',
    },
  };

  let voicePersonaId: VoicePersonaId = 'merlin';
  if (knight.id === 'arthur' || knight.id === 'sentinel' || knight.id === 'excalibur') {
    voicePersonaId = 'arthur';
  } else if (knight.id === 'anya' || knight.id === 'mnemosyne' || knight.id === 'aaliyah') {
    voicePersonaId = 'anya';
  } else if (knight.id === 'heimdall' || knight.id === 'hermes' || knight.id === 'boris') {
    voicePersonaId = 'heimdall';
  }

  const base = divisionMap[knight.division];
  const helmStyle: HelmStyleId =
    knight.id === 'anya' || knight.id === 'mnemosyne'
      ? 'archsage'
      : knight.id === 'heimdall' || knight.id === 'hermes'
        ? 'valkyrie'
        : base.helmStyle;

  const cleaned = knight.name.replace(/^(Sir|Lady|Scribe)\s+/i, '').trim();
  const emblemCode = cleaned.slice(0, 2).toUpperCase() + '-0' + knight.coords.ring;
  const callsign = `KNT-${knight.id.toUpperCase().slice(0, 10)}`;

  return {
    armorAlloy: base.armorAlloy,
    helmStyle,
    coreColor: base.coreColor,
    voicePersonaId,
    callsign,
    emblemCode,
  };
}

function computeBoundaryDigest(slug: string, epoch: number, policy: string): string {
  const input = `${slug}:epoch-${epoch}:${policy}`;
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hex1 = (h >>> 0).toString(16).padStart(8, '0');
  const hex2 = ((h ^ 0x9e3779b9) >>> 0).toString(16).padStart(8, '0');
  return `ctx-${hex1}${hex2.slice(0, 4)}`;
}

function formatIsolationLabel(policy: WorldTreeIsolationPolicy): { label: string; cls: string } {
  switch (policy) {
    case 'AIR_GAPPED':
      return { label: 'Air-Gapped Local', cls: 'text-amber-300' };
    case 'STRICT_LOCAL':
      return { label: 'Strict Local', cls: 'text-emerald-400' };
    default:
      return { label: 'Hybrid Twin-Brain', cls: 'text-sky-300' };
  }
}

export function WorldTreeView({
  snapshot,
  onNavigate,
  onRefresh,
  onOpenWorldTreeBrain,
}: WorldTreeViewProps) {
  const [division, setDivision] = useState<'All' | KnightDivision>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKnightId, setSelectedKnightId] = useState<string>(snapshot.knights[0]?.id ?? 'anya');
  const [projectionMode, setProjectionMode] = useState<'cards' | 'spatial' | 'matrix'>('cards');
  const [forgingId, setForgingId] = useState<string | null>(null);

  // Tenant Cryptographic Boundary Isolation State
  const [tenants, setTenants] = useState<WorldTreeTenantSummary[]>([]);
  const [nodeHosts, setNodeHosts] = useState<WorldTreeNodeHost[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('all');
  const [policyFilter, setPolicyFilter] = useState<'ALL' | WorldTreeIsolationPolicy>('ALL');
  const [strictBoundaryOnly, setStrictBoundaryOnly] = useState<boolean>(true);
  const [boundaryLoading, setBoundaryLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    const loadBoundaries = async () => {
      try {
        const res = await fetch('/api/worldtree-brain/state');
        if (!res.ok) return;
        const data = (await res.json()) as WorldTreeCloudBrainPayload;
        if (active) {
          setTenants(data.tenants ?? []);
          setNodeHosts(data.nodeHosts ?? []);
        }
      } catch {
        // retain previous boundary state on transient offline condition
      } finally {
        if (active) setBoundaryLoading(false);
      }
    };
    void loadBoundaries();
    return () => {
      active = false;
    };
  }, [snapshot.nodes.length, snapshot.sequence]);

  const filteredTenants = useMemo(() => {
    if (policyFilter === 'ALL') return tenants;
    return tenants.filter((t) => t.isolationPolicy === policyFilter);
  }, [tenants, policyFilter]);

  const activeTenantBoundary = useMemo(
    () => (selectedTenantId === 'all' ? null : tenants.find((t) => t.id === selectedTenantId) ?? null),
    [tenants, selectedTenantId],
  );

  // Keep selectedTenantId valid when policyFilter narrows the tenant list
  useEffect(() => {
    if (selectedTenantId !== 'all' && !filteredTenants.some((t) => t.id === selectedTenantId)) {
      setSelectedTenantId('all');
    }
  }, [filteredTenants, selectedTenantId]);

  const boundaryNodes = useMemo(() => {
    const liveNodeMap = new Map(snapshot.nodes.map((n) => [n.id, n]));
    const allowedTenantIds = new Set(filteredTenants.map((t) => t.id));

    return nodeHosts
      .map((nh) => {
        const live = liveNodeMap.get(nh.nodeId);
        const inBoundary = activeTenantBoundary
          ? nh.hostedTenantIds.includes(activeTenantBoundary.id)
          : policyFilter === 'ALL'
            ? true
            : nh.hostedTenantIds.some((tid) => allowedTenantIds.has(tid));
        const isPrimary = activeTenantBoundary
          ? activeTenantBoundary.primaryNodeId === nh.nodeId
          : false;
        const replicatedEpoch = activeTenantBoundary
          ? nh.replicatedEpochs[activeTenantBoundary.id]
          : undefined;
        return {
          ...nh,
          liveLoad: live?.load ?? null,
          liveStatus: live?.status ?? nh.hostStatus,
          inBoundary,
          isPrimary,
          replicatedEpoch,
        };
      })
      .filter((entry) => (strictBoundaryOnly ? entry.inBoundary : true));
  }, [nodeHosts, snapshot.nodes, activeTenantBoundary, policyFilter, filteredTenants, strictBoundaryOnly]);

  const inBoundaryNodeCount = useMemo(
    () => boundaryNodes.filter((n) => n.inBoundary).length,
    [boundaryNodes],
  );

  const filteredKnights = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.knights.filter((k) => {
      if (division !== 'All' && k.division !== division) return false;
      if (!q) return true;
      return (
        k.name.toLowerCase().includes(q) ||
        k.role.toLowerCase().includes(q) ||
        k.division.toLowerCase().includes(q) ||
        k.capabilities.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [snapshot.knights, division, searchQuery]);

  const selectedKnight: SwarmKnight | undefined =
    snapshot.knights.find((k) => k.id === selectedKnightId) || filteredKnights[0];

  const handleLoadKnightIntoForge = async (knight: SwarmKnight) => {
    setForgingId(knight.id);
    try {
      const mapped = mapKnightToForgeSpec(knight);
      await fetch('/api/node-shell/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...snapshot.nodeShell,
          avatar: {
            ...snapshot.nodeShell.avatar,
            name: knight.name,
            division: knight.division,
            callsign: mapped.callsign,
            emblemCode: mapped.emblemCode,
            armorAlloy: mapped.armorAlloy,
            helmStyle: mapped.helmStyle,
            coreColor: mapped.coreColor,
            voicePersonaId: mapped.voicePersonaId,
          },
        }),
      });
      if (onRefresh) await onRefresh();
      onNavigate('forge');
    } finally {
      setForgingId(null);
    }
  };

  const pendingApprovals = snapshot.missions.filter((m) => m.truthState === 'pending_approval').length;
  const activeLeases = snapshot.missions.filter((m) => m.leaseId !== null && m.state !== 'Completed').length;
  const verifiedReceipts = snapshot.ledger.length;
  const ramPct = Math.round((snapshot.hub.activeWorkingSetMb / snapshot.hub.ramCeilingMb) * 100);
  const harnessSummary = snapshot.harnessReport
    ? `${snapshot.harnessReport.passed}/${snapshot.harnessReport.total} v1.2 Contracts PASS`
    : 'Contracts Ready';

  return (
    <div className="space-y-8">
      {/* Official Branded Citadel Workspace Header */}
      <WorkspaceHeaderBanner
        kicker="Invisioned Marketing · World Tree & Round Table Swarm"
        title="The Cybertronia Citadel & Knight Profile Registry"
        description={`Inspect all ${snapshot.knights.length} sovereign Knights as 2D tactical profile cards backed by live 3D Obsidian Spire dioramas, or load any Knight directly into the 3D Avatar Forge.`}
        meta={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-neutral-300">
            <span className="text-emerald-400">{harnessSummary}</span>
            <span className="text-neutral-600">·</span>
            <span>{snapshot.knights.length} 3D-Backed Knight Cards</span>
            <span className="text-neutral-600">·</span>
            <span className="text-[#d4af37]">
              {snapshot.voicePersonas?.length ?? 4} Round Table Voices
            </span>
          </div>
        }
        actions={
          <>
            {onOpenWorldTreeBrain && (
              <button
                type="button"
                onClick={() =>
                  onOpenWorldTreeBrain(
                    activeTenantBoundary?.id,
                    activeTenantBoundary?.primaryNodeId,
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                7-Level World Tree Brain
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('forge')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider border border-white/20 bg-[#080b10]/85 hover:border-[#d4af37]/60 text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#d4af37]" />
              Open 3D Knight Forge
            </button>
            <button
              type="button"
              onClick={() => onNavigate('vps')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider border border-white/20 bg-[#080b10]/85 hover:border-[#d4af37]/60 text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Server className="w-4 h-4 text-[#d4af37]" />
              Hypervisor &amp; CLI
            </button>
          </>
        }
      />

      {/* Top KPI Strip */}
      <section
        aria-label="Cybertronia Hub Telemetry"
        className="grid grid-cols-2 lg:grid-cols-4 border border-white/10 bg-[#0d1219] divide-y lg:divide-y-0 lg:divide-x divide-white/10"
      >
        <div className="p-5">
          <div className="text-xs text-neutral-400">Authority Epoch</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            Epoch {snapshot.hub.authorityEpoch}
          </div>
          <div className="mt-1 text-xs font-mono text-neutral-500 tabular-nums">
            Seq #{snapshot.sequence} · {snapshot.hub.mode}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-neutral-400">Excalibur Gate Queue</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#d4af37] tabular-nums">
            {pendingApprovals} Pending
          </div>
          <div className="mt-1 text-xs font-mono text-neutral-500 tabular-nums">
            {activeLeases} Active Lease{activeLeases === 1 ? '' : 's'}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-neutral-400">Receipt Chain</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#10b981] tabular-nums">
            {verifiedReceipts} Receipts
          </div>
          <div className="mt-1 text-xs font-mono text-neutral-500 truncate">
            Head {snapshot.ledger[0]?.receiptHash ?? 'genesis'}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-neutral-400">Cybertronia Scarcity Envelope</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            {snapshot.hub.activeWorkingSetMb} MB
          </div>
          <div className="mt-1 text-xs font-mono text-neutral-500 tabular-nums">
            {ramPct}% of {snapshot.hub.ramCeilingMb} MB ceiling
          </div>
        </div>
      </section>

      {/* Tenant Cryptographic Boundary Isolation Switcher & Isolated Node Matrix */}
      <section
        aria-label="Tenant Cryptographic Boundary Isolation"
        className="border border-white/10 bg-[#0d1219] divide-y divide-white/10"
      >
        <div className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-[#d4af37]">
              <span className="inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span>Tenant Cryptographic Boundary</span>
              </span>
              {activeTenantBoundary ? (
                <>
                  <span className="text-neutral-600" aria-hidden="true">·</span>
                  <span className="text-neutral-300 tabular-nums">
                    {computeBoundaryDigest(
                      activeTenantBoundary.slug,
                      activeTenantBoundary.authorityEpoch,
                      activeTenantBoundary.isolationPolicy,
                    )}
                  </span>
                  <span className="text-neutral-600" aria-hidden="true">·</span>
                  <span className={formatIsolationLabel(activeTenantBoundary.isolationPolicy).cls}>
                    {formatIsolationLabel(activeTenantBoundary.isolationPolicy).label}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-neutral-600" aria-hidden="true">·</span>
                  <span className="text-neutral-400">Global Multi-Tenant Mesh</span>
                </>
              )}
            </div>
            <h2 className="font-display text-base font-semibold text-white">
              {activeTenantBoundary
                ? `Isolated Boundary: ${activeTenantBoundary.name}`
                : 'Node Fleet & Tenant Isolation Matrix'}
            </h2>
          </div>

          {/* Filter Dropdowns & Strict Boundary Toggle */}
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs">
              <Building2 className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
              <span className="text-neutral-400 sr-only">Tenant Boundary Filter</span>
              <select
                aria-label="Filter nodes by tenant cryptographic boundary"
                value={selectedTenantId}
                onChange={(e) => setSelectedTenantId(e.target.value)}
                className="bg-transparent text-xs font-medium text-white focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-[#080b10]">
                  All Tenants ({filteredTenants.length})
                </option>
                {filteredTenants.map((t) => (
                  <option key={t.id} value={t.id} className="bg-[#080b10]">
                    {t.name} · {t.slug}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-2 bg-[#080b10] border border-white/15 px-2.5 py-1.5 text-xs">
              <Filter className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
              <span className="text-neutral-400 sr-only">Isolation Policy Filter</span>
              <select
                aria-label="Filter by tenant isolation policy"
                value={policyFilter}
                onChange={(e) =>
                  setPolicyFilter(e.target.value as 'ALL' | WorldTreeIsolationPolicy)
                }
                className="bg-transparent text-xs font-medium text-neutral-200 focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-[#080b10]">
                  All Policies
                </option>
                <option value="HYBRID_NOTEBOOKLM" className="bg-[#080b10]">
                  Hybrid Twin-Brain
                </option>
                <option value="STRICT_LOCAL" className="bg-[#080b10]">
                  Strict Local
                </option>
                <option value="AIR_GAPPED" className="bg-[#080b10]">
                  Air-Gapped Local
                </option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => setStrictBoundaryOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                strictBoundaryOnly
                  ? 'border-emerald-500/45 bg-emerald-950/30 text-emerald-300'
                  : 'border-white/15 bg-[#080b10] text-neutral-300 hover:border-white/30'
              }`}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              {strictBoundaryOnly ? 'Strict Isolation: On' : 'Showing Out-of-Boundary'}
            </button>
          </div>
        </div>

        {/* Quick-Switch Tenant Cryptographic Boundary Strip */}
        <div className="px-5 py-3 bg-[#0a0e15] flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="tablist"
            aria-label="Quick Switch Tenant Boundary"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedTenantId === 'all'}
              onClick={() => setSelectedTenantId('all')}
              className={`px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                selectedTenantId === 'all'
                  ? 'bg-[#121924] text-white border-[#d4af37]/60'
                  : 'bg-[#080b10] text-neutral-400 border-white/10 hover:text-white'
              }`}
            >
              All Boundaries ({nodeHosts.length} Nodes)
            </button>
            {filteredTenants.map((tenant) => {
              const active = selectedTenantId === tenant.id;
              const hostedCount = nodeHosts.filter((nh) =>
                nh.hostedTenantIds.includes(tenant.id),
              ).length;
              return (
                <button
                  key={tenant.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedTenantId(tenant.id)}
                  className={`px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                    active
                      ? 'bg-[#121924] text-white border-[#d4af37]/60'
                      : 'bg-[#080b10] text-neutral-400 border-white/10 hover:text-white'
                  }`}
                >
                  {tenant.name} ({hostedCount})
                </button>
              );
            })}
          </div>

          <div className="text-xs font-mono text-neutral-400 tabular-nums">
            {inBoundaryNodeCount} of {nodeHosts.length} nodes inside boundary
            {activeTenantBoundary
              ? ` · Quota ${activeTenantBoundary.ramQuotaMb} MB · Epoch ${activeTenantBoundary.authorityEpoch}`
              : ''}
          </div>
        </div>

        {/* Isolated Nodes Grid */}
        <div className="p-5">
          {boundaryLoading && nodeHosts.length === 0 ? (
            <div className="py-6 text-xs font-mono text-neutral-400">
              Resolving tenant cryptographic boundaries and local node replicas…
            </div>
          ) : boundaryNodes.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <div className="text-sm text-neutral-300">
                No local host nodes match this cryptographic boundary filter.
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedTenantId('all');
                  setPolicyFilter('ALL');
                  setStrictBoundaryOnly(false);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-[#121924] border border-white/15 text-white hover:border-[#d4af37]/50 cursor-pointer"
              >
                Reset Boundary Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {boundaryNodes.map((node) => {
                const statusCls =
                  node.hostStatus === 'AIR_GAPPED'
                    ? 'text-amber-300'
                    : node.hostStatus === 'HOSTING'
                      ? 'text-emerald-400'
                      : 'text-neutral-400';

                return (
                  <article
                    key={node.nodeId}
                    className={`border p-4 flex flex-col justify-between gap-3 transition-colors ${
                      node.inBoundary
                        ? 'border-white/15 bg-[#080b10]'
                        : 'border-white/5 bg-[#080b10]/50 opacity-55'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1.5 text-neutral-300">
                          <HardDrive className="w-3.5 h-3.5 text-[#d4af37]" />
                          {node.nodeIp}:{node.localPort}
                        </span>
                        <span className={statusCls}>
                          {node.hostStatus.replace('_', ' ')}
                        </span>
                      </div>

                      <div>
                        <div className="text-sm font-semibold text-white flex items-center justify-between gap-2">
                          <span className="truncate">{node.nodeName}</span>
                          {node.isPrimary && (
                            <span className="text-[11px] font-mono text-[#d4af37] shrink-0">
                              Primary
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-neutral-400 mt-0.5">{node.nodeRole}</div>
                      </div>

                      <div className="text-[11px] font-mono text-neutral-400 space-y-1 tabular-nums pt-2 border-t border-white/10">
                        <div className="flex items-center justify-between gap-2">
                          <span>Boundary Access</span>
                          <span className={node.inBoundary ? 'text-emerald-400' : 'text-rose-400'}>
                            {node.inBoundary ? 'Verified Member' : 'Out-of-Boundary'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span>Local Endpoint</span>
                          <span className="text-neutral-300 truncate">{node.localEndpoint}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span>Replica / Load</span>
                          <span>
                            {node.replicatedEpoch !== undefined
                              ? `Epoch ${node.replicatedEpoch}`
                              : `${node.hostedTenantIds.length} Tenants`}{' '}
                            · {node.liveLoad !== null ? `${node.liveLoad}%` : `${node.storageUsedMb} MB`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/10 text-xs">
                      <span className="font-mono text-[11px] text-neutral-500 truncate">
                        {node.syncMode.replace(/_/g, ' ')}
                      </span>
                      {onOpenWorldTreeBrain && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenWorldTreeBrain(
                              activeTenantBoundary?.id ?? node.hostedTenantIds[0] ?? 'camelot-core',
                              node.nodeId,
                            )
                          }
                          className="inline-flex items-center gap-1 font-mono text-xs text-[#d4af37] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Open Node Tree
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Main Round Table Knight Cards / Spatial Lattice + Inspector Split */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Primary Surface: 2D Knight Profile Cards with Live 3D Backgrounds */}
        <div className="xl:col-span-8 border border-white/10 bg-[#0d1219] flex flex-col">
          <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Round Table Knight Profiles
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                {filteredKnights.length} of {snapshot.knights.length} Knights · 2D dossier cards
                with live Three.js PBR 3D backgrounds
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#080b10] border border-white/10">
              <button
                type="button"
                onClick={() => setProjectionMode('cards')}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  projectionMode === 'cards'
                    ? 'bg-[#d4af37] text-[#080b10]'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Knight Cards
              </button>
              <button
                type="button"
                onClick={() => setProjectionMode('spatial')}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  projectionMode === 'spatial'
                    ? 'bg-[#d4af37] text-[#080b10]'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Spatial Lattice
              </button>
              <button
                type="button"
                onClick={() => setProjectionMode('matrix')}
                className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  projectionMode === 'matrix'
                    ? 'bg-[#d4af37] text-[#080b10]'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Roster Matrix
              </button>
            </div>
          </div>

          {/* Division Filter & Search Toolbar */}
          <div className="px-5 py-3 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {DIVISIONS.map((div) => {
                const active = division === div;
                return (
                  <button
                    key={div}
                    type="button"
                    onClick={() => setDivision(div)}
                    className={`px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                      active
                        ? 'bg-[#151e2c] text-white border-[#d4af37]/60'
                        : 'text-neutral-400 hover:text-neutral-200 border-transparent'
                    }`}
                  >
                    {div}
                  </button>
                );
              })}
            </div>

            <div className="relative shrink-0 sm:w-52">
              <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter knights…"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#080b10] border border-white/15 text-white placeholder:text-neutral-500 focus:border-[#d4af37] focus:outline-none"
              />
            </div>
          </div>

          {projectionMode === 'cards' ? (
            <div className="p-5">
              {filteredKnights.length === 0 ? (
                <div className="py-12 text-center text-sm text-neutral-400">
                  No Knights match &ldquo;{searchQuery}&rdquo; in {division}.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredKnights.map((knight) => (
                    <KnightProfileCard
                      key={knight.id}
                      knight={knight}
                      selected={knight.id === selectedKnight?.id}
                      onSelect={(k) => setSelectedKnightId(k.id)}
                      onForgeKnight={(k) => void handleLoadKnightIntoForge(k)}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : projectionMode === 'spatial' ? (
            <div className="relative flex-1 min-h-[420px] p-4 flex items-center justify-center bg-[radial-gradient(circle_at_center,rgba(212,175,55,0.06)_0%,rgba(8,11,16,0)_68%)]">
              <svg
                viewBox="0 0 100 100"
                className="w-full max-w-[560px] h-auto aspect-square select-none"
                role="img"
                aria-label="World Tree Knight Topology Lattice"
              >
                <circle
                  cx="50"
                  cy="50"
                  r="18"
                  fill="none"
                  stroke="rgba(212,175,55,0.18)"
                  strokeWidth="0.3"
                  strokeDasharray="1.2 1.2"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="32"
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="0.25"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="45"
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="0.25"
                  strokeDasharray="0.8 1.4"
                />
                <polygon
                  points="50,18 76,34 76,66 50,82 24,66 24,34"
                  fill="rgba(212,175,55,0.03)"
                  stroke="rgba(212,175,55,0.35)"
                  strokeWidth="0.35"
                />

                {filteredKnights.map((k) => (
                  <line
                    key={`link_${k.id}`}
                    x1="50"
                    y1="50"
                    x2={k.coords.x}
                    y2={k.coords.y}
                    stroke={
                      k.id === selectedKnight?.id
                        ? 'rgba(212,175,55,0.75)'
                        : 'rgba(255,255,255,0.07)'
                    }
                    strokeWidth={k.id === selectedKnight?.id ? '0.45' : '0.2'}
                  />
                ))}

                {filteredKnights.map((knight) => {
                  const isSelected = knight.id === selectedKnight?.id;
                  const isAuthority = knight.division === 'Authority Chain';
                  const nodeColor = isSelected
                    ? '#d4af37'
                    : isAuthority
                      ? '#10b981'
                      : '#d4d4d8';

                  return (
                    <g
                      key={knight.id}
                      onClick={() => setSelectedKnightId(knight.id)}
                      className="cursor-pointer"
                      role="button"
                      tabIndex={0}
                      aria-label={`${knight.name} - ${knight.role}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedKnightId(knight.id);
                        }
                      }}
                    >
                      {isSelected && (
                        <circle
                          cx={knight.coords.x}
                          cy={knight.coords.y}
                          r="4.2"
                          fill="rgba(212,175,55,0.16)"
                          stroke="#d4af37"
                          strokeWidth="0.35"
                        />
                      )}
                      <circle
                        cx={knight.coords.x}
                        cy={knight.coords.y}
                        r={isAuthority ? '2.2' : '1.7'}
                        fill={nodeColor}
                        stroke="#080b10"
                        strokeWidth="0.45"
                      />
                      <text
                        x={knight.coords.x}
                        y={knight.coords.y + (knight.coords.y > 85 ? -3.2 : 4.4)}
                        textAnchor="middle"
                        fill={isSelected ? '#ffffff' : '#a3a3a3'}
                        fontSize="2.4"
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight={isSelected ? '600' : '400'}
                      >
                        {knight.name}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-neutral-400 font-mono">
                  <tr>
                    <th className="py-3 px-4 font-medium">Knight</th>
                    <th className="py-3 px-4 font-medium">Division</th>
                    <th className="py-3 px-4 font-medium">Layer</th>
                    <th className="py-3 px-4 font-medium">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredKnights.map((k) => (
                    <tr
                      key={k.id}
                      onClick={() => setSelectedKnightId(k.id)}
                      className={`cursor-pointer transition-colors ${
                        k.id === selectedKnight?.id ? 'bg-white/8' : 'hover:bg-white/4'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-medium text-white">{k.name}</div>
                        <div className="text-neutral-400">{k.role}</div>
                      </td>
                      <td className="py-3 px-4 text-neutral-300">{k.division}</td>
                      <td className="py-3 px-4 font-mono text-neutral-400">{k.layer}</td>
                      <td className="py-3 px-4 font-mono text-emerald-400">{k.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Knight Dossier Inspector (with Live 3D Backdrop Header) */}
        <aside className="xl:col-span-4 border border-white/10 bg-[#0d1219] flex flex-col justify-between xl:sticky xl:top-6">
          <div className="p-5 space-y-5">
            <div className="flex items-center justify-between text-xs font-mono text-neutral-400">
              <span>Selected Knight Dossier</span>
              <span>{forgingId ? 'Syncing to Forge…' : selectedKnight?.layer}</span>
            </div>

            {selectedKnight ? (
              <div className="space-y-4">
                <KnightProfileCard
                  knight={selectedKnight}
                  selected={true}
                  onSelect={() => {}}
                  onForgeKnight={(k) => void handleLoadKnightIntoForge(k)}
                  variant="dossier"
                />

                <p className="text-sm text-neutral-300 leading-relaxed">
                  {selectedKnight.description}
                </p>

                <div className="pt-4 border-t border-white/10 space-y-2">
                  <div className="text-xs font-mono text-neutral-400">Runtime Plane</div>
                  <div className="text-xs font-mono text-neutral-200">
                    {selectedKnight.model} · Status: {selectedKnight.status}
                  </div>
                </div>

                <div className="pt-4 border-t border-white/10 space-y-2">
                  <div className="text-xs font-mono text-neutral-400">Bounded Capabilities</div>
                  <div className="text-xs text-neutral-300 leading-relaxed">
                    {selectedKnight.capabilities.join(' · ')}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-neutral-400">Select a Knight card to inspect.</p>
            )}
          </div>

          <div className="p-5 border-t border-white/10 space-y-2.5">
            <div className="text-xs font-mono text-neutral-400 mb-2">Ecosystem Surfaces</div>
            <button
              type="button"
              onClick={() => onNavigate('voice')}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-white bg-[#d4af37]/10 hover:bg-[#d4af37]/20 border border-[#d4af37]/40 transition-colors cursor-pointer"
            >
              <span>Multivoice &amp; Merlin Studio</span>
              <AudioLines className="w-3.5 h-3.5 text-[#d4af37]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('excalibur')}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
            >
              <span>Open Excalibur Approval Gate</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#d4af37]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('bifrost')}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
            >
              <span>Inspect Bifrost Bridge Topology</span>
              <Compass className="w-3.5 h-3.5 text-[#d4af37]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('kba')}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
            >
              <span>Enter KBA Executive Suite</span>
              <Layers className="w-3.5 h-3.5 text-[#d4af37]" />
            </button>
          </div>
        </aside>
      </section>

      {/* Binding Authority Chain Strip */}
      <section className="border border-white/10 bg-[#0d1219] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="font-display text-sm font-semibold text-white">
            Sovereign Authority Chain
          </h3>
          <span className="text-xs font-mono text-neutral-400">
            Model selects · Camelot resolves · Camelot authorizes · Camelot renders
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {AUTHORITY_STEPS.map((step, idx) => (
            <div key={step.name} className="border border-white/10 bg-[#080b10] p-3">
              <div className="text-[11px] font-mono text-neutral-500 tabular-nums">
                0{idx + 1}
              </div>
              <div className="mt-1 text-sm font-semibold text-white">{step.name}</div>
              <div className="text-xs text-neutral-400 mt-0.5">{step.role}</div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
