import { useMemo, useState } from 'react';
import { ArrowRight, Compass, Layers } from 'lucide-react';
import type { EcosystemSnapshot, KnightDivision, SwarmKnight } from '../shared/types.ts';

interface WorldTreeViewProps {
  snapshot: EcosystemSnapshot;
  onNavigate: (view: 'excalibur' | 'bifrost' | 'kba' | 'cloudbrain') => void;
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

export function WorldTreeView({ snapshot, onNavigate }: WorldTreeViewProps) {
  const [division, setDivision] = useState<'All' | KnightDivision>('All');
  const [selectedKnightId, setSelectedKnightId] = useState<string>(snapshot.knights[0]?.id ?? 'anya');
  const [projectionMode, setProjectionMode] = useState<'spatial' | 'matrix'>('spatial');

  const filteredKnights = useMemo(() => {
    if (division === 'All') return snapshot.knights;
    return snapshot.knights.filter((k) => k.division === division);
  }, [snapshot.knights, division]);

  const selectedKnight: SwarmKnight | undefined =
    snapshot.knights.find((k) => k.id === selectedKnightId) || filteredKnights[0];

  const pendingApprovals = snapshot.missions.filter((m) => m.truthState === 'pending_approval').length;
  const activeLeases = snapshot.missions.filter((m) => m.leaseId !== null && m.state !== 'Completed').length;
  const verifiedReceipts = snapshot.ledger.length;
  const ramPct = Math.round((snapshot.hub.activeWorkingSetMb / snapshot.hub.ramCeilingMb) * 100);

  return (
    <div className="space-y-8">
      {/* Top KPI Strip (Full-Width, Single Elevation, Tabular Numerals) */}
      <section aria-label="Cybertronia Hub Telemetry" className="grid grid-cols-2 lg:grid-cols-4 border border-white/10 bg-[#0d0d10] divide-y lg:divide-y-0 lg:divide-x divide-white/10">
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

      {/* Main 2D/3D World Tree Command Center Split */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Spatial Lattice Canvas */}
        <div className="xl:col-span-8 border border-white/10 bg-[#0c0c0f] flex flex-col">
          <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                World Tree Command Center
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Verified projection of the sovereign authority chain and 25-Knight execution swarm
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#16161a] border border-white/10 rounded">
              <button
                type="button"
                onClick={() => setProjectionMode('spatial')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  projectionMode === 'spatial'
                    ? 'bg-[#d4af37] text-[#050505]'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Spatial Lattice
              </button>
              <button
                type="button"
                onClick={() => setProjectionMode('matrix')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  projectionMode === 'matrix'
                    ? 'bg-[#d4af37] text-[#050505]'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Roster Matrix
              </button>
            </div>
          </div>

          {/* Division Filter Toolbar */}
          <div className="px-5 py-3 border-b border-white/10 flex items-center gap-2 overflow-x-auto">
            {DIVISIONS.map((div) => {
              const active = division === div;
              return (
                <button
                  key={div}
                  type="button"
                  onClick={() => setDivision(div)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white/12 text-white border border-white/20'
                      : 'text-neutral-400 hover:text-neutral-200 border border-transparent'
                  }`}
                >
                  {div}
                </button>
              );
            })}
          </div>

          {projectionMode === 'spatial' ? (
            <div className="relative flex-1 min-h-[420px] p-4 flex items-center justify-center bg-[radial-gradient(circle_at_center,rgba(212,175,55,0.06)_0%,rgba(5,5,5,0)_68%)]">
              <svg
                viewBox="0 0 100 100"
                className="w-full max-w-[560px] h-auto aspect-square select-none"
                role="img"
                aria-label="World Tree Knight Topology Lattice"
              >
                {/* Concentric 24D Leech Lattice Guide Rings */}
                <circle cx="50" cy="50" r="18" fill="none" stroke="rgba(212,175,55,0.18)" strokeWidth="0.3" strokeDasharray="1.2 1.2" />
                <circle cx="50" cy="50" r="32" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="0.25" />
                <circle cx="50" cy="50" r="45" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="0.25" strokeDasharray="0.8 1.4" />

                {/* Authority Chain Hexagon Links */}
                <polygon
                  points="50,18 76,34 76,66 50,82 24,66 24,34"
                  fill="rgba(212,175,55,0.03)"
                  stroke="rgba(212,175,55,0.35)"
                  strokeWidth="0.35"
                />

                {/* Radial Links from Core to Outer Knights */}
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

                {/* Interactive Knight Nodes */}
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
                        stroke="#050505"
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

        {/* Right Node Inspector & Quick Workspace Jumps */}
        <aside className="xl:col-span-4 border border-white/10 bg-[#0d0d10] flex flex-col justify-between">
          <div className="p-6 space-y-5">
            <div className="flex items-center justify-between text-xs font-mono text-neutral-400">
              <span>Node Inspector</span>
              <span>{selectedKnight?.layer}</span>
            </div>

            {selectedKnight ? (
              <div className="space-y-4">
                <div>
                  <h3 className="font-display text-xl font-semibold text-white">
                    {selectedKnight.name}
                  </h3>
                  <div className="mt-1 text-xs text-neutral-400">
                    {selectedKnight.role} · {selectedKnight.division}
                  </div>
                </div>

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
              <p className="text-sm text-neutral-400">Select a node in the lattice to inspect.</p>
            )}
          </div>

          <div className="p-6 border-t border-white/10 space-y-2.5">
            <div className="text-xs font-mono text-neutral-400 mb-2">Ecosystem Surfaces</div>
            <button
              type="button"
              onClick={() => onNavigate('excalibur')}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded transition-colors cursor-pointer"
            >
              <span>Open Excalibur Approval Gate</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#d4af37]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('bifrost')}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded transition-colors cursor-pointer"
            >
              <span>Inspect Bifrost Bridge Topology</span>
              <Compass className="w-3.5 h-3.5 text-[#d4af37]" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('kba')}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded transition-colors cursor-pointer"
            >
              <span>Enter KBA Executive Suite</span>
              <Layers className="w-3.5 h-3.5 text-[#d4af37]" />
            </button>
          </div>
        </aside>
      </section>

      {/* Binding Authority Chain Strip */}
      <section className="border border-white/10 bg-[#0c0c0f] p-5">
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
            <div key={step.name} className="border border-white/10 bg-[#121216] p-3">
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
