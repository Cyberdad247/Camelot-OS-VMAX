import {
  AudioLines,
  Compass,
  Film,
  Fingerprint,
  Globe,
  Layers,
  Lock,
  Maximize2,
  Menu,
  Minimize2,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Power,
  QrCode,
  Search,
  Shield,
  Sparkles,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { WorkspaceSectionId } from '../shared/types.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { BRAND_LOGO_IMG, CROWN_FAVICON_IMG } from '../assets/brandAssets.ts';

export interface PwaNavPillarItem {
  id: string;
  cartridgeId: string;
  slotCode: string;
  layerCode?: string;
  group: 'core' | 'cartridge';
  pinned: boolean;
  label: string;
  icon: LucideIcon;
  visibleViews: WorkspaceSectionId[];
  mounted: boolean;
  ramMb: number;
}

interface SharedNavListProps {
  corePillars: PwaNavPillarItem[];
  cartridgePillars: PwaNavPillarItem[];
  standbyPillars: PwaNavPillarItem[];
  activeView: WorkspaceSectionId;
  accentHex: string;
  busyCartridgeId: string | null;
  pendingApprovalCount: number;
  icmWalkBadge?: { passed: number; total: number; allPassed: boolean } | null;
  onSelectView: (viewId: WorkspaceSectionId) => void;
  onToggleCartridge: (cartridgeId: string, label: string) => void;
  onOpenPublicPortfolio: () => void;
  onOpenTenantCarousel?: () => void;
  onReplayBioAuth?: () => void;
}

function FlatNavGroups({
  corePillars,
  cartridgePillars,
  standbyPillars,
  activeView,
  accentHex,
  busyCartridgeId,
  pendingApprovalCount,
  icmWalkBadge,
  onSelectView,
  onToggleCartridge,
  onOpenPublicPortfolio,
  onOpenTenantCarousel,
  onReplayBioAuth,
}: SharedNavListProps) {
  return (
    <nav
      className="flex-1 overflow-y-auto px-2 py-3 space-y-4 select-none"
      aria-label="Camelot-OS PWA Navigation"
    >
      {/* 1. Camelot-Ecosystem 5 Pillars */}
      <div className="space-y-0.5">
        <div className="px-2.5 pb-1 flex items-center justify-between font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
          <span>Camelot Pillars</span>
          <span className="text-neutral-500">01–05</span>
        </div>
        {corePillars.map((pillar) => {
          const Icon = pillar.icon;
          const active = pillar.visibleViews.includes(activeView);
          const busy = busyCartridgeId === pillar.cartridgeId;
          return (
            <div
              key={pillar.id}
              className={`group flex items-center gap-1 pr-1.5 rounded-lg border transition-all ${
                active
                  ? 'bg-white/[0.08] text-white border-[#d4af37]/40 apple-specular'
                  : 'border-transparent text-neutral-400 hover:text-neutral-100 hover:bg-white/[0.05]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectView(pillar.visibleViews[0])}
                className="flex-1 flex items-center gap-2.5 px-2.5 py-2 text-[13px] text-left min-w-0 cursor-pointer"
              >
                <Icon
                  className="w-4 h-4 shrink-0"
                  style={{ color: active ? accentHex : '#737b8a' }}
                />
                <span className="truncate font-medium">{pillar.label}</span>
              </button>
              <div className="flex items-center gap-1 shrink-0 font-mono text-[10px]">
                {pillar.id === 'pillar_icm' && icmWalkBadge && (
                  <span
                    className={`tabular-nums ${
                      icmWalkBadge.allPassed ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {icmWalkBadge.passed}/{icmWalkBadge.total}
                  </span>
                )}
                {pillar.id === 'pillar_excalibur' && pendingApprovalCount > 0 && (
                  <span className="tabular-nums text-[#d4af37]">{pendingApprovalCount}</span>
                )}
                {pillar.pinned ? (
                  <Lock className="w-3 h-3 text-neutral-600" aria-label="Pinned Layer" />
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onToggleCartridge(pillar.cartridgeId, pillar.label)}
                    title={`Eject ${pillar.label} (${pillar.slotCode})`}
                    className="p-1 text-neutral-500 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-400 transition-opacity cursor-pointer disabled:opacity-40"
                  >
                    <Power className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Hot-Swap Cartridges */}
      <div className="space-y-0.5">
        <div className="px-2.5 pb-1 flex items-center justify-between font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-neutral-500">
          <span>Cartridges</span>
          <span className="tabular-nums text-emerald-400">
            {corePillars.length + cartridgePillars.length}/
            {corePillars.length + cartridgePillars.length + standbyPillars.length}
          </span>
        </div>
        {cartridgePillars.map((pillar) => {
          const Icon = pillar.icon;
          const active = pillar.visibleViews.includes(activeView);
          const busy = busyCartridgeId === pillar.cartridgeId;
          return (
            <div
              key={pillar.id}
              className={`group flex items-center gap-1 pr-1.5 rounded-lg border transition-all ${
                active
                  ? 'bg-white/[0.08] text-white border-[#d4af37]/40 apple-specular'
                  : 'border-transparent text-neutral-400 hover:text-neutral-100 hover:bg-white/[0.05]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectView(pillar.visibleViews[0])}
                className="flex-1 flex items-center gap-2.5 px-2.5 py-2 text-[13px] text-left min-w-0 cursor-pointer"
              >
                <Icon
                  className="w-4 h-4 shrink-0"
                  style={{ color: active ? accentHex : '#737b8a' }}
                />
                <span className="truncate font-medium">{pillar.label}</span>
              </button>
              <span className="font-mono text-[9px] text-neutral-600 tabular-nums shrink-0 group-hover:hidden">
                {pillar.slotCode}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => onToggleCartridge(pillar.cartridgeId, pillar.label)}
                title={`Eject ${pillar.label} (${pillar.slotCode})`}
                className="hidden group-hover:inline-flex items-center p-1 text-neutral-400 hover:text-rose-400 cursor-pointer disabled:opacity-40"
              >
                <Power className="w-3 h-3" />
              </button>
            </div>
          );
        })}

        {standbyPillars.length > 0 && (
          <div className="pt-1.5 space-y-0.5">
            <div className="px-2.5 pb-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-neutral-600">
              Standby ({standbyPillars.length})
            </div>
            {standbyPillars.map((pillar) => {
              const busy = busyCartridgeId === pillar.cartridgeId;
              return (
                <div
                  key={pillar.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 border border-dashed border-white/10 text-xs text-neutral-500"
                >
                  <span className="truncate">{pillar.label}</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onToggleCartridge(pillar.cartridgeId, pillar.label)}
                    className="font-mono text-[10px] text-emerald-400 hover:text-emerald-300 cursor-pointer shrink-0 disabled:opacity-40"
                  >
                    {busy ? '...' : 'Mount'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. System */}
      <div className="space-y-0.5 pt-1 border-t border-white/10">
        <div className="px-2.5 pt-2 pb-1 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-neutral-500">
          System
        </div>
        <button
          type="button"
          onClick={() => onSelectView('worldtree')}
          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] transition-all cursor-pointer ${
            activeView === 'worldtree'
              ? 'text-[#e5c158] bg-white/[0.08]'
              : 'text-neutral-300 hover:text-white hover:bg-white/[0.05]'
          }`}
        >
          <Layers className="w-4 h-4 shrink-0 text-[#d4af37]" />
          <span className="truncate">Skills Notebook</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectView('forge')}
          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] transition-all cursor-pointer ${
            activeView === 'forge'
              ? 'text-[#d4af37] bg-white/[0.08]'
              : 'text-neutral-400 hover:text-white hover:bg-white/[0.05]'
          }`}
        >
          <Sparkles className="w-4 h-4 shrink-0 text-[#d4af37]" />
          <span className="truncate">3D Knight Forge</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectView('shell')}
          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 text-[13px] transition-colors cursor-pointer ${
            activeView === 'shell'
              ? 'text-[#d4af37] bg-[#121924]'
              : 'text-neutral-400 hover:text-white hover:bg-white/[0.04]'
          }`}
        >
          <QrCode className="w-4 h-4 shrink-0 text-neutral-400" />
          <span className="truncate">Node Passport</span>
        </button>
        {onOpenTenantCarousel && (
          <button
            type="button"
            onClick={onOpenTenantCarousel}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-[13px] text-neutral-400 hover:text-white hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            <Film className="w-4 h-4 shrink-0 text-cyan-400" />
            <span className="truncate">Tenant Video Deck</span>
          </button>
        )}
        {onReplayBioAuth && (
          <button
            type="button"
            onClick={onReplayBioAuth}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-[13px] text-neutral-400 hover:text-white hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            <Fingerprint className="w-4 h-4 shrink-0 text-[#d4af37]" />
            <span className="truncate">Bio-Auth Intro</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenPublicPortfolio}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-[13px] text-neutral-400 hover:text-white hover:bg-white/[0.04] transition-colors cursor-pointer"
        >
          <Globe className="w-4 h-4 shrink-0 text-sky-400" />
          <span className="truncate">Public Portfolio</span>
        </button>
      </div>
    </nav>
  );
}

interface PwaSidebarRailProps extends SharedNavListProps {
  collapsed: boolean;
  epoch: number;
  liveConnected: boolean;
  ramWorkingMb: number;
  ramCeilingMb: number;
  leaseActive: boolean;
}

export function PwaSidebarRail({
  collapsed,
  epoch,
  liveConnected,
  ramWorkingMb,
  ramCeilingMb,
  leaseActive,
  ...listProps
}: PwaSidebarRailProps) {
  return (
    <aside
      className={`relative z-10 flex h-full flex-col shrink-0 border-r border-white/10 apple-vibrancy transition-all duration-200 overflow-hidden ${
        collapsed ? 'w-0 border-r-0' : 'w-60'
      }`}
    >
      {/* Minimal Brand Header */}
      <div className="h-11 px-3.5 flex items-center gap-2.5 border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={() => listProps.onSelectView('empire')}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
        >
          <div className="w-6 h-6 shrink-0 overflow-hidden rounded-md border border-[#d4af37]/45 bg-[#080b10]">
            <img
              src={BRAND_LOGO_IMG}
              alt="Camelot-OS"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top scale-105"
            />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="font-display text-xs font-semibold uppercase tracking-[0.18em] text-white truncate">
              Camelot-OS
            </div>
            <div className="font-mono text-[9px] text-neutral-500 tracking-[0.14em] truncate">
              ARTHURIAN KERNEL · E{epoch}
            </div>
          </div>
        </button>
      </div>

      <FlatNavGroups {...listProps} />

      {/* Ultra-Minimal Project Crusade Bifrost & RAM Status Footer */}
      <div className="border-t border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2 font-mono text-[10px] shrink-0">
        <span className="flex items-center gap-1.5 text-neutral-400">
          {liveConnected ? (
            <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          )}
          <span>{liveConnected ? 'Bifrost LIVE' : 'Bifrost SYNC'}</span>
        </span>
        <span className="tabular-nums text-neutral-500">
          {ramWorkingMb}/{Math.round(ramCeilingMb / 1024)}G ·{' '}
          <span className={leaseActive ? 'text-emerald-400' : 'text-neutral-500'}>
            {leaseActive ? 'UNLOCKED' : 'SEALED'}
          </span>
        </span>
      </div>
    </aside>
  );
}

interface PwaTopHeaderProps {
  compact: boolean;
  sidebarCollapsed: boolean;
  activePillarLabel: string;
  activeViewLabel: string;
  hasSubViews: boolean;
  ramWorkingMb: number;
  ramCeilingMb: number;
  epoch: number;
  leaseActive: boolean;
  activeEmpireLabel?: string;
  contextOpen?: boolean;
  isFullScreen?: boolean;
  onSelectHub?: () => void;
  onToggleSidebar: () => void;
  onToggleContext?: () => void;
  onToggleFullScreen?: () => void;
  onOpenCommand: () => void;
  onOpenCompactMenu: () => void;
}

export function PwaTopHeader({
  compact,
  sidebarCollapsed,
  activePillarLabel,
  activeViewLabel,
  hasSubViews,
  ramWorkingMb,
  ramCeilingMb,
  epoch,
  leaseActive,
  activeEmpireLabel,
  contextOpen = true,
  isFullScreen = false,
  onSelectHub,
  onToggleSidebar,
  onToggleContext,
  onToggleFullScreen,
  onOpenCommand,
  onOpenCompactMenu,
}: PwaTopHeaderProps) {
  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 apple-vibrancy">
      <div className="flex items-center gap-2 min-w-0">
        {compact ? (
          <button
            type="button"
            onClick={onOpenCompactMenu}
            aria-label="Open navigation menu"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}

        <img
          src={CROWN_FAVICON_IMG}
          alt="Camelot-OS"
          referrerPolicy="no-referrer"
          className="w-4 h-4 shrink-0 rounded object-cover border border-[#d4af37]/40 bg-[#080b10]"
        />

        <div className="font-mono text-[11px] text-neutral-400 truncate">
          <span className="text-neutral-300">{activePillarLabel}</span>
          {hasSubViews && (
            <>
              <span className="mx-1.5 text-neutral-600">/</span>
              <span className="text-white">{activeViewLabel}</span>
            </>
          )}
        </div>
      </div>

      {/* Right: Slim Project Crusade Telemetry Strip + Active Empire Node + Jump + Install */}
      <div className="flex items-center gap-2 shrink-0 font-mono text-[10px]">
        {activeEmpireLabel && (
          <button
            type="button"
            onClick={onSelectHub}
            title="Switch Arch-Sovereign Tailscale Empire Node"
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] text-neutral-200 bg-white/[0.04] border border-white/12 hover:border-[#d4af37]/50 transition-all apple-press cursor-pointer"
          >
            <Network className="w-3 h-3 text-[#d4af37]" />
            <span>{activeEmpireLabel}</span>
          </button>
        )}

        <div className="hidden xl:flex items-center gap-2.5 text-neutral-500 tabular-nums select-none">
          <span>
            RAM <strong className="text-emerald-400">{ramWorkingMb}</strong>/{ramCeilingMb}MB
          </span>
          <span className="text-white/15">|</span>
          <span>
            EPOCH <strong className="text-neutral-200">{epoch}</strong>
          </span>
          <span className="text-white/15">|</span>
          <span>
            GATE{' '}
            <strong className={leaseActive ? 'text-emerald-400' : 'text-[#d4af37]'}>
              {leaseActive ? 'ACTIVE' : 'SEALED'}
            </strong>
          </span>
        </div>

        {onToggleContext && (
          <button
            type="button"
            onClick={onToggleContext}
            aria-pressed={contextOpen}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] border transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer ${
              contextOpen
                ? 'bg-cyan-400/15 text-cyan-200 border-cyan-400/45'
                : 'text-neutral-300 bg-white/[0.04] border-white/12 hover:border-cyan-400/45 hover:text-white'
            }`}
            title="Toggle Sovereign Context Ribbon"
          >
            <Compass className="w-3 h-3 text-cyan-300" />
            <span className="hidden sm:inline">Context</span>
          </button>
        )}

        {onToggleFullScreen && (
          <button
            type="button"
            onClick={onToggleFullScreen}
            aria-pressed={isFullScreen}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] border transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer ${
              isFullScreen
                ? 'bg-[#d4af37]/20 text-[#e5c158] border-[#d4af37]/55'
                : 'text-neutral-300 bg-white/[0.04] border-white/12 hover:border-[#d4af37]/50 hover:text-white'
            }`}
            title={isFullScreen ? 'Exit Full-Screen Canvas' : 'Expand Full-Screen Canvas'}
          >
            {isFullScreen ? (
              <Minimize2 className="w-3 h-3 text-[#d4af37]" />
            ) : (
              <Maximize2 className="w-3 h-3 text-[#d4af37]" />
            )}
            <span className="hidden md:inline">{isFullScreen ? 'Exit Full' : 'Full Screen'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCommand}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] text-neutral-300 bg-white/[0.04] border border-white/12 hover:border-[#d4af37]/50 transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer"
          title="Quick Jump (Ctrl+K / Cmd+K)"
        >
          <Search className="w-3 h-3 text-[#d4af37]" />
          <span className="hidden sm:inline">Jump</span>
          <span className="text-[9px] text-neutral-500">⌘K</span>
        </button>

        <PWAInstallButton />
      </div>
    </header>
  );
}

const COMPACT_DOCK_TABS: Array<{
  viewId: WorkspaceSectionId;
  label: string;
  icon: LucideIcon;
}> = [
  { viewId: 'empire', label: 'Empire', icon: Network },
  { viewId: 'knights', label: 'Knights', icon: Sparkles },
  { viewId: 'watchtower', label: 'Watch', icon: Shield },
  { viewId: 'cloudbrain', label: 'Brain', icon: Layers },
  { viewId: 'voice', label: 'Voice', icon: AudioLines },
];

interface PwaBottomDockProps {
  activeView: WorkspaceSectionId;
  mountedViews: Set<WorkspaceSectionId>;
  onSelectView: (viewId: WorkspaceSectionId) => void;
  onOpenMenu: () => void;
}

export function PwaBottomDock({
  activeView,
  mountedViews,
  onSelectView,
  onOpenMenu,
}: PwaBottomDockProps) {
  return (
    <nav
      aria-label="PWA Bottom Navigation"
      className="z-40 shrink-0 border-t border-white/10 apple-vibrancy pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-6 h-14">
        {COMPACT_DOCK_TABS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.viewId;
          const enabled = mountedViews.has(item.viewId);
          return (
            <button
              key={item.viewId}
              type="button"
              disabled={!enabled}
              onClick={() => onSelectView(item.viewId)}
              className={`flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-30 ${
                active ? 'text-[#d4af37]' : 'text-neutral-500 hover:text-neutral-200'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="text-[10px] font-semibold">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex flex-col items-center justify-center gap-1 text-neutral-500 hover:text-white transition-colors cursor-pointer"
        >
          <Menu className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-semibold">All</span>
        </button>
      </div>
    </nav>
  );
}

interface PwaCompactDrawerProps extends SharedNavListProps {
  open: boolean;
  epoch: number;
  onClose: () => void;
}

export function PwaCompactDrawer({
  open,
  epoch,
  onClose,
  onSelectView,
  onOpenPublicPortfolio,
  onOpenTenantCarousel,
  onReplayBioAuth,
  ...rest
}: PwaCompactDrawerProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label="Camelot-OS PWA Navigation Menu"
    >
      <div className="w-64 max-w-[82vw] h-full bg-[#080b10] border-r border-white/15 flex flex-col">
        <div className="h-12 px-3.5 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src={CROWN_FAVICON_IMG}
              alt="Camelot-OS"
              referrerPolicy="no-referrer"
              className="w-5 h-5 object-cover border border-[#d4af37]/40 shrink-0"
            />
            <span className="font-display text-xs font-semibold uppercase tracking-[0.18em] text-white truncate">
              Camelot-OS
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="p-1 text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <FlatNavGroups
          {...rest}
          onSelectView={(vId) => {
            onSelectView(vId);
            onClose();
          }}
          onOpenPublicPortfolio={() => {
            onOpenPublicPortfolio();
            onClose();
          }}
          onOpenTenantCarousel={
            onOpenTenantCarousel
              ? () => {
                  onOpenTenantCarousel();
                  onClose();
                }
              : undefined
          }
          onReplayBioAuth={
            onReplayBioAuth
              ? () => {
                  onReplayBioAuth();
                  onClose();
                }
              : undefined
          }
        />

        <div className="px-3.5 py-2.5 border-t border-white/10 flex items-center justify-between font-mono text-[10px] text-neutral-500">
          <span>Cybertronia Hub</span>
          <span className="text-[#d4af37] tabular-nums">Epoch {epoch}</span>
        </div>
      </div>

      <button
        type="button"
        aria-label="Dismiss navigation drawer"
        className="flex-1 bg-black/75 cursor-pointer"
        onClick={onClose}
      />
    </div>
  );
}
