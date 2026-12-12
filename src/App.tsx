import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Brain,
  Briefcase,
  Database,
  Film,
  FolderTree,
  Gamepad2,
  GitBranch,
  Globe,
  Layers,
  LayoutDashboard,
  Menu,
  Network,
  QrCode,
  Server,
  Shield,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AccentThemeId,
  EcosystemSnapshot,
  SovereignClientSession,
  WorkspaceSectionId,
} from './shared/types.ts';
import { AvatarKnightForgeView } from './components/AvatarKnightForgeView.tsx';
import { NodeShellHubView } from './components/NodeShellHubView.tsx';
import { WorldTreeView } from './components/WorldTreeView.tsx';
import { ExcaliburView, type ExcaliburCommandMode } from './components/ExcaliburView.tsx';
import { BifrostView } from './components/BifrostView.tsx';
import { KbaExecutiveView } from './components/KbaExecutiveView.tsx';
import { CloudBrainLedgerView } from './components/CloudBrainLedgerView.tsx';
import { CartridgeVaultView } from './components/CartridgeVaultView.tsx';
import { VpsControlPlaneView } from './components/VpsControlPlaneView.tsx';
import { MultivoiceMerlinView } from './components/MultivoiceMerlinView.tsx';
import { PortfolioAdminHubView } from './components/PortfolioAdminHubView.tsx';
import { PublicPortfolioView } from './components/PublicPortfolioView.tsx';
import { IcmWorkspaceHubView } from './components/IcmWorkspaceHubView.tsx';
import { CreativeMediaStudioView } from './components/CreativeMediaStudioView.tsx';
import { CitadelDefender3DView } from './components/CitadelDefender3DView.tsx';
import { GeminiIntelligenceHubView } from './components/GeminiIntelligenceHubView.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { BRAND_LOGO_IMG, CITADEL_BG_IMG, CROWN_FAVICON_IMG } from './assets/brandAssets.ts';

interface ViewMeta {
  id: WorkspaceSectionId;
  label: string;
  section: string;
  icon: typeof Network;
}

const VIEW_META: Record<WorkspaceSectionId, ViewMeta> = {
  icm: {
    id: 'icm',
    label: 'ICM Folder Hub',
    section: 'AGENTS.md · Stages · Walk Test',
    icon: FolderTree,
  },
  portfolio: {
    id: 'portfolio',
    label: 'Portfolio & Admin CMS',
    section: 'Public Showcase · Payments · SSI',
    icon: LayoutDashboard,
  },
  worldtree: {
    id: 'worldtree',
    label: 'Knight Cards & Tree',
    section: '18 3D-Backed Profiles · Lattice',
    icon: Network,
  },
  forge: {
    id: 'forge',
    label: '3D Knight Forge',
    section: 'Avatar Knight · Node Orbit',
    icon: Sparkles,
  },
  media: {
    id: 'media',
    label: 'Creative & Worlds',
    section: 'Editable Layers · Video · Lyria · Genie 4',
    icon: Film,
  },
  citadel3d: {
    id: 'citadel3d',
    label: '3D Citadel Game',
    section: 'Three.js Defender · PBR Studio',
    icon: Gamepad2,
  },
  voice: {
    id: 'voice',
    label: 'Voice & Live Comms',
    section: 'TTS · Live Voice · Translate · Transcribe',
    icon: AudioLines,
  },
  excalibur: {
    id: 'excalibur',
    label: 'Excalibur Command',
    section: "Defense Grid · ARTEX · Gate · Merlin's Forge",
    icon: Shield,
  },
  vps: {
    id: 'vps',
    label: 'VPS & Colab GPU',
    section: 'Colab MCP GPU · Harness · CLI · Shadow',
    icon: Server,
  },
  bifrost: {
    id: 'bifrost',
    label: 'Bifrost Bridge',
    section: 'Realms · 4-Router Mesh',
    icon: GitBranch,
  },
  shell: {
    id: 'shell',
    label: 'Node Shell & Passport',
    section: 'Modular HUD · Hardware · QR',
    icon: SlidersHorizontal,
  },
  intelligence: {
    id: 'intelligence',
    label: 'Gemini Intelligence',
    section: 'Chat · Search · Maps · Research · Docs · Decisions · Embeddings',
    icon: Brain,
  },
  vault: {
    id: 'vault',
    label: 'Cartridge Vault',
    section: 'Enterprises · Guild Board · FindSkills',
    icon: Layers,
  },
  kba: {
    id: 'kba',
    label: 'KBA Executive',
    section: 'HITL · Transcribe · Nanobots',
    icon: Briefcase,
  },
  cloudbrain: {
    id: 'cloudbrain',
    label: '2-Mind CloudBrain',
    section: 'NotebookLM · Open-Notebooks · HTMX',
    icon: Database,
  },
};

interface NavPillar {
  id: string;
  label: string;
  caption: string;
  icon: typeof Network;
  views: WorkspaceSectionId[];
}

const NAV_PILLARS: NavPillar[] = [
  {
    id: 'pillar_icm',
    label: 'ICM Folder Hub',
    caption: 'AGENTS.md · Stages · Walk Test',
    icon: FolderTree,
    views: ['icm'],
  },
  {
    id: 'pillar_portfolio',
    label: 'Portfolio & Brand',
    caption: 'Showcase · Leads · Payments',
    icon: LayoutDashboard,
    views: ['portfolio'],
  },
  {
    id: 'pillar_knights',
    label: 'Knights & 3D Studio',
    caption: 'Tree · 3D · Media · Worlds · Live',
    icon: Sparkles,
    views: ['worldtree', 'forge', 'media', 'citadel3d', 'voice'],
  },
  {
    id: 'pillar_excalibur',
    label: 'Excalibur Command',
    caption: 'Defense · ARTEX · Bio-Auth · Forge',
    icon: Shield,
    views: ['excalibur'],
  },
  {
    id: 'pillar_compute',
    label: 'Compute & Mesh',
    caption: 'Colab GPU · Bifrost · Shell',
    icon: Server,
    views: ['vps', 'bifrost', 'shell'],
  },
  {
    id: 'pillar_vault',
    label: 'Vault & Memory',
    caption: 'Gemini Hub · Vault · KBA · Cloud',
    icon: Layers,
    views: ['intelligence', 'vault', 'kba', 'cloudbrain'],
  },
];

const ACCENT_HEX: Record<AccentThemeId, string> = {
  'obsidian-gold': '#d4af37',
  'spire-emerald': '#10b981',
  'basalt-platinum': '#cbd5e1',
};

const SNAPSHOT_CACHE_KEY = 'camelot_ecosystem_snapshot_v16';

export default function App() {
  const [shellMode, setShellMode] = useState<'admin' | 'public'>('admin');
  const [shellFading, setShellFading] = useState(false);
  const shellTimerRef = useRef<number | null>(null);
  const [activeView, setActiveView] = useState<WorkspaceSectionId>('icm');
  const [excaliburInitialMode, setExcaliburInitialMode] =
    useState<ExcaliburCommandMode>('defense_grid');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<EcosystemSnapshot | null>(null);

  const switchShellMode = useCallback(
    (targetMode: 'admin' | 'public', nextAdminView?: WorkspaceSectionId) => {
      if (shellTimerRef.current !== null) {
        window.clearTimeout(shellTimerRef.current);
        shellTimerRef.current = null;
      }
      if (targetMode === shellMode) {
        if (nextAdminView) setActiveView(nextAdminView);
        return;
      }
      const prefersReducedMotion = window.matchMedia?.(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      if (prefersReducedMotion) {
        if (nextAdminView) setActiveView(nextAdminView);
        setShellMode(targetMode);
        window.scrollTo({ top: 0 });
        return;
      }
      setShellFading(true);
      shellTimerRef.current = window.setTimeout(() => {
        if (nextAdminView) setActiveView(nextAdminView);
        setShellMode(targetMode);
        window.scrollTo({ top: 0 });
        // Allow React one frame to mount the new shell before lifting opacity
        window.requestAnimationFrame(() => {
          setShellFading(false);
        });
        shellTimerRef.current = null;
      }, 190);
    },
    [shellMode],
  );

  useEffect(() => {
    return () => {
      if (shellTimerRef.current !== null) {
        window.clearTimeout(shellTimerRef.current);
      }
    };
  }, []);
  // Held strictly in React memory (never localStorage/sessionStorage)
  const [sovereignSession, setSovereignSession] = useState<SovereignClientSession | null>(null);
  const [streamState, setStreamState] = useState<'Connecting' | 'Projected' | 'Cached'>('Connecting');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [passportBanner, setPassportBanner] = useState<{
    tone: 'ok' | 'warn';
    text: string;
  } | null>(null);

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
            parsed?.inferenceRouting &&
            parsed?.voicePersonas &&
            parsed?.merlinDags &&
            parsed?.hypervisor &&
            parsed?.kbaNanobots &&
            parsed?.nodeShell &&
            parsed?.nodePassports &&
            parsed?.merlinForge &&
            parsed?.portfolioCms &&
            parsed?.colabMcp?.session &&
            parsed?.icmWorkspace?.files &&
            parsed?.icmWorkspace?.stages &&
            parsed?.artex?.tasks &&
            parsed?.findSkills &&
            Array.isArray(parsed.portfolioCms.categories) &&
            Array.isArray(parsed.portfolioCms.education) &&
            Array.isArray(parsed.portfolioCms.certifications) &&
            Array.isArray(parsed.portfolioCms.socialLinks) &&
            Array.isArray(parsed.portfolioCms.profile?.journeyMilestones)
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

  // Auto-claim Cross-Hardware Deep-Link (?passport=<id>) on boot
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const passportId = params.get('passport');
    if (!passportId) return;

    const cleanUrl = () => {
      const nextUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    };

    const claimPassport = async () => {
      try {
        const deviceHint =
          window.innerWidth < 768
            ? 'Mobile PWA Terminal'
            : navigator.platform || 'Cross-Hardware Workstation';
        const res = await fetch('/api/node-shell/passports/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            passportId,
            applyToShell: true,
            enrollDevice: {
              name: `${deviceHint} (Deep-Link)`,
              role: 'Cross-Hardware Paired Node Shell',
            },
          }),
        });
        const data = await res.json();
        if (res.ok && data.valid) {
          setPassportBanner({
            tone: 'ok',
            text: `Verified Ed25519 Passport ${passportId} — hydrated ${data.nodeShell?.avatar?.name || 'Avatar Knight'} and enrolled this hardware node.`,
          });
          setActiveView('forge');
          await fetchSnapshot();
        } else {
          setPassportBanner({
            tone: 'warn',
            text: data.reason || `Passport ${passportId} could not be verified.`,
          });
        }
      } catch (err) {
        setPassportBanner({
          tone: 'warn',
          text: err instanceof Error ? err.message : 'Passport handoff failed.',
        });
      } finally {
        cleanUrl();
      }
    };

    void claimPassport();
  }, [fetchSnapshot]);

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

  const enabledSectionSet = useMemo(() => {
    const enabled = snapshot?.nodeShell?.enabledSections;
    if (!enabled || enabled.length === 0) {
      return new Set<WorkspaceSectionId>(Object.keys(VIEW_META) as WorkspaceSectionId[]);
    }
    const set = new Set<WorkspaceSectionId>(enabled);
    set.add('icm');
    set.add('shell');
    return set;
  }, [snapshot?.nodeShell?.enabledSections]);

  const visiblePillars = useMemo(() => {
    return NAV_PILLARS.map((pillar) => ({
      ...pillar,
      visibleViews: pillar.views.filter((v) => enabledSectionSet.has(v)),
    })).filter((pillar) => pillar.visibleViews.length > 0);
  }, [enabledSectionSet]);

  // If user disables the currently active section, redirect safely to ICM Hub
  useEffect(() => {
    if (!snapshot?.nodeShell?.enabledSections) return;
    if (!enabledSectionSet.has(activeView)) {
      setActiveView('icm');
    }
  }, [snapshot?.nodeShell?.enabledSections, enabledSectionSet, activeView]);

  const currentViewMeta = VIEW_META[activeView] ?? VIEW_META.icm;
  const activePillar =
    visiblePillars.find((pillar) => pillar.visibleViews.includes(activeView)) ??
    visiblePillars[0];
  const pendingCount =
    snapshot?.missions.filter((m) => m.truthState === 'pending_approval').length ?? 0;
  const icmWalkSummary = snapshot?.icmWorkspace?.latestWalkTest;
  const accentHex = ACCENT_HEX[snapshot?.nodeShell?.accentTheme ?? 'obsidian-gold'];
  const compactHud = snapshot?.nodeShell?.compactHud ?? false;

  if (shellMode === 'public' && snapshot) {
    return (
      <div
        key="shell-public"
        className={`transition-opacity duration-200 ease-out ${
          shellFading ? 'opacity-0 pointer-events-none' : 'animate-page-fade-enter opacity-100'
        }`}
      >
        <PublicPortfolioView
          snapshot={snapshot}
          onSwitchToAdmin={() => switchShellMode('admin', 'portfolio')}
          onRefresh={fetchSnapshot}
        />
        <OfflineIndicator />
      </div>
    );
  }

  return (
    <div
      key="shell-admin"
      className={`relative min-h-screen bg-[#080b10] text-[#f5f5f5] flex transition-opacity duration-200 ease-out ${
        shellFading ? 'opacity-0 pointer-events-none' : 'animate-page-fade-enter opacity-100'
      }`}
    >
      {/* Knights of the Round Architectural Workspace Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#080b10]"
      >
        <img
          src={CITADEL_BG_IMG}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-[0.28] select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080b10]/80 via-[#080b10]/68 to-[#080b10]/90" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_15%,#080b10_85%)] opacity-65" />
      </div>

      {/* Obsidian Spire Desktop Sidebar */}
      <aside className="relative z-10 hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-white/10 bg-[#0a0e15]/92 backdrop-blur-md">
        <div className="px-4 py-3.5 flex items-center justify-between gap-2.5 border-b border-white/10">
          <button
            type="button"
            onClick={() => setActiveView('icm')}
            className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
          >
            <div className="w-10 h-10 shrink-0 overflow-hidden border border-[#d4af37]/40 bg-[#080b10] transition-colors group-hover:border-[#d4af37]">
              <img
                src={BRAND_LOGO_IMG}
                alt="Invisioned Marketing — Agentic Systems Consulting"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top scale-105"
              />
            </div>
            <div className="min-w-0">
              <div className="font-display text-sm font-semibold tracking-wider text-white whitespace-nowrap truncate">
                CAMELOT-OS
              </div>
              <div className="font-mono text-[10px] tracking-[0.14em] text-[#d4af37]/90 uppercase truncate">
                Invisioned Marketing
              </div>
            </div>
          </button>
        </div>

        <nav className="flex-1 p-3.5 space-y-1.5 overflow-y-auto" aria-label="Obsidian Spire Pillar Navigation">
          <div className="px-2.5 pb-1 text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-500">
            ICM Folder + 5 Pillars
          </div>
          {visiblePillars.map((pillar) => {
            const Icon = pillar.icon;
            const active = pillar.visibleViews.includes(activeView);
            return (
              <button
                key={pillar.id}
                type="button"
                onClick={() => {
                  if (!active) {
                    setActiveView(pillar.visibleViews[0]);
                  }
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 ${
                  compactHud ? 'py-2' : 'py-2.5'
                } text-left transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#121924] text-white border-white/15'
                    : 'text-neutral-400 hover:text-neutral-100 hover:bg-white/[0.03] border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={{ color: active ? accentHex : '#737b8a' }}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium leading-tight whitespace-nowrap truncate">
                      {pillar.label}
                    </span>
                    <span className="block text-[10px] font-mono text-neutral-500 truncate mt-0.5">
                      {pillar.caption}
                    </span>
                  </span>
                </span>
                {pillar.id === 'pillar_icm' && icmWalkSummary && (
                  <span
                    className={`font-mono text-[10px] tabular-nums shrink-0 ${
                      icmWalkSummary.allPassed ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {icmWalkSummary.passed}/{icmWalkSummary.total}
                  </span>
                )}
                {pillar.id === 'pillar_excalibur' && pendingCount > 0 && (
                  <span className="font-mono text-xs tabular-nums shrink-0" style={{ color: accentHex }}>
                    {pendingCount}
                  </span>
                )}
                {pillar.visibleViews.length > 1 && (
                  <span className="font-mono text-[10px] text-neutral-500 tabular-nums shrink-0">
                    {pillar.visibleViews.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active Forged Avatar Knight Identity Footer */}
        <div className="p-4 border-t border-white/10 bg-[#080b10]/90 text-xs space-y-2.5">
          {snapshot?.nodeShell && (
            <button
              type="button"
              onClick={() => setActiveView('forge')}
              className="w-full flex items-center gap-3 text-left p-2 bg-[#0d1219]/90 border border-white/10 hover:border-white/25 transition-colors cursor-pointer"
            >
              <div
                className="w-9 h-9 shrink-0 flex items-center justify-center font-mono text-xs font-semibold bg-[#080b10] border"
                style={{ borderColor: accentHex, color: accentHex }}
              >
                {snapshot.nodeShell.avatar.emblemCode}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-white truncate">
                  {snapshot.nodeShell.avatar.name}
                </div>
                <div className="text-[10px] font-mono text-neutral-400 truncate">
                  {snapshot.nodeShell.nodeLabel}
                </div>
              </div>
            </button>
          )}

          <div className="font-mono text-[11px] text-neutral-500 space-y-1 px-0.5">
            <div className="flex items-center justify-between text-neutral-300">
              <span className="flex items-center gap-1.5">
                <img
                  src={CROWN_FAVICON_IMG}
                  alt="Camelot-OS Sovereign Crest"
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 object-cover border border-[#d4af37]/30 shrink-0"
                />
                <span>Cybertronia Hub</span>
              </span>
              <span className={sovereignSession ? 'text-emerald-400' : 'text-neutral-500'}>
                {sovereignSession ? 'Lease Active' : 'Sealed'}
              </span>
            </div>
            <div>Projection: {streamState}</div>
            <div className="tabular-nums">
              {snapshot?.nodes.length ?? 0} Nodes · Epoch {snapshot?.hub.authorityEpoch ?? 14}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Obsidian Spire Drawer Modal */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Camelot-OS Navigation Drawer"
        >
          <div className="relative w-72 overflow-hidden bg-[#0a0e15] border-r border-[#d4af37]/30 flex flex-col">
            <img
              src={CITADEL_BG_IMG}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-[0.22] select-none"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#080b10]/92 via-[#0a0e15]/88 to-[#080b10]/96"
            />
            <div className="relative z-10 px-4 py-3.5 flex items-center justify-between border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 shrink-0 overflow-hidden border border-[#d4af37]/40 bg-[#080b10]">
                  <img
                    src={BRAND_LOGO_IMG}
                    alt="Invisioned Marketing"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top scale-105"
                  />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-semibold tracking-wider text-white truncate">
                    CAMELOT-OS
                  </div>
                  <div className="font-mono text-[10px] tracking-[0.14em] text-[#d4af37]/90 uppercase truncate">
                    Invisioned Marketing
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="relative z-10 flex-1 p-4 space-y-1.5 overflow-y-auto">
              <div className="px-2 pb-1 text-[10px] font-mono uppercase tracking-[0.16em] text-neutral-500">
                ICM Folder + 5 Pillars
              </div>
              {visiblePillars.map((pillar) => {
                const Icon = pillar.icon;
                const active = pillar.visibleViews.includes(activeView);
                return (
                  <div key={pillar.id} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveView(pillar.visibleViews[0]);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm border cursor-pointer ${
                        active
                          ? 'bg-[#121924]/95 text-white font-medium border-white/15'
                          : 'text-neutral-300 border-transparent hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon
                          className="w-4 h-4 shrink-0"
                          style={{ color: active ? accentHex : '#737b8a' }}
                        />
                        <span className="truncate">{pillar.label}</span>
                      </span>
                      {pillar.visibleViews.length > 1 && (
                        <span className="font-mono text-[10px] text-neutral-500 tabular-nums">
                          {pillar.visibleViews.length}
                        </span>
                      )}
                    </button>
                    {pillar.visibleViews.length > 1 && (
                      <div className="pl-7 space-y-0.5">
                        {pillar.visibleViews.map((subId) => {
                          const meta = VIEW_META[subId];
                          const subActive = activeView === subId;
                          return (
                            <button
                              key={subId}
                              type="button"
                              onClick={() => {
                                setActiveView(subId);
                                setMobileMenuOpen(false);
                              }}
                              className={`w-full text-left px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                                subActive
                                  ? 'text-[#d4af37] bg-[#0d1219]'
                                  : 'text-neutral-400 hover:text-white'
                              }`}
                            >
                              {meta.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
            <div className="relative z-10 px-4 py-3 border-t border-white/10 bg-[#080b10]/80 flex items-center justify-between text-[11px] font-mono text-neutral-400">
              <span className="flex items-center gap-2">
                <img
                  src={CROWN_FAVICON_IMG}
                  alt="Camelot-OS Crown Crest"
                  referrerPolicy="no-referrer"
                  className="w-4 h-4 object-cover border border-[#d4af37]/40 shrink-0"
                />
                <span>Cybertronia Hub</span>
              </span>
              <span className="tabular-nums text-[#d4af37]">
                Epoch {snapshot?.hub.authorityEpoch ?? 14}
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Dismiss menu backdrop"
            className="flex-1 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Obsidian Spire 3-Zone Top Bar Contract */}
        <header className="h-16 px-5 lg:px-8 border-b border-white/10 bg-[#0a0e15]/88 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-neutral-400 hover:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <img
              src={CROWN_FAVICON_IMG}
              alt="Camelot-OS Crown Crest"
              referrerPolicy="no-referrer"
              className="w-5 h-5 shrink-0 object-cover border border-[#d4af37]/40 bg-[#080b10]"
            />
            <div className="text-xs font-mono text-neutral-400 truncate">
              <span>{activePillar?.label ?? 'ICM Folder Hub'}</span>
              {activePillar && activePillar.visibleViews.length > 1 && (
                <>
                  <span className="mx-2 text-neutral-600">/</span>
                  <span className="text-white">{currentViewMeta.label}</span>
                </>
              )}
              <span className="hidden md:inline text-neutral-600 mx-2">/</span>
              <span className="hidden md:inline text-neutral-500">{currentViewMeta.section}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => switchShellMode('public')}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-cyan-200 border border-[#8b5cf6]/45 bg-[#8b5cf6]/15 hover:bg-[#8b5cf6]/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-cyan-300" />
              Public Portfolio
            </button>
            <PWAInstallButton />
            {activeView !== 'shell' && (
              <button
                type="button"
                onClick={() => setActiveView('shell')}
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#121924] hover:bg-[#1a2433] text-neutral-100 border border-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" style={{ color: accentHex }} />
                Node Passport
              </button>
            )}
            {activeView !== 'excalibur' && (
              <button
                type="button"
                onClick={() => {
                  setExcaliburInitialMode('defense_grid');
                  setActiveView('excalibur');
                }}
                className="px-3.5 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e1be4d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Excalibur Command
              </button>
            )}
          </div>
        </header>

        {passportBanner && (
          <div
            className={`px-5 lg:px-8 py-2.5 text-xs border-b flex items-center justify-between gap-4 ${
              passportBanner.tone === 'ok'
                ? 'bg-emerald-950/35 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-950/35 border-rose-500/30 text-rose-200'
            }`}
          >
            <span>{passportBanner.text}</span>
            <button
              type="button"
              onClick={() => setPassportBanner(null)}
              className="text-neutral-400 hover:text-white cursor-pointer"
              aria-label="Dismiss passport notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Viewport Workspace */}
        <main
          className={`flex-1 w-full mx-auto ${
            activeView === 'forge' || activeView === 'citadel3d'
              ? 'p-4 sm:p-5 max-w-[1600px]'
              : 'p-5 lg:p-8 max-w-[1440px]'
          }`}
        >
          {loadError && !snapshot ? (
            <div className="border border-rose-500/30 bg-rose-950/20 p-6 text-sm text-rose-200 space-y-3">
              <div>Unable to load authoritative ecosystem snapshot: {loadError}</div>
              <button
                type="button"
                onClick={() => void fetchSnapshot()}
                className="px-3.5 py-2 text-xs font-medium bg-white/10 hover:bg-white/15 text-white cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          ) : !snapshot ? (
            <div className="space-y-6">
              <div className="h-24 bg-[#0d1219] border border-white/10" />
              <div className="h-96 bg-[#0d1219] border border-white/10" />
            </div>
          ) : (
            <div className="space-y-5">
              {activePillar && activePillar.visibleViews.length > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label={`${activePillar.label} Sub-Views`}>
                    {activePillar.visibleViews.map((subId) => {
                      const meta = VIEW_META[subId];
                      const SubIcon = meta.icon;
                      const isSelected = activeView === subId;
                      return (
                        <button
                          key={subId}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          onClick={() => setActiveView(subId)}
                          className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                            isSelected
                              ? 'bg-[#121924] text-white border-[#d4af37]/50'
                              : 'bg-[#0b1017] text-neutral-400 border-white/10 hover:text-white hover:border-white/20'
                          }`}
                        >
                          <SubIcon
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: isSelected ? accentHex : '#737b8a' }}
                          />
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[11px] font-mono text-neutral-500 hidden sm:block">
                    {activePillar.label} · {currentViewMeta.section}
                  </div>
                </div>
              )}

              <div key={activeView} className="animate-tab-fade-enter">
                {activeView === 'icm' && (
                  <IcmWorkspaceHubView
                    snapshot={snapshot}
                    sovereignSession={sovereignSession}
                    onRefresh={fetchSnapshot}
                    onNavigateToExcalibur={() => {
                      setExcaliburInitialMode('authority');
                      setActiveView('excalibur');
                    }}
                    onOpenPortfolio={() => setActiveView('portfolio')}
                  />
                )}
                {activeView === 'portfolio' && (
                  <PortfolioAdminHubView
                    snapshot={snapshot}
                    sovereignSession={sovereignSession}
                    onRefresh={fetchSnapshot}
                    onOpenPublicPortfolio={() => switchShellMode('public')}
                    onNavigateToExcalibur={() => {
                      setExcaliburInitialMode('authority');
                      setActiveView('excalibur');
                    }}
                  />
                )}
              {activeView === 'forge' && (
                <AvatarKnightForgeView
                  snapshot={snapshot}
                  onRefresh={fetchSnapshot}
                  onNavigate={setActiveView}
                />
              )}
              {activeView === 'media' && <CreativeMediaStudioView onRefresh={fetchSnapshot} />}
              {activeView === 'citadel3d' && <CitadelDefender3DView />}
              {activeView === 'shell' && (
                <NodeShellHubView
                  snapshot={snapshot}
                  onRefresh={fetchSnapshot}
                  onNavigate={setActiveView}
                />
              )}
              {activeView === 'worldtree' && (
                <WorldTreeView
                  snapshot={snapshot}
                  onNavigate={setActiveView}
                  onRefresh={fetchSnapshot}
                />
              )}
              {activeView === 'voice' && (
                <MultivoiceMerlinView
                  snapshot={snapshot}
                  onRefresh={fetchSnapshot}
                  onNavigateToExcalibur={() => {
                    setExcaliburInitialMode('merlin_forge');
                    setActiveView('excalibur');
                  }}
                />
              )}
              {activeView === 'excalibur' && (
                <ExcaliburView
                  snapshot={snapshot}
                  sovereignSession={sovereignSession}
                  onSessionChange={setSovereignSession}
                  onSealVault={handleSealVault}
                  onRefresh={fetchSnapshot}
                  initialMode={excaliburInitialMode}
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
              {activeView === 'intelligence' && (
                <GeminiIntelligenceHubView snapshot={snapshot} onRefresh={fetchSnapshot} />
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
                <KbaExecutiveView
                  snapshot={snapshot}
                  sovereignSession={sovereignSession}
                  onNavigateToExcalibur={() => setActiveView('excalibur')}
                  onRefresh={fetchSnapshot}
                />
              )}
                {activeView === 'cloudbrain' && (
                  <CloudBrainLedgerView snapshot={snapshot} onRefresh={fetchSnapshot} />
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      <OfflineIndicator />
    </div>
  );
}
