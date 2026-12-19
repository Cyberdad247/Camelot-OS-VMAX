import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Film,
  Fingerprint,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Monitor,
  Plus,
  Server,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Auth2OperatorSession,
  EmpireTenantDirectoryItem,
  EmpireTenantSession,
  TenantCmsChannelSlug,
  TenantCmsCustomField,
  TenantCmsTemplateMode,
} from '../shared/types.ts';
import {
  ExpressionEngineTenantProfilePanel,
  renderExpressionEngineTemplate,
} from './ExpressionEngineTenantProfilePanel.tsx';
import { TenantSigilMedallion } from './TenantSigilMedallion.tsx';
import {
  loadCustomVideoSlots,
  resolveEmpireRealmArtwork,
  saveCustomVideoSlots,
} from '../assets/camelotMediaAssets.ts';

interface TenantVideoCarouselStageProps {
  directory: EmpireTenantDirectoryItem[];
  gateSecretRequired: boolean;
  auth2Session?: Auth2OperatorSession | null;
  onEnterEmpire: (session: EmpireTenantSession) => void;
  onDirectoryUpdated?: (directory: EmpireTenantDirectoryItem[]) => void;
  onOpenForgeModal: () => void;
  onReplayIntro: () => void;
}

const CMS_CHANNEL_FILTERS: Array<{ id: 'all' | TenantCmsChannelSlug; label: string }> = [
  { id: 'all', label: 'All Channels' },
  { id: 'bare-metal-sovereign', label: 'Bare-Metal Sovereign' },
  { id: 'cloud-relay', label: 'Cloud Relay Mesh' },
  { id: 'edge-field', label: 'Edge Field Ops' },
];

const TEMPLATE_OPTIONS: Array<{ id: 'entry' | TenantCmsTemplateMode; label: string }> = [
  { id: 'entry', label: 'Channel Default' },
  { id: 'cinematic-reel', label: 'Cinematic Reel' },
  { id: 'telemetry-split', label: 'Telemetry Split' },
  { id: 'compact-matrix', label: 'Compact Matrix' },
];

export function TenantVideoCarouselStage({
  directory,
  gateSecretRequired,
  auth2Session,
  onEnterEmpire,
  onDirectoryUpdated,
  onOpenForgeModal,
  onReplayIntro,
}: TenantVideoCarouselStageProps) {
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [operatorHandle, setOperatorHandle] = useState(
    () => auth2Session?.operator.displayName || auth2Session?.operator.handle || 'Arch-Sovereign',
  );
  const [gateSecret, setGateSecret] = useState('');
  const [busyTenantId, setBusyTenantId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [channelNotice, setChannelNotice] = useState<string | null>(null);

  // ExpressionEngine CMS Channel Filter & Global Layout Override
  const [activeChannelFilter, setActiveChannelFilter] = useState<'all' | TenantCmsChannelSlug>('all');
  const [layoutOverride, setLayoutOverride] = useState<'entry' | TenantCmsTemplateMode>('entry');

  // ExpressionEngine Custom Field Editor & Full Profile CMS Modal State
  const [channelEditorTenantId, setChannelEditorTenantId] = useState<string | null>(null);
  const [profileCmsTenantId, setProfileCmsTenantId] = useState<string | null>(null);
  const [draftSlug, setDraftSlug] = useState<TenantCmsChannelSlug>('bare-metal-sovereign');
  const [draftTemplate, setDraftTemplate] = useState<TenantCmsTemplateMode>('cinematic-reel');
  const [draftStatus, setDraftStatus] = useState<'OPEN' | 'FEATURED' | 'MAINTENANCE'>('OPEN');
  const [draftTagline, setDraftTagline] = useState('');
  const [draftFields, setDraftFields] = useState<TenantCmsCustomField[]>([]);
  const [savingChannel, setSavingChannel] = useState(false);

  // Media Video Slot State
  const [tenantVideos, setTenantVideos] = useState<Record<string, string>>(
    () => loadCustomVideoSlots().tenantVideos,
  );
  const [videoEditorTenantId, setVideoEditorTenantId] = useState<string | null>(null);
  const [videoUrlDraft, setVideoUrlDraft] = useState('');
  const [failedVideos, setFailedVideos] = useState<Record<string, boolean>>({});
  const [isFullScreen, setIsFullScreen] = useState(false);

  const handleToggleFullScreen = useCallback(() => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        void document.documentElement
          .requestFullscreen()
          .then(() => setIsFullScreen(true))
          .catch(() => setIsFullScreen((v) => !v));
      } else if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().finally(() => setIsFullScreen(false));
      } else {
        setIsFullScreen((v) => !v);
      }
    } catch {
      setIsFullScreen((v) => !v);
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullScreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const filteredDirectory = useMemo(() => {
    if (activeChannelFilter === 'all') return directory;
    return directory.filter(
      (item) => (item.cmsChannel?.channelSlug ?? 'bare-metal-sovereign') === activeChannelFilter,
    );
  }, [directory, activeChannelFilter]);

  const safeIndex =
    filteredDirectory.length > 0 ? Math.min(focusedIndex, filteredDirectory.length - 1) : 0;
  const focusedTenant = filteredDirectory[safeIndex] ?? null;

  const prevIndex =
    filteredDirectory.length > 1
      ? (safeIndex - 1 + filteredDirectory.length) % filteredDirectory.length
      : null;
  const nextIndex =
    filteredDirectory.length > 1 ? (safeIndex + 1) % filteredDirectory.length : null;
  const prevTenant = prevIndex !== null ? filteredDirectory[prevIndex] : null;
  const nextTenant =
    nextIndex !== null && nextIndex !== prevIndex ? filteredDirectory[nextIndex] : null;

  const shiftFocus = useCallback(
    (delta: -1 | 1) => {
      if (filteredDirectory.length === 0) return;
      setFocusedIndex(
        (prev) => (prev + delta + filteredDirectory.length) % filteredDirectory.length,
      );
    },
    [filteredDirectory.length],
  );

  // Keyboard Arrow & Enter Navigation for Bifrost Bridge 3D Sigil Carousel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (profileCmsTenantId || channelEditorTenantId || videoEditorTenantId) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        shiftFocus(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        shiftFocus(1);
      } else if (e.key === 'Enter' && focusedTenant && busyTenantId === null) {
        e.preventDefault();
        void handleEnterTenant(focusedTenant);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    profileCmsTenantId,
    channelEditorTenantId,
    videoEditorTenantId,
    shiftFocus,
    focusedTenant,
    busyTenantId,
  ]);

  const handleEnterTenant = async (tenant: EmpireTenantDirectoryItem) => {
    setBusyTenantId(tenant.tenantId);
    setError(null);
    try {
      const res = await fetch('/api/empire/tenants/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenantId: tenant.tenantId,
          operatorHandle: operatorHandle.trim() || 'Arch-Sovereign',
          gateSecret: gateSecretRequired ? gateSecret : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.session) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      onEnterEmpire(data.session as EmpireTenantSession);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to establish Bifrost tenant session.');
    } finally {
      setBusyTenantId(null);
    }
  };

  const openChannelEditor = (tenant: EmpireTenantDirectoryItem) => {
    const ch = tenant.cmsChannel;
    setVideoEditorTenantId(null);
    setChannelEditorTenantId((prev) => (prev === tenant.tenantId ? null : tenant.tenantId));
    setDraftSlug(ch?.channelSlug ?? 'bare-metal-sovereign');
    setDraftTemplate(ch?.templateMode ?? 'cinematic-reel');
    setDraftStatus(ch?.publishStatus ?? 'OPEN');
    setDraftTagline(ch?.heroTagline ?? tenant.organization);
    setDraftFields(
      ch?.customFields?.length
        ? ch.customFields.map((f) => ({ ...f }))
        : [
            { key: 'region', label: 'Cluster Region', value: 'Tailnet Primary' },
            { key: 'sla', label: 'Mesh Policy', value: tenant.watchtowerStatus },
          ],
    );
  };

  const saveChannelEntry = async (tenantId: string) => {
    setSavingChannel(true);
    setError(null);
    setChannelNotice(null);
    try {
      const res = await fetch(`/api/empire/tenants/${encodeURIComponent(tenantId)}/channel`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelSlug: draftSlug,
          templateMode: draftTemplate,
          publishStatus: draftStatus,
          heroTagline: draftTagline,
          customFields: draftFields,
          gateSecret: gateSecretRequired ? gateSecret : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (Array.isArray(data.directory) && onDirectoryUpdated) {
        onDirectoryUpdated(data.directory as EmpireTenantDirectoryItem[]);
      }
      setChannelNotice(`Saved channel configuration for ${data.tenant?.name ?? tenantId}.`);
      setChannelEditorTenantId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save CMS channel entry.');
    } finally {
      setSavingChannel(false);
    }
  };

  const openVideoEditor = (tenantId: string) => {
    setChannelEditorTenantId(null);
    setVideoEditorTenantId((prev) => (prev === tenantId ? null : tenantId));
    setVideoUrlDraft(tenantVideos[tenantId] ?? '');
  };

  const saveTenantVideoUrl = (tenantId: string) => {
    const trimmed = videoUrlDraft.trim();
    const next = { ...tenantVideos };
    if (!trimmed) {
      delete next[tenantId];
    } else if (/^https?:\/\/|^blob:/i.test(trimmed)) {
      next[tenantId] = trimmed;
    } else {
      return;
    }
    setTenantVideos(next);
    setFailedVideos((prev) => ({ ...prev, [tenantId]: false }));
    const slots = loadCustomVideoSlots();
    saveCustomVideoSlots({ ...slots, tenantVideos: next });
    setVideoEditorTenantId(null);
  };

  const handleLocalTenantVideo = (tenantId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    setTenantVideos((prev) => ({ ...prev, [tenantId]: blobUrl }));
    setFailedVideos((prev) => ({ ...prev, [tenantId]: false }));
    setVideoEditorTenantId(null);
  };

  const effectiveTemplate: TenantCmsTemplateMode =
    layoutOverride === 'entry'
      ? focusedTenant?.cmsChannel?.templateMode ?? 'cinematic-reel'
      : layoutOverride;

  const focusedVideo = focusedTenant ? tenantVideos[focusedTenant.tenantId] : undefined;
  const showFocusedVideo = Boolean(
    focusedTenant && focusedVideo && !failedVideos[focusedTenant.tenantId],
  );

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#05070c] text-white flex flex-col justify-between">
      {/* True Full-Screen Edge-to-Edge Bifrost Bridge Realm Backdrop */}
      <div className="fixed inset-0 w-screen h-dvh pointer-events-none overflow-hidden" aria-hidden="true">
        {showFocusedVideo && focusedTenant ? (
          <video
            key={`bg-${focusedTenant.tenantId}-${focusedVideo}`}
            src={focusedVideo}
            autoPlay
            loop
            muted
            playsInline
            onError={() =>
              setFailedVideos((prev) => ({ ...prev, [focusedTenant.tenantId]: true }))
            }
            className="w-full h-full object-cover opacity-40"
          />
        ) : (
          <img
            key={`realm-bg-${focusedTenant?.tenantId ?? 'default'}`}
            src={resolveEmpireRealmArtwork(
              focusedTenant?.cmsChannel?.channelSlug,
              focusedTenant?.tenantId,
            )}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-52 citadel-ken-burns transition-opacity duration-500"
          />
        )}
        <div className="absolute inset-0 camelot-heraldic-grid opacity-25" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_34%,rgba(212,175,55,0.14)_0%,rgba(34,211,238,0.08)_38%,rgba(5,7,12,0.86)_82%)]" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#05070c]/75 via-[#05070c]/32 to-[#05070c]/92" />
      </div>

      {/* Top 3-Zone Navigation Bar */}
      <header className="relative z-20 flex items-center justify-between gap-4 px-5 sm:px-8 py-3.5 border-b border-white/10 apple-vibrancy">
        <span className="font-display text-base sm:text-lg font-semibold tracking-[0.2em] text-white whitespace-nowrap shrink-0">
          Camelot-OS
        </span>

        <div className="hidden lg:flex items-center gap-3 text-xs text-neutral-400">
          <span className="text-neutral-500">01 Sword &amp; Stone Gate</span>
          <span aria-hidden="true">/</span>
          <span className="text-[#e5c158] font-medium">02 Bifrost Bridge Empires</span>
          <span aria-hidden="true">/</span>
          <span>03 Camelot Castle</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {auth2Session && (
            <span className="hidden xl:inline-flex items-center gap-1.5 text-xs font-mono text-neutral-300 pr-2.5 border-r border-white/10">
              <span className="text-[#d4af37]">{auth2Session.operator.displayName}</span>
              <span className="text-neutral-500" aria-hidden="true">·</span>
              <span className="text-cyan-300">{auth2Session.provider}</span>
            </span>
          )}
          <button
            type="button"
            onClick={handleToggleFullScreen}
            aria-pressed={isFullScreen}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-200 hover:text-white border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFullScreen ? (
              <Minimize2 className="w-3.5 h-3.5 text-[#d4af37]" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 text-[#d4af37]" />
            )}
            <span className="hidden sm:inline">{isFullScreen ? 'Exit Full' : 'Full Screen'}</span>
          </button>
          <button
            type="button"
            onClick={onReplayIntro}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-200 hover:text-white border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Fingerprint className="w-3.5 h-3.5 text-cyan-300" />
            <span className="hidden sm:inline">Gate</span>
          </button>
          <button
            type="button"
            onClick={onOpenForgeModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Forge Empire
          </button>
        </div>
      </header>

      {/* Live Bifrost Bridge Full-Screen Context Strip */}
      <div className="relative z-20 border-b border-white/10 apple-vibrancy px-5 sm:px-8 lg:px-10 py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] font-mono">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-neutral-300">
          <span className="text-[#d4af37] uppercase tracking-[0.16em] font-semibold">
            Bifrost Context
          </span>
          <span className="text-neutral-600" aria-hidden="true">·</span>
          <span>
            {directory.length} Registered {directory.length === 1 ? 'Empire' : 'Empires'}
          </span>
          {focusedTenant && (
            <>
              <span className="text-neutral-600" aria-hidden="true">·</span>
              <span className="text-cyan-300">{focusedTenant.tenantId}</span>
              <span className="text-neutral-600" aria-hidden="true">·</span>
              <span className="text-neutral-400">
                {focusedTenant.bridgeNodeName} · {focusedTenant.localNodeName} ({focusedTenant.allowedCartridgeCount} cartridges)
              </span>
              <span className="hidden md:inline text-neutral-600" aria-hidden="true">·</span>
              <span className="hidden md:inline text-emerald-400">
                Watchtower {focusedTenant.watchtowerStatus}
              </span>
            </>
          )}
        </div>
        <div className="text-neutral-400">
          Select &amp; lock a Tenant ID to enter Camelot Castle
        </div>
      </div>

      {/* Main 3D Heraldic Sigil Medallion Carousel + Center Pedestal Stage (Full-Screen Edge-to-Edge) */}
      <main className="relative z-20 flex-1 w-full px-5 sm:px-8 lg:px-10 py-6 sm:py-8 flex flex-col justify-center space-y-6 animate-page-fade-enter">
        {/* Compact Header + Operator & Channel Controls */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#d4af37]">
              Bifrost Bridge · Hardware Empire Selector
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-wide">
              Choose Your Empire on the Bifrost Bridge
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={operatorHandle}
              onChange={(e) => setOperatorHandle(e.target.value)}
              aria-label="Operator Handle"
              placeholder="Operator Handle"
              className="w-40 px-3 py-2 rounded-lg text-xs apple-vibrancy border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
            />
            {gateSecretRequired && (
              <input
                type="password"
                value={gateSecret}
                onChange={(e) => setGateSecret(e.target.value)}
                aria-label="Bifrost Gate Secret"
                placeholder="Gate Secret"
                className="w-36 px-3 py-2 rounded-lg text-xs apple-vibrancy border border-[#d4af37]/45 text-white focus:border-[#d4af37] focus:outline-none"
              />
            )}
          </div>
        </div>

        {/* ExpressionEngine Channel Filter Bar + Template Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-white/10 py-2.5">
          <div
            role="group"
            aria-label="CMS Channel Filter"
            className="flex flex-wrap items-center gap-1 p-1 rounded-xl apple-vibrancy border border-white/12"
          >
            {CMS_CHANNEL_FILTERS.map((ch) => {
              const count =
                ch.id === 'all'
                  ? directory.length
                  : directory.filter(
                      (item) => (item.cmsChannel?.channelSlug ?? 'bare-metal-sovereign') === ch.id,
                    ).length;
              const active = activeChannelFilter === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setActiveChannelFilter(ch.id);
                    setFocusedIndex(0);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-white/[0.12] text-white' : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {ch.label}{' '}
                  <span className="font-mono text-[10px] text-neutral-500 tabular-nums">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="CMS Template Layout Mode"
            className="flex flex-wrap items-center gap-1 p-1 rounded-xl apple-vibrancy border border-white/12"
          >
            <span className="inline-flex items-center gap-1.5 px-2 text-[11px] font-mono text-neutral-500">
              <LayoutGrid className="w-3.5 h-3.5 text-cyan-300" />
              Template
            </span>
            {TEMPLATE_OPTIONS.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setLayoutOverride(tpl.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer ${
                  layoutOverride === tpl.id
                    ? 'bg-[#d4af37] text-[#080b10] font-semibold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="px-4 py-2.5 text-xs bg-rose-950/40 border border-rose-500/40 text-rose-200">
            {error}
          </div>
        )}

        {channelNotice && (
          <div className="px-4 py-2.5 text-xs bg-emerald-950/35 border border-emerald-500/35 text-emerald-200 flex items-center justify-between gap-2">
            <span>{channelNotice}</span>
            <button
              type="button"
              onClick={() => setChannelNotice(null)}
              className="text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {filteredDirectory.length === 0 || !focusedTenant ? (
          <div className="border border-white/12 bg-[#0b1017] p-10 text-center space-y-3">
            <div className="text-sm text-neutral-300">
              {directory.length === 0
                ? 'Loading Tailscale Hardware Empire Directory...'
                : 'No Hardware Empires are assigned to this CMS channel yet.'}
            </div>
            {directory.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveChannelFilter('all')}
                className="px-3.5 py-1.5 text-xs font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
              >
                Show All Channels
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* HERO 3D ROTATING HERALDIC SIGIL MEDALLION CAROUSEL + CENTER PEDESTAL */}
            <section
              aria-label="3D Tenant ID Heraldic Sigil Carousel"
              className="sigil-pedestal-stage relative pt-4 pb-6"
            >
              <div className="relative flex items-center justify-center gap-4 sm:gap-10 min-h-[300px] sm:min-h-[340px]">
                {/* Left Chevron Button */}
                {filteredDirectory.length > 1 && (
                  <button
                    type="button"
                    onClick={() => shiftFocus(-1)}
                    aria-label="Previous Tenant ID Sigil"
                    className="absolute left-0 sm:left-2 top-1/2 -translate-y-1/2 z-30 p-3 rounded-2xl border border-white/14 apple-vibrancy hover:border-[#d4af37]/65 text-neutral-200 hover:text-white transition-all apple-press cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}

                {/* Left Flanking Depth-Angled Neighbor Medallion */}
                {prevTenant && prevIndex !== null && (
                  <button
                    type="button"
                    onClick={() => setFocusedIndex(prevIndex)}
                    aria-label={`Select Tenant ${prevTenant.name}`}
                    style={{ transform: 'perspective(1200px) rotateY(28deg) scale(0.84)' }}
                    className="hidden md:flex flex-col items-center gap-3 opacity-60 hover:opacity-100 transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
                  >
                    <TenantSigilMedallion
                      tenantId={prevTenant.tenantId}
                      name={prevTenant.name}
                      channelSlug={prevTenant.cmsChannel?.channelSlug ?? 'bare-metal-sovereign'}
                      publishStatus={prevTenant.cmsChannel?.publishStatus}
                      active={false}
                      size="flank"
                    />
                    <div className="text-center space-y-0.5 max-w-[160px]">
                      <div className="font-mono text-[10px] text-neutral-400 truncate">
                        {prevTenant.tenantId}
                      </div>
                      <div className="font-display text-xs text-neutral-200 truncate">
                        {prevTenant.name}
                      </div>
                    </div>
                  </button>
                )}

                {/* CENTER PEDESTAL + ACTIVE 3D ROTATING SIGIL MEDALLION (Click to Lock Tenant ID & Enter Castle) */}
                <div className="relative z-20 flex flex-col items-center justify-center">
                  {/* Clickable Hovering Active 3D Medallion */}
                  <button
                    type="button"
                    disabled={busyTenantId === focusedTenant.tenantId}
                    onClick={() => void handleEnterTenant(focusedTenant)}
                    aria-label={`Lock Tenant ID ${focusedTenant.tenantId} (${focusedTenant.name}) on Bifrost Bridge and enter Camelot Castle`}
                    className="group relative z-20 cursor-pointer bg-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] rounded-full disabled:opacity-60"
                  >
                    <TenantSigilMedallion
                      key={focusedTenant.tenantId}
                      tenantId={focusedTenant.tenantId}
                      name={focusedTenant.name}
                      channelSlug={focusedTenant.cmsChannel?.channelSlug ?? 'bare-metal-sovereign'}
                      publishStatus={focusedTenant.cmsChannel?.publishStatus}
                      active
                      size="hero"
                    />
                  </button>

                  {/* Illuminated Geometric Center Pedestal Base */}
                  <div
                    aria-hidden="true"
                    className="relative -mt-6 w-72 sm:w-88 h-20 flex items-center justify-center pointer-events-none"
                  >
                    {/* Upward Volumetric Light Pillar */}
                    <div className="absolute bottom-8 w-44 h-28 bg-gradient-to-t from-[#d4af37]/24 via-cyan-400/10 to-transparent blur-xl" />
                    {/* Perspective-Flattened Pedestal Concentric Rune Rings */}
                    <div
                      style={{ transform: 'rotateX(72deg)' }}
                      className="relative w-64 sm:w-76 h-64 sm:h-76 flex items-center justify-center"
                    >
                      <div className="sigil-pedestal-ring absolute inset-0 rounded-full border-2 border-[#d4af37]/60 shadow-[0_0_32px_rgba(212,175,55,0.45)]" />
                      <div className="sigil-ring-slow absolute inset-4 rounded-full border border-dashed border-cyan-300/65" />
                      <div className="absolute inset-10 rounded-full border border-[#d4af37]/45 bg-[radial-gradient(circle,rgba(212,175,55,0.28)_0%,rgba(34,211,238,0.12)_52%,transparent_76%)]" />
                    </div>
                  </div>

                  {/* Direct Pedestal Tenant ID Lock & Enter Castle Action */}
                  <div className="relative z-30 -mt-1 flex flex-col items-center gap-2.5 text-center">
                    <div className="font-mono text-[11px] text-neutral-300 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
                      <span className="text-[#d4af37] font-semibold">{focusedTenant.tenantId}</span>
                      <span className="text-neutral-600" aria-hidden="true">·</span>
                      <span className="text-cyan-300">{focusedTenant.bridgeNodeName}</span>
                      <span className="text-neutral-600" aria-hidden="true">·</span>
                      <span>{focusedTenant.tailnetDomain}</span>
                    </div>
                    <button
                      type="button"
                      disabled={busyTenantId === focusedTenant.tenantId}
                      onClick={() => void handleEnterTenant(focusedTenant)}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-semibold tracking-wider uppercase bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] shadow-[0_8px_30px_rgba(212,175,55,0.34)] transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {busyTenantId === focusedTenant.tenantId
                        ? 'Fixing Tenant ID & Entering Castle...'
                        : 'Fix Tenant ID & Enter Castle'}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Right Flanking Depth-Angled Neighbor Medallion */}
                {nextTenant && nextIndex !== null && (
                  <button
                    type="button"
                    onClick={() => setFocusedIndex(nextIndex)}
                    aria-label={`Select Tenant ${nextTenant.name}`}
                    style={{ transform: 'perspective(1200px) rotateY(-28deg) scale(0.84)' }}
                    className="hidden md:flex flex-col items-center gap-3 opacity-60 hover:opacity-100 transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
                  >
                    <TenantSigilMedallion
                      tenantId={nextTenant.tenantId}
                      name={nextTenant.name}
                      channelSlug={nextTenant.cmsChannel?.channelSlug ?? 'bare-metal-sovereign'}
                      publishStatus={nextTenant.cmsChannel?.publishStatus}
                      active={false}
                      size="flank"
                    />
                    <div className="text-center space-y-0.5 max-w-[160px]">
                      <div className="font-mono text-[10px] text-neutral-400 truncate">
                        {nextTenant.tenantId}
                      </div>
                      <div className="font-display text-xs text-neutral-200 truncate">
                        {nextTenant.name}
                      </div>
                    </div>
                  </button>
                )}

                {/* Right Chevron Button */}
                {filteredDirectory.length > 1 && (
                  <button
                    type="button"
                    onClick={() => shiftFocus(1)}
                    aria-label="Next Tenant ID Sigil"
                    className="absolute right-0 sm:right-2 top-1/2 -translate-y-1/2 z-30 p-3 rounded-2xl border border-white/14 apple-vibrancy hover:border-[#d4af37]/65 text-neutral-200 hover:text-white transition-all apple-press cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </div>

              {/* Tenant Selector Index Bar */}
              {filteredDirectory.length > 1 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {filteredDirectory.map((item, idx) => {
                    const isSel = idx === safeIndex;
                    return (
                      <button
                        key={item.tenantId}
                        type="button"
                        onClick={() => setFocusedIndex(idx)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-mono transition-all apple-press cursor-pointer whitespace-nowrap shrink-0 border ${
                          isSel
                            ? 'bg-[#d4af37]/16 border-[#d4af37]/65 text-[#e5c158]'
                            : 'apple-vibrancy border-white/10 text-neutral-400 hover:text-white hover:border-white/25'
                        }`}
                      >
                        {item.tenantId}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* ACTIVE TENANT COMMAND & EXPRESSIONENGINE PROFILE PANEL */}
            <section className="overflow-hidden rounded-2xl border border-[#d4af37]/30 apple-vibrancy-strong">
              {/* Architectural Realm Panorama Header Strip */}
              <div className="relative h-36 sm:h-44 w-full overflow-hidden border-b border-white/10 bg-[#060910]">
                {showFocusedVideo && focusedVideo ? (
                  <video
                    key={`card-reel-${focusedTenant.tenantId}-${focusedVideo}`}
                    src={focusedVideo}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={resolveEmpireRealmArtwork(
                      focusedTenant.cmsChannel?.channelSlug,
                      focusedTenant.tenantId,
                    )}
                    alt={`${focusedTenant.name} Bifrost Bridge architectural realm`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#060910]/92 via-[#060910]/55 to-[#060910]/25"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0a0f18] via-transparent to-transparent"
                />
                <div className="absolute inset-x-5 sm:inset-x-6 bottom-4 flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-cyan-300 tabular-nums">
                      <span className="text-[#d4af37] font-semibold">{focusedTenant.tenantId}</span>
                      <span className="text-neutral-500" aria-hidden="true">·</span>
                      <span>{focusedTenant.cmsChannel?.channelTitle ?? 'Hardware Channel'}</span>
                      <span className="text-neutral-500" aria-hidden="true">·</span>
                      <span
                        className={
                          focusedTenant.cmsChannel?.publishStatus === 'FEATURED'
                            ? 'text-[#d4af37]'
                            : focusedTenant.cmsChannel?.publishStatus === 'MAINTENANCE'
                              ? 'text-amber-300'
                              : 'text-emerald-400'
                        }
                      >
                        {focusedTenant.cmsChannel?.publishStatus ?? 'OPEN'}
                      </span>
                      <span className="text-neutral-500" aria-hidden="true">·</span>
                      <span className="text-neutral-200 truncate">{focusedTenant.tailnetDomain}</span>
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-wide">
                      {focusedTenant.name}
                    </h2>
                  </div>
                </div>
              </div>

              {/* ExpressionEngine Summary & Action Controls */}
              <div className="p-5 sm:p-6 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-3xl">
                  {focusedTenant.expressionEngine
                    ? renderExpressionEngineTemplate(
                        focusedTenant.expressionEngine.templateMarkup,
                        focusedTenant.expressionEngine.templateVariables,
                        focusedTenant.expressionEngine.customFields,
                      )
                    : focusedTenant.cmsChannel?.heroTagline ?? focusedTenant.organization}
                </p>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {focusedTenant.expressionEngine && (
                    <button
                      type="button"
                      onClick={() => setProfileCmsTenantId(focusedTenant.tenantId)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border bg-white/[0.04] hover:bg-white/[0.08] text-[#e5c158] border-[#d4af37]/40 transition-all apple-press cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Profile CMS
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openChannelEditor(focusedTenant)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-all apple-press cursor-pointer whitespace-nowrap shrink-0 ${
                      channelEditorTenantId === focusedTenant.tenantId
                        ? 'bg-cyan-400 text-[#080b10] border-cyan-400'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] text-cyan-200 border-white/14'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Edit Fields
                  </button>
                  <button
                    type="button"
                    onClick={() => openVideoEditor(focusedTenant.tenantId)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/[0.08] text-neutral-200 border border-white/14 transition-all apple-press cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Film className="w-3.5 h-3.5 text-[#d4af37]" />
                    {showFocusedVideo ? 'Reel Video' : 'Attach Video'}
                  </button>
                  <button
                    type="button"
                    disabled={busyTenantId === focusedTenant.tenantId}
                    onClick={() => void handleEnterTenant(focusedTenant)}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-all apple-press whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {busyTenantId === focusedTenant.tenantId ? 'Entering Castle...' : 'Enter Castle'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Inline ExpressionEngine Channel & Custom Fields Editor Drawer */}
              {channelEditorTenantId === focusedTenant.tenantId && (
                <div className="p-5 bg-[#06090f] border-b border-cyan-500/35 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-cyan-300">
                      ExpressionEngine Channel Entry · {focusedTenant.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setChannelEditorTenantId(null)}
                      className="text-neutral-400 hover:text-white cursor-pointer"
                      aria-label="Close channel editor"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="space-y-1 text-[10px] text-neutral-400">
                      <span>Channel</span>
                      <select
                        value={draftSlug}
                        onChange={(e) => setDraftSlug(e.target.value as TenantCmsChannelSlug)}
                        className="w-full px-2.5 py-1.5 text-xs bg-[#0d1420] border border-white/15 text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="bare-metal-sovereign">Bare-Metal Sovereign</option>
                        <option value="cloud-relay">Cloud Relay Mesh</option>
                        <option value="edge-field">Edge Field Ops</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-[10px] text-neutral-400">
                      <span>Template</span>
                      <select
                        value={draftTemplate}
                        onChange={(e) => setDraftTemplate(e.target.value as TenantCmsTemplateMode)}
                        className="w-full px-2.5 py-1.5 text-xs bg-[#0d1420] border border-white/15 text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="cinematic-reel">Cinematic Reel</option>
                        <option value="telemetry-split">Telemetry Split</option>
                        <option value="compact-matrix">Compact Matrix</option>
                      </select>
                    </label>
                    <label className="space-y-1 text-[10px] text-neutral-400">
                      <span>Status</span>
                      <select
                        value={draftStatus}
                        onChange={(e) =>
                          setDraftStatus(e.target.value as 'OPEN' | 'FEATURED' | 'MAINTENANCE')
                        }
                        className="w-full px-2.5 py-1.5 text-xs bg-[#0d1420] border border-white/15 text-white focus:border-cyan-400 focus:outline-none"
                      >
                        <option value="OPEN">OPEN</option>
                        <option value="FEATURED">FEATURED</option>
                        <option value="MAINTENANCE">MAINTENANCE</option>
                      </select>
                    </label>
                  </div>

                  <label className="block space-y-1 text-[10px] text-neutral-400">
                    <span>Entry Summary</span>
                    <input
                      type="text"
                      value={draftTagline}
                      onChange={(e) => setDraftTagline(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-[#0d1420] border border-white/15 text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-neutral-400">
                      <span>Custom Fields ({draftFields.length}/6)</span>
                      {draftFields.length < 6 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftFields((prev) => [
                              ...prev,
                              {
                                key: `field-${prev.length + 1}`,
                                label: 'Custom Key',
                                value: 'Configured',
                              },
                            ])
                          }
                          className="text-cyan-300 hover:text-cyan-200 cursor-pointer"
                        >
                          + Add Field
                        </button>
                      )}
                    </div>
                    {draftFields.map((field, fIdx) => (
                      <div key={`${field.key}-${fIdx}`} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={field.label}
                          onChange={(e) =>
                            setDraftFields((prev) =>
                              prev.map((item, i) =>
                                i === fIdx ? { ...item, label: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Field Label"
                          className="w-36 px-2.5 py-1.5 text-xs bg-[#0d1420] border border-white/15 text-neutral-300 focus:border-cyan-400 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={field.value}
                          onChange={(e) =>
                            setDraftFields((prev) =>
                              prev.map((item, i) =>
                                i === fIdx ? { ...item, value: e.target.value } : item,
                              ),
                            )
                          }
                          placeholder="Field Value"
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#0d1420] border border-white/15 text-white focus:border-cyan-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftFields((prev) => prev.filter((_, i) => i !== fIdx))
                          }
                          aria-label="Remove custom field"
                          className="p-1.5 text-neutral-500 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setChannelEditorTenantId(null)}
                      className="px-3 py-1.5 text-xs text-neutral-300 hover:text-white border border-white/12 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={savingChannel}
                      onClick={() => void saveChannelEntry(focusedTenant.tenantId)}
                      className="px-4 py-1.5 text-xs font-semibold bg-cyan-400 hover:bg-cyan-300 text-[#080b10] cursor-pointer disabled:opacity-50"
                    >
                      {savingChannel ? 'Saving…' : 'Save Entry'}
                    </button>
                  </div>
                </div>
              )}

              {/* Inline Video Slot Editor Drawer */}
              {videoEditorTenantId === focusedTenant.tenantId && (
                <div className="p-4 sm:p-5 bg-[#06080d] border-b border-[#d4af37]/35 space-y-3">
                  <div className="flex items-center justify-between text-xs text-neutral-300">
                    <span className="font-medium">
                      Channel Ambient Video Reel (MP4 / WebM) · {focusedTenant.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setVideoEditorTenantId(null)}
                      className="text-neutral-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="url"
                      value={videoUrlDraft}
                      onChange={(e) => setVideoUrlDraft(e.target.value)}
                      placeholder="https://.../tenant-reel.mp4"
                      className="flex-1 min-w-[200px] px-3 py-2 text-xs bg-[#0d1420] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => saveTenantVideoUrl(focusedTenant.tenantId)}
                      className="px-3.5 py-2 text-xs font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
                    >
                      Save URL
                    </button>
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-cyan-300 hover:text-cyan-200 border border-cyan-400/35 bg-[#0b1524] cursor-pointer whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      Upload MP4 / WebM
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime"
                        onChange={(e) => handleLocalTenantVideo(focusedTenant.tenantId, e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Bottom Telemetry & 4-Node Hardware Fabric Grid */}
              <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* 4-Node Hardware Fabric */}
                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 apple-specular space-y-1 min-w-0">
                    <div className="flex items-center gap-1 text-[#d4af37] font-mono text-[10px] uppercase">
                      <Monitor className="w-3 h-3 shrink-0" />
                      Local OS
                    </div>
                    <div className="text-xs text-neutral-100 font-medium truncate">
                      {focusedTenant.localNodeName}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 apple-specular space-y-1 min-w-0">
                    <div className="flex items-center gap-1 text-amber-400 font-mono text-[10px] uppercase">
                      <ShieldCheck className="w-3 h-3 shrink-0" />
                      Authority
                    </div>
                    <div className="text-xs text-neutral-100 font-medium truncate">
                      {focusedTenant.authorityNodeName ?? 'Excalibur'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 apple-specular space-y-1 min-w-0">
                    <div className="flex items-center gap-1 text-cyan-400 font-mono text-[10px] uppercase">
                      <Server className="w-3 h-3 shrink-0" />
                      VPS Hub
                    </div>
                    <div className="text-xs text-neutral-100 font-medium truncate">
                      {focusedTenant.bridgeNodeName}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 apple-specular space-y-1 min-w-0">
                    <div className="flex items-center gap-1 text-emerald-400 font-mono text-[10px] uppercase">
                      <Smartphone className="w-3 h-3 shrink-0" />
                      Edge
                    </div>
                    <div className="text-xs text-neutral-100 font-medium truncate">
                      {focusedTenant.edgeNodeName}
                    </div>
                  </div>
                </div>

                {/* ExpressionEngine Custom Fields & Watchtower Readout */}
                <div className="lg:col-span-5 space-y-3">
                  {focusedTenant.cmsChannel?.customFields &&
                    focusedTenant.cmsChannel.customFields.length > 0 && (
                      <div
                        className={
                          effectiveTemplate === 'telemetry-split'
                            ? 'grid grid-cols-1 gap-1.5'
                            : 'grid grid-cols-2 gap-x-4 gap-y-2'
                        }
                      >
                        {focusedTenant.cmsChannel.customFields.map((field) => (
                          <div
                            key={field.key}
                            className={
                              effectiveTemplate === 'telemetry-split'
                                ? 'flex items-center justify-between gap-2 text-xs'
                                : 'min-w-0 space-y-0.5 text-xs'
                            }
                          >
                            <span className="font-mono text-[10px] text-neutral-500 truncate block">
                              {field.label}
                            </span>
                            <span className="text-neutral-200 font-medium truncate block">
                              {field.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                  <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-neutral-400 tabular-nums">
                    <div className="flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{focusedTenant.watchtowerStatus}</span>
                      <span aria-hidden="true">·</span>
                      <span>{focusedTenant.allowedCartridgeCount} cartridges</span>
                    </div>
                    {focusedTenant.expressionEngine && (
                      <span className="text-[#d4af37]">
                        {focusedTenant.expressionEngine.entryId} ·{' '}
                        {focusedTenant.expressionEngine.portfolioSync.enabled
                          ? 'Portfolio Sync'
                          : 'Local Profile'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      <footer className="relative z-20 px-5 sm:px-8 py-3.5 border-t border-white/10 bg-[#05080f]/80 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500">
        <span>
          Use Left / Right arrows or click flanking sigils to rotate Tenant IDs onto the center pedestal
        </span>
        <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
          {safeIndex + 1} / {Math.max(1, filteredDirectory.length)} Active Sigil · {directory.length} Total Channels
        </span>
      </footer>

      {/* Full ExpressionEngine Tenant Profile CMS Modal */}
      {profileCmsTenantId && (() => {
        const target = directory.find((t) => t.tenantId === profileCmsTenantId);
        if (!target || !target.expressionEngine) return null;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`ExpressionEngine Profile CMS for ${target.name}`}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
          >
            <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#d4af37]/35 apple-vibrancy-strong">
              <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10 apple-vibrancy">
                <span className="font-mono text-xs text-[#e5c158]">
                  ExpressionEngine Tenant Profile CMS · {target.name}
                </span>
                <button
                  type="button"
                  onClick={() => setProfileCmsTenantId(null)}
                  aria-label="Close ExpressionEngine Profile CMS"
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4">
                <ExpressionEngineTenantProfilePanel
                  tenantId={target.tenantId}
                  tenantName={target.name}
                  tailnetDomain={target.tailnetDomain}
                  gateSecret={gateSecretRequired ? gateSecret : undefined}
                  initialProfile={target.expressionEngine}
                  auth2Session={auth2Session}
                  compact
                  onSaved={(_updatedTenant, updatedDir) => {
                    if (updatedDir && onDirectoryUpdated) {
                      onDirectoryUpdated(updatedDir);
                    }
                    setChannelNotice(
                      `Updated ExpressionEngine tenant profile for ${target.name}.`,
                    );
                  }}
                />
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
