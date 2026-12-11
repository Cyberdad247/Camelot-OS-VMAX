import { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  Database,
  GitBranch,
  Layers,
  Menu,
  Network,
  Server,
  Shield,
  X,
} from 'lucide-react';
import type { EcosystemSnapshot, SovereignClientSession } from './shared/types.ts';
import { WorldTreeView } from './components/WorldTreeView.tsx';
import { ExcaliburView } from './components/ExcaliburView.tsx';
import { BifrostView } from './components/BifrostView.tsx';
import { KbaExecutiveView } from './components/KbaExecutiveView.tsx';
import { CloudBrainLedgerView } from './components/CloudBrainLedgerView.tsx';
import { CartridgeVaultView } from './components/CartridgeVaultView.tsx';
import { VpsControlPlaneView } from './components/VpsControlPlaneView.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';

type WorkspaceView = 'worldtree' | 'excalibur' | 'bifrost' | 'vps' | 'kba' | 'cloudbrain' | 'vault';

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  section: string;
  icon: typeof Network;
}> = [
  { id: 'worldtree', label: 'World Tree', section: 'Command Center', icon: Network },
  { id: 'excalibur', label: 'Excalibur Gate', section: 'Bio-Auth · Authority Chain', icon: Shield },
  { id: 'bifrost', label: 'Bifrost Bridge', section: 'Realms · Edge Nodes', icon: GitBranch },
  { id: 'vps', label: 'VPS Control Plane', section: 'Shadow · Epoch · Crystal', icon: Server },
  { id: 'vault', label: 'Cartridge Vault', section: 'Enterprises · Guild Board', icon: Layers },
  { id: 'kba', label: 'KBA Executive', section: 'Kickbox Audio Cartridge', icon: Briefcase },
  {
    id: 'cloudbrain',
    label: '2-Mind CloudBrain',
    section: 'NotebookLM · Open-Notebooks · HTMX',
    icon: Database,
  },
];

const SNAPSHOT_CACHE_KEY = 'camelot_ecosystem_snapshot_v6';

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('worldtree');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<EcosystemSnapshot | null>(null);
  // Held strictly in React memory (never localStorage/sessionStorage)
  const [sovereignSession, setSovereignSession] = useState<SovereignClientSession | null>(null);
  const [streamState, setStreamState] = useState<'Connecting' | 'Projected' | 'Cached'>('Connecting');
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res = await fetch('/api/ecosystem/snapshot');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as EcosystemSnapshot;
      setSnapshot(data);
      setLoadError(null);
      try {
        localStorage.setItem(SNAPSHOT_CACHE_KEY, JSON.stringify(data));
      } catch {
        // ignore quota limits
      }
    } catch (err) {
      // Fall back to last cached snapshot when offline
      try {
        const cached = localStorage.getItem(SNAPSHOT_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as EcosystemSnapshot;
          if (
            parsed?.twinBrain &&
            parsed?.nodes &&
            parsed?.cartridges &&
            parsed?.authSummary &&
            parsed?.authorityCertificate &&
            parsed?.shadowSessions &&
            parsed?.vpsAspects &&
            parsed?.inferenceRouting
          ) {
            setSnapshot(parsed);
            setStreamState('Cached');
            return;
          }
        }
      } catch {
        // ignore parse errors
      }
      setLoadError(err instanceof Error ? err.message : 'Unable to reach Cybertronia Hub');
    }
  }, []);

  const handleSealVault = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (sovereignSession?.leaseId) {
        headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
        headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
      }
      await fetch('/api/auth/seal', { method: 'POST', headers });
    } finally {
      setSovereignSession(null);
      await fetchSnapshot();
    }
  }, [sovereignSession, fetchSnapshot]);

  useEffect(() => {
    void fetchSnapshot();

    const source = new EventSource('/api/events/stream');
    source.addEventListener('projection', (event) => {
      try {
        const parsed = JSON.parse((event as MessageEvent).data) as {
          snapshot: EcosystemSnapshot;
        };
        if (parsed.snapshot) {
          setSnapshot(parsed.snapshot);
          setStreamState('Projected');
          setLoadError(null);
          try {
            localStorage.setItem(SNAPSHOT_CACHE_KEY, JSON.stringify(parsed.snapshot));
          } catch {
            // ignore
          }
        }
      } catch {
        // ignore malformed frames
      }
    });

    source.onerror = () => {
      setStreamState('Cached');
    };

    return () => {
      source.close();
    };
  }, [fetchSnapshot]);

  const currentNav = NAV_ITEMS.find((item) => item.id === activeView) ?? NAV_ITEMS[0];
  const pendingCount =
    snapshot?.missions.filter((m) => m.truthState === 'pending_approval').length ?? 0;

  return (
    <div className="min-h-screen bg-[#050505] text-[#f5f5f5] flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-white/10 bg-[#08080a]">
        <div className="h-16 px-6 flex items-center border-b border-white/10">
          <button
            type="button"
            onClick={() => setActiveView('worldtree')}
            className="font-display text-base font-semibold tracking-wider text-white whitespace-nowrap cursor-pointer"
          >
            CAMELOT-OS
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1" aria-label="Ecosystem Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/10 text-white font-medium'
                    : 'text-neutral-400 hover:text-neutral-100 hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#d4af37]' : 'text-neutral-500'}`}
                  />
                  {item.label}
                </span>
                {item.id === 'excalibur' && pendingCount > 0 && (
                  <span className="font-mono text-xs text-[#d4af37] tabular-nums">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-5 border-t border-white/10 text-xs font-mono text-neutral-500 space-y-1">
          <div className="flex items-center justify-between text-neutral-300">
            <span>Cybertronia Hub</span>
            <span className={sovereignSession ? 'text-emerald-400' : 'text-neutral-500'}>
              {sovereignSession ? 'Lease Active' : 'Sealed'}
            </span>
          </div>
          <div>Projection: {streamState}</div>
          <div className="tabular-nums">
            Baseline {snapshot?.hub.version ?? 'v2.0.0'} · Epoch{' '}
            {snapshot?.hub.authorityEpoch ?? 14}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[#08080a] border-r border-white/10 flex flex-col">
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
              <span className="font-display text-base font-semibold tracking-wider text-white">
                CAMELOT-OS
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded text-sm cursor-pointer ${
                      active ? 'bg-white/10 text-white font-medium' : 'text-neutral-400'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${active ? 'text-[#d4af37]' : 'text-neutral-500'}`}
                    />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
          <button
            type="button"
            aria-label="Dismiss menu backdrop"
            className="flex-1 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, Install PWA + New Proposal on right */}
        <header className="h-16 px-5 lg:px-8 border-b border-white/10 bg-[#08080a] flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-neutral-400 hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs font-mono text-neutral-400 truncate">
              <span>Camelot Ecosystem</span>
              <span className="mx-2 text-neutral-600">/</span>
              <span className="text-white">{currentNav.label}</span>
              <span className="hidden sm:inline text-neutral-600 mx-2">/</span>
              <span className="hidden sm:inline text-neutral-500">{currentNav.section}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            {activeView !== 'excalibur' && (
              <button
                type="button"
                onClick={() => setActiveView('excalibur')}
                className="px-3.5 py-2 text-xs font-semibold text-[#050505] bg-[#d4af37] hover:bg-[#e1be4d] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                New Proposal
              </button>
            )}
          </div>
        </header>

        {/* Viewport Workspace */}
        <main className="flex-1 p-5 lg:p-8 max-w-[1440px] w-full mx-auto">
          {loadError && !snapshot ? (
            <div className="border border-rose-500/30 bg-rose-950/20 p-6 text-sm text-rose-200 space-y-3">
              <div>Unable to load authoritative ecosystem snapshot: {loadError}</div>
              <button
                type="button"
                onClick={() => void fetchSnapshot()}
                className="px-3.5 py-2 text-xs font-medium bg-white/10 hover:bg-white/15 text-white rounded cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          ) : !snapshot ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-24 bg-[#121216] border border-white/10" />
              <div className="h-96 bg-[#121216] border border-white/10" />
            </div>
          ) : (
            <>
              {activeView === 'worldtree' && (
                <WorldTreeView snapshot={snapshot} onNavigate={setActiveView} />
              )}
              {activeView === 'excalibur' && (
                <ExcaliburView
                  snapshot={snapshot}
                  sovereignSession={sovereignSession}
                  onSessionChange={setSovereignSession}
                  onSealVault={handleSealVault}
                  onRefresh={fetchSnapshot}
                />
              )}
              {activeView === 'bifrost' && (
                <BifrostView
                  snapshot={snapshot}
                  sovereignSession={sovereignSession}
                  onNavigateToExcalibur={() => setActiveView('excalibur')}
                  onRefresh={fetchSnapshot}
                />
              )}
              {activeView === 'vps' && (
                <VpsControlPlaneView
                  snapshot={snapshot}
                  sovereignSession={sovereignSession}
                  onNavigateToExcalibur={() => setActiveView('excalibur')}
                  onRefresh={fetchSnapshot}
                />
              )}
              {activeView === 'vault' && (
                <CartridgeVaultView
                  snapshot={snapshot}
                  sovereignSession={sovereignSession}
                  onNavigate={setActiveView}
                  onRefresh={fetchSnapshot}
                />
              )}
              {activeView === 'kba' && (
                <KbaExecutiveView snapshot={snapshot} onRefresh={fetchSnapshot} />
              )}
              {activeView === 'cloudbrain' && (
                <CloudBrainLedgerView snapshot={snapshot} onRefresh={fetchSnapshot} />
              )}
            </>
          )}
        </main>
      </div>

      <OfflineIndicator />
    </div>
  );
}
