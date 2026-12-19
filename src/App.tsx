import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Brain,
  Briefcase,
  Clapperboard,
  Database,
  Film,
  FolderTree,
  Gamepad2,
  GitBranch,
  HardDrive,
  Layers,
  LayoutDashboard,
  Network,
  Server,
  Shield,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AccentThemeId,
  Auth2OperatorSession,
  CartridgeId,
  CartridgeMetadata,
  EcosystemSnapshot,
  EmpireTenantDirectoryItem,
  EmpireTenantProfile,
  EmpireTenantSession,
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
import { TailscaleEmpireCartridgeView } from './components/TailscaleEmpireCartridgeView.tsx';
import { AvatarKnightCarouselCartridgeView } from './components/AvatarKnightCarouselCartridgeView.tsx';
import { WatchtowerCartridgeView } from './components/WatchtowerCartridgeView.tsx';
import { GoogleDriveCartridgeView } from './components/GoogleDriveCartridgeView.tsx';
import { EmpireTenantLoginModal } from './components/EmpireTenantLoginModal.tsx';
import {
  CinematicBioAuthIntro,
  type IntroUnlockMethod,
} from './components/CinematicBioAuthIntro.tsx';
import { PhoneQrFacialAuthView } from './components/PhoneQrFacialAuthView.tsx';
import { TenantVideoCarouselStage } from './components/TenantVideoCarouselStage.tsx';
import { CreativeMediaStudioView } from './components/CreativeMediaStudioView.tsx';
import { AgentVideoCartridgeView } from './components/AgentVideoCartridgeView.tsx';
import { CitadelDefender3DView } from './components/CitadelDefender3DView.tsx';
import { GeminiIntelligenceHubView } from './components/GeminiIntelligenceHubView.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { CommandPaletteModal } from './components/CommandPaletteModal.tsx';
import {
  PwaBottomDock,
  PwaCompactDrawer,
  PwaSidebarRail,
  PwaTopHeader,
} from './components/PwaShellNav.tsx';
import { useDisplayProfile } from './hooks/useDisplayProfile.ts';
import { CITADEL_BG_IMG } from './assets/brandAssets.ts';
import {
  BIFROST_CLOUD_RELAY_IMG,
  BIFROST_EDGE_BASTION_IMG,
  CASTLE_GREAT_HALL_IMG,
  WATCHTOWER_RAMPART_IMG,
  WORLD_TREE_SANCTUM_IMG,
  resolveEmpireRealmArtwork,
} from './assets/camelotMediaAssets.ts';
import { AssimilationHudProvider } from './context/AssimilationHudContext.tsx';
import { UnifiedAssimilationHudOverlay } from './components/UnifiedAssimilationHudOverlay.tsx';

interface ViewMeta {
  id: WorkspaceSectionId;
  label: string;
  section: string;
  icon: typeof Network;
}

const VIEW_META: Record<WorkspaceSectionId, ViewMeta> = {
  icm: {
    id: 'icm',
    label: 'ICM File Hub',
    section: 'Pure File-Sharing ICM · AGENTS.md · Shelves',
    icon: FolderTree,
  },
  empire: {
    id: 'empire',
    label: 'Tailscale Empire',
    section: 'Local OS Node · Bifrost Bridge · Edge',
    icon: Network,
  },
  knights: {
    id: 'knights',
    label: 'Avatar Knight Sanctum',
    section: '2D Flip Cards · 3D Citadel · 3 Styles · OmniVoice Router',
    icon: Sparkles,
  },
  watchtower: {
    id: 'watchtower',
    label: 'Defense Watchtower',
    section: 'Zero-Trust Tailscale ACL · Sweeps · Lockdown',
    icon: Shield,
  },
  drive: {
    id: 'drive',
    label: 'Google Drive',
    section: 'Drive Explorer · Upload · ICM Markdown Sync',
    icon: HardDrive,
  },
  portfolio: {
    id: 'portfolio',
    label: 'Portfolio & Admin CMS',
    section: 'Public Showcase · Payments · SSI',
    icon: LayoutDashboard,
  },
  worldtree: {
    id: 'worldtree',
    label: 'World Tree Library',
    section: 'Open Notebook · Sources · Reader · AI Studio',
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
    label: 'Voice Citadel & Router',
    section: 'Knights · Zonos · Pipecat · Live',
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
  'agent-video': {
    id: 'agent-video',
    label: 'Agent Video Toolkit',
    section: 'Storyboard · Motion · Voiceover · WebM',
    icon: Clapperboard,
  },
};

interface NavPillar {
  id: string;
  cartridgeId: string;
  slotCode: string;
  layerCode?: string;
  group: 'core' | 'cartridge';
  pinned: boolean;
  label: string;
  caption: string;
  icon: typeof Network;
  views: WorkspaceSectionId[];
}

const NAV_PILLARS: NavPillar[] = [
  {
    id: 'pillar_icm',
    cartridgeId: 'pillar-icm',
    slotCode: 'SLOT-01',
    layerCode: '05',
    group: 'core',
    pinned: true,
    label: '05 Infrastructure — Empire',
    caption: 'Tailscale Triad · ICM Hub · 5 Pillars',
    icon: Network,
    views: ['empire'],
  },
  {
    id: 'pillar_excalibur',
    cartridgeId: 'pillar-excalibur',
    slotCode: 'SLOT-04',
    layerCode: '01',
    group: 'core',
    pinned: true,
    label: '01 Kernel — Excalibur Gate',
    caption: 'Defense · ARTEX · World Tree · Gate',
    icon: Shield,
    views: ['excalibur'],
  },
  {
    id: 'pillar_knights',
    cartridgeId: 'pillar-knights',
    slotCode: 'SLOT-03',
    layerCode: '02',
    group: 'core',
    pinned: false,
    label: '02 Forge — 3D & Media',
    caption: 'Tree · 3D Forge · Media · Worlds',
    icon: Sparkles,
    views: ['worldtree', 'forge', 'media', 'citadel3d'],
  },
  {
    id: 'pillar_vault',
    cartridgeId: 'pillar-vault',
    slotCode: 'SLOT-06',
    layerCode: '03',
    group: 'core',
    pinned: false,
    label: '03 Vault — CloudBrain & AI',
    caption: 'NotebookLM · Vault · Gemini · KBA',
    icon: Layers,
    views: ['cloudbrain', 'vault', 'intelligence', 'kba'],
  },
  {
    id: 'pillar_compute',
    cartridgeId: 'pillar-compute',
    slotCode: 'SLOT-05',
    layerCode: '04',
    group: 'core',
    pinned: false,
    label: '04 Kinetic — Mesh & Nodes',
    caption: 'Bifrost · Colab GPU · Node Shell',
    icon: Server,
    views: ['bifrost', 'vps', 'shell'],
  },
  {
    id: 'pillar_knight_carousel',
    cartridgeId: 'pillar-knight-carousel',
    slotCode: 'SLOT-09',
    group: 'cartridge',
    pinned: false,
    label: 'Avatar Knight Sanctum',
    caption: '2D/3D Cards · 3 Themes · OmniVoice',
    icon: Sparkles,
    views: ['knights'],
  },
  {
    id: 'pillar_watchtower',
    cartridgeId: 'pillar-watchtower',
    slotCode: 'SLOT-10',
    group: 'cartridge',
    pinned: true,
    label: 'Defense Watchtower',
    caption: 'Zero-Trust ACL · Sweeps · Lockdown',
    icon: Shield,
    views: ['watchtower'],
  },
  {
    id: 'pillar_google_drive',
    cartridgeId: 'pillar-google-drive',
    slotCode: 'SLOT-11',
    group: 'cartridge',
    pinned: false,
    label: 'Google Drive',
    caption: 'Drive Explorer · Upload · ICM Sync',
    icon: HardDrive,
    views: ['drive'],
  },
  {
    id: 'pillar_voice_citadel',
    cartridgeId: 'pillar-voice-citadel',
    slotCode: 'SLOT-07',
    group: 'cartridge',
    pinned: false,
    label: 'OmniVoice Citadel',
    caption: 'Knights · Zonos · Pipecat · Live',
    icon: AudioLines,
    views: ['voice'],
  },
  {
    id: 'pillar_portfolio',
    cartridgeId: 'pillar-portfolio',
    slotCode: 'SLOT-02',
    group: 'cartridge',
    pinned: false,
    label: 'Portfolio CMS',
    caption: 'Showcase · Leads · Payments',
    icon: LayoutDashboard,
    views: ['portfolio'],
  },
  {
    id: 'cartridge_kba',
    cartridgeId: 'kba-executive',
    slotCode: 'CART-KBA-04',
    group: 'cartridge',
    pinned: false,
    label: 'Kickbox Audio',
    caption: 'KBA Mastering & Studio Cartridge',
    icon: AudioLines,
    views: ['kba'],
  },
  {
    id: 'cartridge_1vizion',
    cartridgeId: '1vizion-rcrds',
    slotCode: 'CART-VIZION-06',
    group: 'cartridge',
    pinned: false,
    label: '1VIZION RCRDS',
    caption: 'ISRC · 3000×3000 Art · Distribution',
    icon: Layers,
    views: ['vault'],
  },
  {
    id: 'cartridge_agent_video',
    cartridgeId: 'agent-video-toolkit',
    slotCode: 'CART-VIDEO-07',
    group: 'cartridge',
    pinned: false,
    label: 'Agent Video Toolkit',
    caption: 'Storyboard · Motion · Voiceover',
    icon: Clapperboard,
    views: ['agent-video'],
  },
];

const ACCENT_HEX: Record<AccentThemeId, string> = {
  'obsidian-gold': '#d4af37',
  'spire-emerald': '#10b981',
  'basalt-platinum': '#cbd5e1',
};

const SNAPSHOT_CACHE_KEY = 'camelot_ecosystem_snapshot_v16';

function AppShell() {
  const [qrAuthParams, setQrAuthParams] = useState<{ challengeId: string; nonce: string } | null>(
    () => {
      if (typeof window === 'undefined') return null;
      const params = new URLSearchParams(window.location.search);
      const challengeId = params.get('qr_auth');
      const nonce = params.get('nonce');
      return challengeId && nonce ? { challengeId, nonce } : null;
    },
  );
  const [uxStage, setUxStage] = useState<'intro' | 'tenants' | 'workspace'>('intro');
  const [pwaAuthMethod, setPwaAuthMethod] = useState<IntroUnlockMethod | null>(null);
  // Auth2 Bearer session held strictly in React memory (never localStorage/sessionStorage)
  const [auth2Session, setAuth2Session] = useState<Auth2OperatorSession | null>(null);
  const [shellMode, setShellMode] = useState<'admin' | 'public'>('admin');
  const [shellFading, setShellFading] = useState(false);
  const shellTimerRef = useRef<number | null>(null);
  const [activeView, setActiveView] = useState<WorkspaceSectionId>('empire');
  const [empireSession, setEmpireSession] = useState<EmpireTenantSession | null>(null);
  const [empireDirectory, setEmpireDirectory] = useState<EmpireTenantDirectoryItem[]>([]);
  const [gateSecretRequired, setGateSecretRequired] = useState(false);
  const [tenantLoginOpen, setTenantLoginOpen] = useState(false);
  const [selectedEmpireNodeId, setSelectedEmpireNodeId] = useState<string>('cybertronia');

  const handleAuthenticatedEmpire = useCallback(
    (session: EmpireTenantSession, updatedDirectory?: EmpireTenantDirectoryItem[]) => {
      setEmpireSession(session);
      if (updatedDirectory) {
        setEmpireDirectory(updatedDirectory);
      }
      const firstNode = session.tenant.nodes[0];
      if (firstNode) {
        setSelectedEmpireNodeId(firstNode.id);
      }
    },
    [],
  );

  const handleEnterEmpireFromStage = useCallback(
    (session: EmpireTenantSession, updatedDirectory?: EmpireTenantDirectoryItem[]) => {
      handleAuthenticatedEmpire(session, updatedDirectory);
      setActiveView('empire');
      setTenantLoginOpen(false);
      setUxStage('workspace');
    },
    [handleAuthenticatedEmpire],
  );

  const handleTenantUpdated = useCallback((updatedTenant: EmpireTenantProfile) => {
    setEmpireSession((prev) => (prev ? { ...prev, tenant: updatedTenant } : prev));
  }, []);

  useEffect(() => {
    let active = true;
    const loadEmpireDirectory = async () => {
      try {
        const dirRes = await fetch('/api/empire/tenants');
        if (!dirRes.ok) return;
        const dirData = await dirRes.json();
        if (!active) return;
        const list = (dirData.tenants ?? []) as EmpireTenantDirectoryItem[];
        const needsSecret = Boolean(dirData.gateSecretRequired);
        setEmpireDirectory(list);
        setGateSecretRequired(needsSecret);
      } catch {
        // Offline / initial boot tolerance
      }
    };
    void loadEmpireDirectory();
    return () => {
      active = false;
    };
  }, []);
  const [excaliburInitialMode, setExcaliburInitialMode] =
    useState<ExcaliburCommandMode>('defense_grid');
  const [excaliburTargetNodeId, setExcaliburTargetNodeId] = useState<string | undefined>(undefined);
  const [excaliburTargetTenantId, setExcaliburTargetTenantId] = useState<string | undefined>(undefined);
  const [cartridgeBusyId, setCartridgeBusyId] = useState<string | null>(null);
  const [cartridgeNotice, setCartridgeNotice] = useState<{
    tone: 'ok' | 'warn';
    text: string;
    stepUp?: boolean;
  } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [fullScreenCanvas, setFullScreenCanvas] = useState(false);
  const [contextRibbonOpen, setContextRibbonOpen] = useState(true);
  const [contextExpanded, setContextExpanded] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<EcosystemSnapshot | null>(null);

  const handleToggleFullScreen = useCallback(() => {
    setFullScreenCanvas((prev) => {
      const next = !prev;
      setSidebarCollapsed(next);
      try {
        if (next && !document.fullscreenElement && document.documentElement.requestFullscreen) {
          void document.documentElement.requestFullscreen().catch(() => {});
        } else if (!next && document.fullscreenElement && document.exitFullscreen) {
          void document.exitFullscreen().catch(() => {});
        }
      } catch {
        // Ignore iframe fullscreen restrictions; expanded full-screen layout still applies
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setFullScreenCanvas(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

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
          setUxStage('workspace');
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
    set.add('empire');
    set.add('knights');
    set.add('watchtower');
    set.add('drive');
    set.add('shell');
    set.add('agent-video');
    return set;
  }, [snapshot?.nodeShell?.enabledSections]);

  const pillarRackItems = useMemo(() => {
    const cartMap = new Map<string, CartridgeMetadata>();
    for (const c of snapshot?.cartridges ?? []) {
      cartMap.set(c.id, c);
    }
    const tenantAllowed = empireSession?.tenant?.allowedCartridgeIds
      ? new Set<CartridgeId>(empireSession.tenant.allowedCartridgeIds)
      : null;

    return NAV_PILLARS.filter((pillar) => {
      const cart = cartMap.get(pillar.cartridgeId);
      if (pillar.cartridgeId === 'agent-video-toolkit') {
        return Boolean(cart && cart.status !== 'LOCKED');
      }
      return tenantAllowed ? tenantAllowed.has(pillar.cartridgeId as CartridgeId) : true;
    })
      .map((pillar) => {
        const cart = cartMap.get(pillar.cartridgeId);
        const mounted = cart
          ? pillar.cartridgeId === 'agent-video-toolkit'
            ? cart.status === 'ACTIVE'
            : cart.status === 'ACTIVE' || (Boolean(pwaAuthMethod || empireSession) && cart.status === 'UNLOCKED')
          : true;
        const pinned = cart?.pinned ?? pillar.pinned;
        const ramMb = cart?.ramFootprintMb ?? 48;
        const visibleViews = pillar.views.filter((v) => enabledSectionSet.has(v));
        return {
          ...pillar,
          cartridge: cart ?? null,
          mounted,
          pinned,
          ramMb,
          visibleViews,
        };
      })
      .filter((p) => p.visibleViews.length > 0);
  }, [snapshot?.cartridges, enabledSectionSet, empireSession, pwaAuthMethod]);

  const visiblePillars = useMemo(
    () => pillarRackItems.filter((p) => p.mounted),
    [pillarRackItems],
  );
  const standbyPillars = useMemo(
    () => pillarRackItems.filter((p) => !p.mounted),
    [pillarRackItems],
  );

  const handleTogglePillarCartridge = useCallback(
    async (cartridgeId: string, pillarLabel: string) => {
      setCartridgeBusyId(cartridgeId);
      setCartridgeNotice(null);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (sovereignSession?.leaseId) {
          headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
          headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
        }
        const res = await fetch(`/api/cartridges/${encodeURIComponent(cartridgeId)}/toggle`, {
          method: 'POST',
          headers,
        });
        const data = await res.json();
        if (!res.ok) {
          setCartridgeNotice({
            tone: 'warn',
            text: data.error || `Could not toggle ${pillarLabel}.`,
            stepUp: Boolean(data.stepUpRequired),
          });
          return;
        }
        setCartridgeNotice({
          tone: 'ok',
          text: data.receipt?.summary || `Updated Pillar Cartridge ${pillarLabel}.`,
        });
        await fetchSnapshot();
      } catch {
        setCartridgeNotice({
          tone: 'warn',
          text: `Network error toggling Pillar Cartridge ${pillarLabel}.`,
        });
      } finally {
        setCartridgeBusyId(null);
      }
    },
    [sovereignSession, fetchSnapshot],
  );

  // If user disables or ejects the currently active pillar's cartridge, redirect safely to Empire & ICM Hub
  useEffect(() => {
    if (!snapshot) return;
    const isMountedView = visiblePillars.some((p) => p.visibleViews.includes(activeView));
    if (!enabledSectionSet.has(activeView) || !isMountedView) {
      setActiveView('empire');
    }
  }, [snapshot, enabledSectionSet, visiblePillars, activeView]);

  // Global Cmd+K / Ctrl+K shortcut for Anya Command Jump Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const currentViewMeta = VIEW_META[activeView] ?? VIEW_META.empire;
  const activeEmpireNode =
    empireSession?.tenant.nodes.find((n) => n.id === selectedEmpireNodeId) ??
    empireSession?.tenant.nodes[0] ??
    null;
  const activePillar =
    visiblePillars.find((pillar) => pillar.visibleViews.includes(activeView)) ??
    visiblePillars[0];
  const coreLayerPillars = useMemo(
    () => visiblePillars.filter((p) => p.group === 'core'),
    [visiblePillars],
  );
  const activeCartridgePillars = useMemo(
    () => visiblePillars.filter((p) => p.group === 'cartridge'),
    [visiblePillars],
  );
  const commandViews = useMemo(
    () =>
      pillarRackItems.flatMap((pillar) =>
        pillar.visibleViews.map((vId) => ({
          id: vId,
          label: VIEW_META[vId].label,
          section: VIEW_META[vId].section,
          layerLabel: pillar.layerCode || pillar.slotCode,
          slotCode: pillar.slotCode,
          mounted: pillar.mounted,
        })),
      ),
    [pillarRackItems],
  );
  const mountedViewSet = useMemo(
    () => new Set<WorkspaceSectionId>(visiblePillars.flatMap((p) => p.visibleViews)),
    [visiblePillars],
  );
  const pendingCount =
    snapshot?.missions.filter((m) => m.truthState === 'pending_approval').length ?? 0;
  const icmWalkSummary = snapshot?.icmWorkspace?.latestWalkTest;
  const accentHex = ACCENT_HEX[snapshot?.nodeShell?.accentTheme ?? 'obsidian-gold'];
  const compactHud = snapshot?.nodeShell?.compactHud ?? false;
  const displayProfile = useDisplayProfile(compactHud);
  const ramWorkingMb = snapshot?.hub.activeWorkingSetMb ?? 0;
  const ramCeilingMb = snapshot?.hub.ramCeilingMb ?? 4096;

  if (qrAuthParams) {
    return (
      <PhoneQrFacialAuthView
        challengeId={qrAuthParams.challengeId}
        nonce={qrAuthParams.nonce}
        onContinueOnMobile={(session) => {
          const cleanUrl = `${window.location.pathname}${window.location.hash}`;
          window.history.replaceState({}, '', cleanUrl);
          setQrAuthParams(null);
          if (session) {
            setAuth2Session(session);
            setPwaAuthMethod('edge-qr-facial');
            setUxStage('tenants');
          } else {
            setUxStage('intro');
          }
        }}
      />
    );
  }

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

  if (uxStage === 'intro') {
    return (
      <div key="stage-bio-auth" className="min-h-dvh w-full bg-[#06080d] text-[#f5f5f5]">
        <CinematicBioAuthIntro
          onUnlocked={(method, session) => {
            setPwaAuthMethod(method);
            if (session) {
              setAuth2Session(session);
            }
            setUxStage('tenants');
          }}
        />
        <OfflineIndicator />
      </div>
    );
  }

  if (uxStage === 'tenants') {
    return (
      <div key="stage-tenants" className="min-h-dvh w-full bg-[#06080d] text-[#f5f5f5]">
        <TenantVideoCarouselStage
          directory={empireDirectory}
          gateSecretRequired={gateSecretRequired}
          auth2Session={auth2Session}
          onEnterEmpire={(session) => handleEnterEmpireFromStage(session)}
          onDirectoryUpdated={setEmpireDirectory}
          onOpenForgeModal={() => setTenantLoginOpen(true)}
          onReplayIntro={() => setUxStage('intro')}
        />
        <EmpireTenantLoginModal
          open={tenantLoginOpen}
          closable
          directory={empireDirectory}
          gateSecretRequired={gateSecretRequired}
          activeTenantId={empireSession?.tenantId}
          onAuthenticated={(session, updatedDir) => handleEnterEmpireFromStage(session, updatedDir)}
          onClose={() => setTenantLoginOpen(false)}
        />
        <OfflineIndicator />
      </div>
    );
  }

  return (
    <div
      key="shell-admin"
      className={`relative h-dvh w-full overflow-hidden bg-[#080b10] text-[#f5f5f5] flex transition-opacity duration-200 ease-out ${
        shellFading ? 'opacity-0 pointer-events-none' : 'animate-page-fade-enter opacity-100'
      }`}
    >
      {/* Dynamic Camelot Castle Architectural Workspace Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#080b10]"
      >
        <img
          src={
            activeView === 'watchtower'
              ? WATCHTOWER_RAMPART_IMG
              : activeView === 'worldtree' || activeView === 'vault' || activeView === 'cloudbrain'
                ? WORLD_TREE_SANCTUM_IMG
                : activeView === 'bifrost' || activeView === 'vps'
                  ? BIFROST_CLOUD_RELAY_IMG
                  : activeView === 'shell' || activeView === 'voice'
                    ? BIFROST_EDGE_BASTION_IMG
                    : activeView === 'empire' || activeView === 'icm'
                      ? empireSession
                        ? resolveEmpireRealmArtwork(
                            empireSession.tenant.cmsChannel?.channelSlug,
                            empireSession.tenant.tenantId,
                          )
                        : CASTLE_GREAT_HALL_IMG
                      : activeView === 'excalibur' || activeView === 'knights'
                        ? CASTLE_GREAT_HALL_IMG
                        : CITADEL_BG_IMG
          }
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-[0.34] select-none transition-opacity duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#080b10]/80 via-[#080b10]/62 to-[#080b10]/92" />
      </div>

      {/* Project Crusade Collapsible Left Rail (hidden in compact/handheld PWA mode) */}
      {!displayProfile.compact && (
        <PwaSidebarRail
          collapsed={sidebarCollapsed}
          epoch={snapshot?.hub.authorityEpoch ?? 14}
          liveConnected={streamState === 'Projected'}
          ramWorkingMb={ramWorkingMb}
          ramCeilingMb={ramCeilingMb}
          leaseActive={Boolean(sovereignSession)}
          corePillars={coreLayerPillars}
          cartridgePillars={activeCartridgePillars}
          standbyPillars={standbyPillars}
          activeView={activeView}
          accentHex={accentHex}
          busyCartridgeId={cartridgeBusyId}
          pendingApprovalCount={pendingCount}
          icmWalkBadge={icmWalkSummary}
          onSelectView={setActiveView}
          onToggleCartridge={(cId, label) => void handleTogglePillarCartridge(cId, label)}
          onOpenPublicPortfolio={() => switchShellMode('public')}
          onOpenTenantCarousel={() => setUxStage('tenants')}
          onReplayBioAuth={() => setUxStage('intro')}
        />
      )}

      {/* Unified Compact / Mobile Slide-Over Sheet (Flat 3-Group List, Zero Boxed Clutter) */}
      <PwaCompactDrawer
        open={mobileMenuOpen}
        epoch={snapshot?.hub.authorityEpoch ?? 14}
        corePillars={coreLayerPillars}
        cartridgePillars={activeCartridgePillars}
        standbyPillars={standbyPillars}
        activeView={activeView}
        accentHex={accentHex}
        busyCartridgeId={cartridgeBusyId}
        pendingApprovalCount={pendingCount}
        icmWalkBadge={icmWalkSummary}
        onSelectView={setActiveView}
        onToggleCartridge={(cId, label) => void handleTogglePillarCartridge(cId, label)}
        onOpenPublicPortfolio={() => switchShellMode('public')}
        onOpenTenantCarousel={() => setUxStage('tenants')}
        onReplayBioAuth={() => setUxStage('intro')}
        onClose={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col overflow-hidden">
        <PwaTopHeader
          compact={displayProfile.compact}
          sidebarCollapsed={sidebarCollapsed}
          activePillarLabel={activePillar?.label ?? '05 Infrastructure — Empire'}
          activeViewLabel={currentViewMeta.label}
          hasSubViews={Boolean(activePillar && activePillar.visibleViews.length > 1)}
          ramWorkingMb={ramWorkingMb}
          ramCeilingMb={ramCeilingMb}
          epoch={snapshot?.hub.authorityEpoch ?? 14}
          leaseActive={Boolean(sovereignSession)}
          activeEmpireLabel={
            empireSession && activeEmpireNode
              ? `${empireSession.tenant.tenantId} · ${empireSession.tenant.name} · ${activeEmpireNode.name}`
              : 'Hardware Empire Deck'
          }
          contextOpen={contextRibbonOpen}
          isFullScreen={fullScreenCanvas}
          onSelectHub={() => setUxStage('tenants')}
          onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
          onToggleContext={() => setContextRibbonOpen((v) => !v)}
          onToggleFullScreen={handleToggleFullScreen}
          onOpenCommand={() => setCommandOpen(true)}
          onOpenCompactMenu={() => setMobileMenuOpen(true)}
        />

        {/* Live Full-Screen Sovereign Context Ribbon & Expandable Chamber Briefing */}
        {contextRibbonOpen && (
          <section
            aria-label="Live Sovereign Context Ribbon"
            className="shrink-0 border-b border-white/10 apple-vibrancy"
          >
            <div className="px-3 sm:px-5 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px]">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 font-mono">
                <span className="text-[#d4af37] uppercase tracking-[0.16em] font-semibold">
                  {currentViewMeta.label}
                </span>
                <span className="text-neutral-600" aria-hidden="true">·</span>
                <span className="text-neutral-300 truncate">{currentViewMeta.section}</span>
                {empireSession && (
                  <>
                    <span className="hidden md:inline text-neutral-600" aria-hidden="true">·</span>
                    <span className="hidden md:inline text-cyan-300">
                      {empireSession.tenant.tenantId}
                    </span>
                    {activeEmpireNode && (
                      <span className="hidden xl:inline text-neutral-400 tabular-nums">
                        ({activeEmpireNode.name} · {activeEmpireNode.tailscaleIp})
                      </span>
                    )}
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 font-mono text-[10px]">
                <span className="hidden sm:inline text-neutral-400 mr-1">
                  Operator:{' '}
                  <strong className="text-neutral-100">
                    {auth2Session?.operator.displayName ||
                      empireSession?.operatorHandle ||
                      'Arch-Sovereign'}
                  </strong>
                  {pwaAuthMethod && (
                    <span className="text-cyan-300"> · {pwaAuthMethod}</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveView('worldtree')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer ${
                    activeView === 'worldtree'
                      ? 'border-[#d4af37]/60 bg-[#d4af37]/20 text-[#e5c158]'
                      : 'border-[#d4af37]/35 bg-[#d4af37]/10 hover:bg-[#d4af37]/18 text-[#e5c158]'
                  }`}
                >
                  <Sparkles className="w-3 h-3 text-[#d4af37]" />
                  Skills Notebook
                </button>
                <button
                  type="button"
                  onClick={() => setContextExpanded((v) => !v)}
                  className="px-2.5 py-1 rounded-lg border border-cyan-400/35 bg-cyan-400/10 hover:bg-cyan-400/18 text-cyan-200 transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {contextExpanded ? 'Hide Context' : 'Expand Context'}
                </button>
              </div>
            </div>

            {contextExpanded && (
              <div className="px-3 sm:px-5 lg:px-6 pb-3 pt-2.5 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs bg-[#05080f]/65">
                <div className="p-3.5 rounded-xl border border-white/10 bg-white/[0.03] apple-specular space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#d4af37]">
                    Active Castle Chamber
                  </div>
                  <div className="font-display text-sm text-white font-semibold">
                    {currentViewMeta.label}
                  </div>
                  <p className="text-[11px] text-neutral-400 leading-relaxed">
                    {activePillar?.label ?? 'Camelot Pillar'} · {currentViewMeta.section}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl border border-white/10 bg-white/[0.03] apple-specular space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-300">
                    Locked Bifrost Empire
                  </div>
                  <div className="font-display text-sm text-white font-semibold truncate">
                    {empireSession ? empireSession.tenant.name : 'Unbound Hardware Deck'}
                  </div>
                  <div className="font-mono text-[11px] text-neutral-400 truncate tabular-nums">
                    {empireSession
                      ? `${empireSession.tenant.tenantId} · ${empireSession.tenant.tailnetDomain} · ${empireSession.tenant.nodes.length} nodes`
                      : 'Open Bifrost Bridge to lock an empire tenant ID.'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-white/10 bg-white/[0.03] apple-specular space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-emerald-400">
                    Operator &amp; Authority Context
                  </div>
                  <div className="font-display text-sm text-white font-semibold truncate">
                    {auth2Session?.operator.displayName ||
                      empireSession?.operatorHandle ||
                      'Arch-Sovereign'}
                  </div>
                  <div className="font-mono text-[11px] text-neutral-400 tabular-nums">
                    Epoch {snapshot?.hub.authorityEpoch ?? 14} · RAM {ramWorkingMb}/{ramCeilingMb}MB ·{' '}
                    <span className={sovereignSession ? 'text-emerald-400' : 'text-[#d4af37]'}>
                      {sovereignSession ? 'Lease Active' : 'Vault Sealed'}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-white/10 bg-white/[0.03] apple-specular flex flex-col justify-between gap-2">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-neutral-400">
                    Context Navigation · {visiblePillars.length} Mounted
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setUxStage('tenants')}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-mono border border-[#d4af37]/45 text-[#d4af37] hover:bg-[#d4af37] hover:text-[#080b10] transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Bifrost Bridge
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveView('excalibur')}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-mono border border-cyan-400/40 text-cyan-200 hover:bg-cyan-400/15 transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Excalibur Gate
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveView('worldtree')}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-mono border border-[#d4af37]/45 bg-[#d4af37]/10 text-[#e5c158] hover:bg-[#d4af37]/20 transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Skills Notebook
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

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

        {cartridgeNotice && (
          <div
            className={`px-5 lg:px-8 py-2.5 text-xs border-b flex flex-wrap items-center justify-between gap-3 ${
              cartridgeNotice.tone === 'ok'
                ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                : 'bg-amber-950/30 border-amber-500/35 text-amber-200'
            }`}
          >
            <span>{cartridgeNotice.text}</span>
            <div className="flex items-center gap-3 shrink-0">
              {cartridgeNotice.stepUp && (
                <button
                  type="button"
                  onClick={() => {
                    setExcaliburInitialMode('authority');
                    setActiveView('excalibur');
                    setCartridgeNotice(null);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold bg-[#d4af37] text-[#080b10] hover:bg-[#e1be4d] cursor-pointer whitespace-nowrap"
                >
                  Unlock in Excalibur Gate
                </button>
              )}
              <button
                type="button"
                onClick={() => setCartridgeNotice(null)}
                className="text-neutral-400 hover:text-white cursor-pointer"
                aria-label="Dismiss cartridge notice"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Viewport Workspace (Internal Scroll Container for Rock-Solid Shell) */}
        <main
          className={
            activeView === 'worldtree'
              ? 'flex-1 min-h-0 overflow-hidden flex flex-col'
              : 'flex-1 overflow-y-auto'
          }
        >
          <div
            className={
              activeView === 'worldtree'
                ? 'flex-1 min-h-0 w-full flex flex-col pb-16 lg:pb-0'
                : `w-full pb-20 lg:pb-8 ${
                    activeView === 'forge' || activeView === 'citadel3d'
                      ? 'p-2.5 sm:p-4'
                      : 'px-3 sm:px-5 lg:px-6 py-4 lg:py-5'
                  }`
            }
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
            <div className={activeView === 'worldtree' ? 'flex-1 min-h-0 flex flex-col' : 'space-y-5'}>
              {activePillar && activePillar.visibleViews.length > 1 && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 border-b border-white/10 ${
                    activeView === 'worldtree' ? 'px-4 py-2 bg-[#080b10] shrink-0' : 'pb-3'
                  }`}
                >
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

              <div
                key={activeView}
                className={
                  activeView === 'worldtree'
                    ? 'flex-1 min-h-0 animate-tab-fade-enter'
                    : 'animate-tab-fade-enter'
                }
              >
                {(activeView === 'empire' || activeView === 'icm') &&
                  (empireSession ? (
                    <TailscaleEmpireCartridgeView
                      snapshot={snapshot}
                      empireSession={empireSession}
                      auth2Session={auth2Session}
                      selectedNodeId={selectedEmpireNodeId}
                      onSelectNode={setSelectedEmpireNodeId}
                      onNavigate={setActiveView}
                      onOpenTenantLogin={() => setUxStage('tenants')}
                      onTenantUpdated={handleTenantUpdated}
                      onRefresh={fetchSnapshot}
                      icmHub={
                        <IcmWorkspaceHubView
                          snapshot={snapshot}
                          sovereignSession={sovereignSession}
                          tenantShareLabel={`${empireSession.tenant.name} · ${empireSession.tenant.tailnetDomain}`}
                          onRefresh={fetchSnapshot}
                          onNavigateToExcalibur={() => {
                            setExcaliburInitialMode('authority');
                            setActiveView('excalibur');
                          }}
                          onOpenPortfolio={() => setActiveView('portfolio')}
                          onOpenDrive={() => setActiveView('drive')}
                        />
                      }
                    />
                  ) : (
                    <div className="space-y-6">
                      <div className="border border-white/12 bg-[#0c1118] p-6 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#d4af37]">
                            Bifrost Bridge · Tailscale Local Empire
                          </div>
                          <div className="font-display text-lg text-white mt-0.5">
                            Sign In to Mount Your Local Empire Triad
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTenantLoginOpen(true)}
                          className="px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer"
                        >
                          Open Bifrost Tenant Login
                        </button>
                      </div>
                      <IcmWorkspaceHubView
                        snapshot={snapshot}
                        sovereignSession={sovereignSession}
                        onRefresh={fetchSnapshot}
                        onNavigateToExcalibur={() => {
                          setExcaliburInitialMode('authority');
                          setActiveView('excalibur');
                        }}
                        onOpenPortfolio={() => setActiveView('portfolio')}
                        onOpenDrive={() => setActiveView('drive')}
                      />
                    </div>
                  ))}
                {activeView === 'drive' && (
                  <GoogleDriveCartridgeView
                    snapshot={snapshot}
                    sovereignSession={sovereignSession}
                    onRefresh={fetchSnapshot}
                    onOpenIcmHub={() => setActiveView('empire')}
                  />
                )}
                {activeView === 'knights' &&
                  (empireSession ? (
                    <AvatarKnightCarouselCartridgeView
                      empireSession={empireSession}
                      onTenantUpdated={handleTenantUpdated}
                      onNavigate={setActiveView}
                    />
                  ) : (
                    <div className="border border-white/12 bg-[#0c1118] p-8 text-center space-y-3">
                      <div className="text-sm text-neutral-300">
                        Authenticate via Bifrost Bridge to load your tenant Knight Carousel.
                      </div>
                      <button
                        type="button"
                        onClick={() => setTenantLoginOpen(true)}
                        className="px-4 py-2 text-xs font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
                      >
                        Sign In to Tenant Empire
                      </button>
                    </div>
                  ))}
                {activeView === 'watchtower' &&
                  (empireSession ? (
                    <WatchtowerCartridgeView
                      empireSession={empireSession}
                      onTenantUpdated={handleTenantUpdated}
                      onNavigate={setActiveView}
                    />
                  ) : (
                    <div className="border border-white/12 bg-[#0c1118] p-8 text-center space-y-3">
                      <div className="text-sm text-neutral-300">
                        Authenticate via Bifrost Bridge to arm Defense Watchtower Cartridge.
                      </div>
                      <button
                        type="button"
                        onClick={() => setTenantLoginOpen(true)}
                        className="px-4 py-2 text-xs font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
                      >
                        Sign In to Tenant Empire
                      </button>
                    </div>
                  ))}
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
                    onNavigateToEmpire={() => setActiveView('empire')}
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
              {activeView === 'agent-video' && (
                <AgentVideoCartridgeView
                  snapshot={snapshot}
                  onNavigate={setActiveView}
                  onRefresh={fetchSnapshot}
                />
              )}
              {activeView === 'citadel3d' && <CitadelDefender3DView />}
              {activeView === 'shell' && (
                <NodeShellHubView
                  snapshot={snapshot}
                  onRefresh={fetchSnapshot}
                  onNavigate={setActiveView}
                  onOpenNodeWorldTree={(nodeId, tenantId) => {
                    setExcaliburTargetNodeId(nodeId);
                    setExcaliburTargetTenantId(tenantId);
                    setExcaliburInitialMode('world_tree_brain');
                    setActiveView('excalibur');
                  }}
                />
              )}
              {activeView === 'worldtree' && (
                <WorldTreeView
                  snapshot={snapshot}
                  sovereignSession={sovereignSession}
                  onNavigate={setActiveView}
                  onRefresh={fetchSnapshot}
                  onOpenWorldTreeBrain={(tenantId, nodeId) => {
                    setExcaliburTargetTenantId(tenantId);
                    setExcaliburTargetNodeId(nodeId);
                    setExcaliburInitialMode('world_tree_brain');
                    setActiveView('excalibur');
                  }}
                />
              )}
              {activeView === 'voice' && (
                <MultivoiceMerlinView
                  snapshot={snapshot}
                  sovereignSession={sovereignSession}
                  onRefresh={fetchSnapshot}
                  onNavigateToExcalibur={() => {
                    setExcaliburInitialMode('merlin_forge');
                    setActiveView('excalibur');
                  }}
                  onNavigateToForge={() => setActiveView('forge')}
                />
              )}
              {activeView === 'excalibur' && (
                <ExcaliburView
                  snapshot={snapshot}
                  sovereignSession={sovereignSession}
                  onSessionChange={setSovereignSession}
                  onSealVault={handleSealVault}
                  onRefresh={fetchSnapshot}
                  onNavigateView={setActiveView}
                  initialMode={excaliburInitialMode}
                  initialNodeId={excaliburTargetNodeId}
                  initialTenantId={excaliburTargetTenantId}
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
                <CloudBrainLedgerView
                  snapshot={snapshot}
                  sovereignSession={sovereignSession}
                  onRefresh={fetchSnapshot}
                  onNavigateToExcalibur={() => {
                    setExcaliburInitialMode('authority');
                    setActiveView('excalibur');
                  }}
                  onNavigateView={setActiveView}
                />
              )}
              </div>
            </div>
          )}
          </div>
        </main>

        {/* Adaptive Project Crusade Bottom PWA Dock (active in handheld / low-height / compactHud) */}
        {displayProfile.compact && (
          <PwaBottomDock
            activeView={activeView}
            mountedViews={mountedViewSet}
            onSelectView={setActiveView}
            onOpenMenu={() => setMobileMenuOpen(true)}
          />
        )}
      </div>

      <CommandPaletteModal
        open={commandOpen}
        views={commandViews}
        cartridges={pillarRackItems.map((p) => ({
          cartridgeId: p.cartridgeId,
          slotCode: p.slotCode,
          label: p.label,
          mounted: p.mounted,
          pinned: p.pinned,
          ramMb: p.ramMb,
        }))}
        onClose={() => setCommandOpen(false)}
        onSelectView={(vId) => setActiveView(vId)}
        onToggleCartridge={(cId, label) => void handleTogglePillarCartridge(cId, label)}
        onOpenPublicPortfolio={() => switchShellMode('public')}
        onOpenExcaliburGate={() => {
          setExcaliburInitialMode('authority');
          setActiveView('excalibur');
        }}
      />

      <EmpireTenantLoginModal
        open={tenantLoginOpen}
        closable={Boolean(empireSession)}
        directory={empireDirectory}
        gateSecretRequired={gateSecretRequired}
        activeTenantId={empireSession?.tenantId}
        onAuthenticated={handleEnterEmpireFromStage}
        onClose={() => setTenantLoginOpen(false)}
      />

      <UnifiedAssimilationHudOverlay
        activeView={activeView}
        empireSession={empireSession}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <AssimilationHudProvider>
      <AppShell />
    </AssimilationHudProvider>
  );
}
