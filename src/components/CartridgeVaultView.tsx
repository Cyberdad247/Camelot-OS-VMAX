import { useState } from 'react';
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  Cpu,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type {
  CartridgeMetadata,
  EcosystemSnapshot,
  GuildContract,
  SovereignClientSession,
  WorkspaceSectionId,
} from '../shared/types.ts';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';
import { FindSkillsDiscoveryPanel } from './FindSkillsDiscoveryPanel.tsx';
import { WORLD_TREE_SANCTUM_IMG } from '../assets/camelotMediaAssets.ts';

interface CartridgeVaultViewProps {
  snapshot: EcosystemSnapshot;
  sovereignSession: SovereignClientSession | null;
  onNavigate: (view: WorkspaceSectionId) => void;
  onRefresh: () => Promise<void>;
}

export function CartridgeVaultView({
  snapshot,
  sovereignSession,
  onNavigate,
  onRefresh,
}: CartridgeVaultViewProps) {
  const isOnline = useOnlineStatus();
  const [tab, setTab] = useState<'cartridges' | 'guild' | 'discovery'>('cartridges');
  const [cartridgeFilter, setCartridgeFilter] = useState<'all' | 'pillar' | 'enterprise'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  const pillarCartridges = snapshot.cartridges.filter((c) => c.kind === 'pillar');
  const enterpriseCartridges = snapshot.cartridges.filter((c) => c.kind !== 'pillar');
  const visibleCartridges =
    cartridgeFilter === 'pillar'
      ? pillarCartridges
      : cartridgeFilter === 'enterprise'
        ? enterpriseCartridges
        : snapshot.cartridges;
  const activeCartridges = snapshot.cartridges.filter((c) => c.status === 'ACTIVE');
  const totalCartridgeRam = activeCartridges.reduce((acc, c) => acc + c.ramFootprintMb, 0);
  const openContracts = snapshot.guildContracts.filter((g) => g.status !== 'SEALED').length;

  const buildLeaseHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sovereignSession?.leaseId) {
      headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
      headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
    }
    return headers;
  };

  const handleToggleCartridge = async (cart: CartridgeMetadata) => {
    if (!isOnline) return;
    setBusyId(cart.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/cartridges/${encodeURIComponent(cart.id)}/toggle`, {
        method: 'POST',
        headers: buildLeaseHeaders(),
      });
      const data = await res.json();
      if (res.ok) {
        setNotice({ tone: 'ok', text: data.receipt?.summary || `Updated ${cart.name}.` });
        await onRefresh();
      } else {
        setNotice({ tone: 'warn', text: data.error || 'Sovereign Lease required.' });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleGuildAction = async (contract: GuildContract, action: 'claim' | 'seal') => {
    if (!isOnline) return;
    setBusyId(contract.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/guild/contracts/${encodeURIComponent(contract.id)}/action`, {
        method: 'POST',
        headers: buildLeaseHeaders(),
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (res.ok) {
        setNotice({ tone: 'ok', text: data.receipt?.summary || `Updated ${contract.title}.` });
        await onRefresh();
      } else {
        setNotice({ tone: 'warn', text: data.error || 'Contract action denied.' });
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-8">
      <WorkspaceHeaderBanner
        compact
        backgroundImage={WORLD_TREE_SANCTUM_IMG}
        kicker="Invisioned Marketing · Cartridge Vault & Guild Board"
        title="Sovereign Cartridge Host & Guild Contracts"
        description="Mount isolated enterprise cartridges within the 4 GB RAM ceiling and seal governed guild service contracts behind Excalibur Bio-Auth."
      />

      {/* Unified Cartridge Host & Enterprise KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border border-white/10 bg-[#0d0d10] divide-y lg:divide-y-0 lg:divide-x divide-white/10">
        <div className="p-5">
          <div className="text-xs font-mono text-neutral-400">Mounted Cartridges</div>
          <div className="mt-1.5 font-display text-2xl font-semibold text-white tabular-nums">
            {activeCartridges.length}{' '}
            <span className="text-sm font-mono text-neutral-500">/ {snapshot.cartridges.length}</span>
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-mono text-neutral-400">Cartridge Footprint</div>
          <div className="mt-1.5 font-display text-2xl font-semibold text-emerald-400 tabular-nums">
            {totalCartridgeRam} MB
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-mono text-neutral-400">Active Guild Contracts</div>
          <div className="mt-1.5 font-display text-2xl font-semibold text-[#d4af37] tabular-nums">
            {openContracts}
          </div>
        </div>
        <div className="p-5 flex flex-col justify-between">
          <div className="text-xs font-mono text-neutral-400">Excalibur Bio-Auth Lease</div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span
              className={`font-mono text-sm font-semibold ${
                sovereignSession ? 'text-emerald-400' : 'text-neutral-400'
              }`}
            >
              {sovereignSession ? 'Lease Active' : 'Vault Sealed'}
            </span>
            {!sovereignSession && (
              <button
                type="button"
                onClick={() => onNavigate('excalibur')}
                className="text-xs font-mono text-[#d4af37] hover:underline cursor-pointer"
              >
                Step-Up →
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Sub-view Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-1 p-1 bg-[#121216] border border-white/10 rounded">
          <button
            type="button"
            onClick={() => setTab('cartridges')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
              tab === 'cartridges'
                ? 'bg-[#d4af37] text-[#050505] font-semibold'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Cartridge Vault &amp; Enterprises
          </button>
          <button
            type="button"
            onClick={() => setTab('guild')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'guild'
                ? 'bg-[#d4af37] text-[#050505] font-semibold'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Sovereign Guild Contracts
          </button>
          <button
            type="button"
            onClick={() => setTab('discovery')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'discovery'
                ? 'bg-[#d4af37] text-[#050505] font-semibold'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            Skill Discovery (FindSkills)
          </button>
        </div>

        <div className="text-xs font-mono text-neutral-500">
          Unified Risk Taxonomy L0–L5 · Server-Authoritative SSE Projection
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-3 border text-xs font-mono ${
            notice.tone === 'warn'
              ? 'border-rose-500/35 bg-rose-950/20 text-rose-200'
              : 'border-white/10 bg-[#121216] text-neutral-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* TAB 1: UNIFIED PILLAR & ENTERPRISE CARTRIDGE VAULT */}
      {tab === 'cartridges' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#121216] border border-white/10">
              {(
                [
                  { id: 'all', label: `All Cartridges (${snapshot.cartridges.length})` },
                  { id: 'pillar', label: `Pillar Cartridges (${pillarCartridges.length})` },
                  { id: 'enterprise', label: `Enterprise (${enterpriseCartridges.length})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCartridgeFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                    cartridgeFilter === f.id
                      ? 'bg-[#1c2433] text-white border border-[#d4af37]/50'
                      : 'text-neutral-400 hover:text-white border border-transparent'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="text-xs font-mono text-neutral-400">
              Synchronized live with Sidebar Cartridge Rack · Core Pillars (SLOT-01, SLOT-04) Pinned
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {visibleCartridges.map((cart) => {
              const isLocked = cart.status === 'LOCKED';
              const isActive = cart.status === 'ACTIVE';
              const isPinned = Boolean(cart.pinned);
              const isBusy = busyId === cart.id;
              const statusTone = isActive
                ? 'text-emerald-400'
                : isLocked
                  ? 'text-rose-400'
                  : 'text-[#d4af37]';

              return (
                <article
                  key={cart.id}
                  className="border border-white/10 bg-[#0c0c0f] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-mono text-neutral-400 tabular-nums">
                        {cart.slotCode || cart.code} · {cart.kind === 'pillar' ? 'Pillar' : 'Enterprise'} · Risk{' '}
                        {cart.riskTier}
                        {cart.worldTreeLevel ? ` · ${cart.worldTreeLevel}` : ''}
                      </div>
                      <span className={`text-xs font-mono font-semibold shrink-0 ${statusTone}`}>
                        {isPinned ? 'PINNED' : cart.status}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-display text-base font-semibold text-white">{cart.name}</h3>
                      <div className="text-xs font-mono text-[#d4af37] mt-0.5">
                        {cart.enterprise} · v{cart.version}
                      </div>
                    </div>

                    <p className="text-xs text-neutral-300 leading-relaxed">{cart.description}</p>

                    <div className="text-[11px] font-mono text-neutral-500 flex items-center justify-between pt-2 border-t border-white/5">
                      <span>{cart.category}</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Cpu className="w-3 h-3" />
                        {cart.ramFootprintMb} MB
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
                    {isPinned ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono text-neutral-400">
                        <Lock className="w-3.5 h-3.5 text-[#d4af37]" />
                        Pinned Core Substrate
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy || !isOnline}
                        onClick={() => void handleToggleCartridge(cart)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                          isLocked
                            ? 'border-[#d4af37]/50 text-[#d4af37] hover:bg-[#d4af37]/10'
                            : isActive
                              ? 'border-white/15 text-neutral-300 hover:border-rose-400/40 hover:text-rose-200'
                              : 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/40'
                        }`}
                      >
                        {isLocked ? (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            Unlock &amp; Mount
                          </>
                        ) : isActive ? (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            {cart.kind === 'pillar' ? 'Eject Pillar' : 'Set Standby'}
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Mount Active
                          </>
                        )}
                      </button>
                    )}

                    {cart.targetView && cart.targetView !== 'vault' && isActive && (
                      <button
                        type="button"
                        onClick={() => onNavigate(cart.targetView!)}
                        className="inline-flex items-center gap-1 text-xs font-mono text-neutral-300 hover:text-white cursor-pointer whitespace-nowrap"
                      >
                        Open Surface
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 2: SOVEREIGN GUILD CONTRACTS (MIDAS LOOP / 1VIZION / HEAD ARTWORKS) */}
      {tab === 'guild' && (
        <section className="border border-white/10 bg-[#0c0c0f] divide-y divide-white/10">
          {snapshot.guildContracts.map((contract) => {
            const isBusy = busyId === contract.id;
            const statusTone =
              contract.status === 'SEALED'
                ? 'text-emerald-400'
                : contract.status === 'CLAIMED'
                  ? 'text-[#d4af37]'
                  : 'text-sky-400';

            return (
              <article key={contract.id} className="p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-neutral-400">
                      {contract.id} · {contract.sponsor} · {contract.difficulty} · Est.{' '}
                      {contract.timeEstimate} · Knight {contract.assignedKnight}
                    </div>
                    <h3 className="mt-1 font-display text-base font-semibold text-white">
                      {contract.title}
                    </h3>
                  </div>
                  <div className="text-right font-mono text-xs">
                    <div className={`font-semibold ${statusTone}`}>{contract.status}</div>
                    <div className="text-neutral-400 mt-0.5">{contract.payout}</div>
                  </div>
                </div>

                <ol className="space-y-1.5 text-xs text-neutral-300 list-decimal list-inside">
                  {contract.dagSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/5">
                  <div className="text-xs font-mono text-neutral-500">
                    {contract.receiptHash ? (
                      <span className="text-emerald-400">
                        Sealed Provenance Receipt: {contract.receiptHash}
                      </span>
                    ) : (
                      <span>Sealing requires active Excalibur Bio-Auth Lease</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {contract.status === 'OPEN' && (
                      <button
                        type="button"
                        disabled={isBusy || !isOnline}
                        onClick={() => void handleGuildAction(contract, 'claim')}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] disabled:opacity-40 text-[#050505] rounded transition-colors cursor-pointer"
                      >
                        Claim Contract
                      </button>
                    )}
                    {contract.status === 'CLAIMED' && (
                      <button
                        type="button"
                        disabled={isBusy || !isOnline}
                        onClick={() => void handleGuildAction(contract, 'seal')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Seal with Sovereign Lease
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* TAB 3: HARDENED FINDSKILLS DISCOVERY & EXCALIBUR-GATED INTAKE */}
      {tab === 'discovery' && (
        <FindSkillsDiscoveryPanel
          snapshot={snapshot}
          sovereignSession={sovereignSession}
          onRefresh={onRefresh}
          onNavigate={onNavigate}
          onJumpToCartridges={() => setTab('cartridges')}
        />
      )}
    </div>
  );
}
