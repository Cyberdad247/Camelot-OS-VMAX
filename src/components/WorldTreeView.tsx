import { useMemo, useState } from 'react';
import { ArrowRight, AudioLines, Compass, Layers, Search, Server, Sparkles } from 'lucide-react';
import type {
  ArmorAlloyId,
  CoreColorId,
  EcosystemSnapshot,
  HelmStyleId,
  KnightDivision,
  SwarmKnight,
  VoicePersonaId,
  WorkspaceSectionId,
} from '../shared/types.ts';
import { KnightProfileCard } from './KnightProfileCard.tsx';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';

interface WorldTreeViewProps {
  snapshot: EcosystemSnapshot;
  onNavigate: (view: WorkspaceSectionId) => void;
  onRefresh?: () => Promise<void>;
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

export function WorldTreeView({ snapshot, onNavigate, onRefresh }: WorldTreeViewProps) {
  const [division, setDivision] = useState<'All' | KnightDivision>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKnightId, setSelectedKnightId] = useState<string>(snapshot.knights[0]?.id ?? 'anya');
  const [projectionMode, setProjectionMode] = useState<'cards' | 'spatial' | 'matrix'>('cards');
  const [forgingId, setForgingId] = useState<string | null>(null);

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
            <button
              type="button"
              onClick={() => onNavigate('forge')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider bg-[#d4af37] hover:bg-[#e5c158] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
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
