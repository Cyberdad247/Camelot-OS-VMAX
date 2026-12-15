import { useMemo, useState } from 'react';
import type { ChangeEvent, PointerEvent } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Film,
  Fingerprint,
  LayoutGrid,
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
  EmpireTenantDirectoryItem,
  EmpireTenantSession,
  TenantCmsChannelSlug,
  TenantCmsCustomField,
  TenantCmsTemplateMode,
} from '../shared/types.ts';
import {
  CAMELOT_CITADEL_INTRO_IMG,
  KNIGHT_STYLE_PORTRAITS,
  loadCustomVideoSlots,
  saveCustomVideoSlots,
} from '../assets/camelotMediaAssets.ts';

interface TenantVideoCarouselStageProps {
  directory: EmpireTenantDirectoryItem[];
  gateSecretRequired: boolean;
  onEnterEmpire: (session: EmpireTenantSession) => void;
  onDirectoryUpdated?: (directory: EmpireTenantDirectoryItem[]) => void;
  onOpenForgeModal: () => void;
  onReplayIntro: () => void;
}

const TENANT_ARTWORK_FALLBACKS = [
  CAMELOT_CITADEL_INTRO_IMG,
  KNIGHT_STYLE_PORTRAITS.hyperArthur,
  KNIGHT_STYLE_PORTRAITS.hyperAnya,
];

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
  onEnterEmpire,
  onDirectoryUpdated,
  onOpenForgeModal,
  onReplayIntro,
}: TenantVideoCarouselStageProps) {
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [operatorHandle, setOperatorHandle] = useState('Arch-Sovereign');
  const [gateSecret, setGateSecret] = useState('');
  const [busyTenantId, setBusyTenantId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [channelNotice, setChannelNotice] = useState<string | null>(null);

  // ExpressionEngine CMS Channel Filter & Global Layout Override
  const [activeChannelFilter, setActiveChannelFilter] = useState<'all' | TenantCmsChannelSlug>('all');
  const [layoutOverride, setLayoutOverride] = useState<'entry' | TenantCmsTemplateMode>('entry');

  // ExpressionEngine Custom Field Editor State
  const [channelEditorTenantId, setChannelEditorTenantId] = useState<string | null>(null);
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

  const filteredDirectory = useMemo(() => {
    if (activeChannelFilter === 'all') return directory;
    return directory.filter(
      (item) => (item.cmsChannel?.channelSlug ?? 'bare-metal-sovereign') === activeChannelFilter,
    );
  }, [directory, activeChannelFilter]);

  const safeIndex =
    filteredDirectory.length > 0 ? Math.min(focusedIndex, filteredDirectory.length - 1) : 0;
  const focusedTenant = filteredDirectory[safeIndex] ?? null;

  const shiftFocus = (delta: -1 | 1) => {
    if (filteredDirectory.length === 0) return;
    setFocusedIndex(
      (prev) => (prev + delta + filteredDirectory.length) % filteredDirectory.length,
    );
  };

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

  const handleSlidePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    el.dataset.tilting = 'true';
    el.style.setProperty('--rx', `${((0.5 - py) * 7).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${((px - 0.5) * 9).toFixed(2)}deg`);
    el.style.setProperty('--tz', '12px');
    el.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
  };

  const handleSlidePointerLeave = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.dataset.tilting = 'false';
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--tz', '0px');
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#06080d] text-white flex flex-col justify-between">
      {/* Ambient Background Stage matching Focused Tenant */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        {focusedTenant && tenantVideos[focusedTenant.tenantId] && !failedVideos[focusedTenant.tenantId] ? (
          <video
            key={`bg-${focusedTenant.tenantId}-${tenantVideos[focusedTenant.tenantId]}`}
            src={tenantVideos[focusedTenant.tenantId]}
            autoPlay
            loop
            muted
            playsInline
            className="w-full h-full object-cover opacity-22"
          />
        ) : (
          <img
            src={TENANT_ARTWORK_FALLBACKS[safeIndex % TENANT_ARTWORK_FALLBACKS.length]}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-20 citadel-ken-burns"
          />
        )}
        <div className="absolute inset-0 camelot-heraldic-grid opacity-55" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#06080d]/92 via-[#06080d]/72 to-[#06080d]/98" />
      </div>

      {/* Top Bar (3-Zone Contract) */}
      <header className="relative z-20 flex items-center justify-between gap-6 px-6 sm:px-10 py-5 border-b border-white/10">
        <span className="font-display text-lg font-semibold tracking-[0.2em] text-white whitespace-nowrap shrink-0">
          Camelot-OS
        </span>

        <div className="hidden md:flex items-center gap-3 text-xs text-neutral-400">
          <span className="text-neutral-500">01 Bio-Auth</span>
          <span aria-hidden="true">/</span>
          <span className="text-[#d4af37] font-medium">02 Channel Carousel</span>
          <span aria-hidden="true">/</span>
          <span>03 Empire Hub</span>
          <span aria-hidden="true">/</span>
          <span>04 Knight Sanctum</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onReplayIntro}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-neutral-300 hover:text-white border border-white/12 bg-[#0b1017]/90 whitespace-nowrap cursor-pointer"
          >
            <Fingerprint className="w-3.5 h-3.5 text-cyan-300" />
            Bio-Auth
          </button>
          <button
            type="button"
            onClick={onOpenForgeModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Forge Hardware Empire
          </button>
        </div>
      </header>

      {/* Main ExpressionEngine Channel Carousel Stage */}
      <main className="relative z-20 flex-1 max-w-7xl w-full mx-auto px-6 sm:px-10 py-8 flex flex-col justify-center space-y-6 animate-page-fade-enter">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#d4af37]">
              ExpressionEngine Channel Engine · Hardware Node Empires
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white tracking-wide">
              Select Hardware Empire Channel
            </h1>
            <p className="text-sm text-neutral-400 max-w-2xl">
              Filter by CMS channel, switch card template layouts, and customize hardware cluster fields before mounting your authorized PWA Cartridges (Kickbox Audio, 1VIZION RCRDS, Sanctum).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={operatorHandle}
              onChange={(e) => setOperatorHandle(e.target.value)}
              aria-label="Operator Handle"
              placeholder="Operator Handle"
              className="w-40 px-3 py-2 text-xs bg-[#0b1017] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
            />
            {gateSecretRequired && (
              <input
                type="password"
                value={gateSecret}
                onChange={(e) => setGateSecret(e.target.value)}
                aria-label="Bifrost Gate Secret"
                placeholder="Gate Secret"
                className="w-36 px-3 py-2 text-xs bg-[#0b1017] border border-[#d4af37]/45 text-white focus:border-[#d4af37] focus:outline-none"
              />
            )}
            <button
              type="button"
              onClick={() => shiftFocus(-1)}
              aria-label="Previous tenant empire"
              className="p-2 border border-white/15 bg-[#0b1017] text-neutral-300 hover:text-white hover:border-[#d4af37]/50 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftFocus(1)}
              aria-label="Next tenant empire"
              className="p-2 border border-white/15 bg-[#0b1017] text-neutral-300 hover:text-white hover:border-[#d4af37]/50 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ExpressionEngine Channel Filter Bar + Template Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-white/10 py-3">
          <div
            role="group"
            aria-label="CMS Channel Filter"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#0b1017] border border-white/12"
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
                  className={`px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#172131] text-white'
                      : 'text-neutral-400 hover:text-neutral-200'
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
            className="flex flex-wrap items-center gap-1 p-1 bg-[#0b1017] border border-white/12"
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
                className={`px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

        {/* Dynamic Channel Cards Grid */}
        {filteredDirectory.length === 0 ? (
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
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
            {filteredDirectory.map((tenant, idx) => {
              const isFocused = idx === safeIndex;
              const customVideo = tenantVideos[tenant.tenantId];
              const showVideo = Boolean(customVideo && !failedVideos[tenant.tenantId]);
              const fallbackArt =
                TENANT_ARTWORK_FALLBACKS[idx % TENANT_ARTWORK_FALLBACKS.length];
              const isBusy = busyTenantId === tenant.tenantId;
              const cms = tenant.cmsChannel;
              const effectiveTemplate: TenantCmsTemplateMode =
                layoutOverride === 'entry'
                  ? cms?.templateMode ?? 'cinematic-reel'
                  : layoutOverride;

              return (
                <div key={tenant.tenantId} className="empire-card-stage flex flex-col">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setFocusedIndex(idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setFocusedIndex(idx);
                      }
                    }}
                    onPointerMove={handleSlidePointerMove}
                    onPointerLeave={handleSlidePointerLeave}
                    data-selected={isFocused ? 'true' : 'false'}
                    className={`empire-card-3d group relative flex-1 flex flex-col justify-between overflow-hidden border text-left transition-colors cursor-pointer ${
                      isFocused
                        ? 'border-[#d4af37]/75 bg-[#0d1420]'
                        : 'border-white/12 hover:border-white/30 bg-[#090e15]'
                    }`}
                  >
                    {/* Top Media / Template Canvas */}
                    <div
                      className={`relative w-full overflow-hidden border-b border-white/10 bg-[#06080d] ${
                        effectiveTemplate === 'compact-matrix'
                          ? 'h-32'
                          : effectiveTemplate === 'telemetry-split'
                            ? 'h-40'
                            : 'h-52'
                      }`}
                    >
                      {showVideo ? (
                        <video
                          key={customVideo}
                          src={customVideo}
                          autoPlay
                          loop
                          muted
                          playsInline
                          onError={() =>
                            setFailedVideos((prev) => ({ ...prev, [tenant.tenantId]: true }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={fallbackArt}
                          alt={`${tenant.name} sovereign citadel preview`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#090e15] via-[#090e15]/45 to-transparent" />
                      <div className="absolute inset-0 camelot-scanlines opacity-40 pointer-events-none" />

                      {/* Media + CMS Channel Controls */}
                      <div className="absolute top-3 right-3 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openChannelEditor(tenant);
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                            channelEditorTenantId === tenant.tenantId
                              ? 'bg-[#d4af37] text-[#080b10] border-[#d4af37]'
                              : 'bg-[#06080d]/85 hover:bg-[#0d1420] text-cyan-200 border-white/15'
                          }`}
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          Edit Fields
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openVideoEditor(tenant.tenantId);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#06080d]/85 hover:bg-[#0d1420] text-neutral-200 border border-white/15 cursor-pointer"
                        >
                          <Film className="w-3 h-3 text-[#d4af37]" />
                          {showVideo ? 'Video' : 'Attach Video'}
                        </button>
                      </div>

                      {/* Channel Metadata Text + Title (Zero Pill Discipline) */}
                      <div className="absolute bottom-3 left-4 right-4">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-cyan-300">
                          <span>{cms?.channelTitle ?? 'Hardware Channel'}</span>
                          <span className="text-neutral-500" aria-hidden="true">·</span>
                          <span
                            className={
                              cms?.publishStatus === 'FEATURED'
                                ? 'text-[#d4af37]'
                                : cms?.publishStatus === 'MAINTENANCE'
                                  ? 'text-amber-300'
                                  : 'text-emerald-400'
                            }
                          >
                            {cms?.publishStatus ?? 'OPEN'}
                          </span>
                          <span className="text-neutral-500" aria-hidden="true">·</span>
                          <span className="text-neutral-300 truncate">{tenant.tailnetDomain}</span>
                        </div>
                        <h2 className="font-display text-xl font-semibold text-white tracking-wide truncate mt-0.5">
                          {tenant.name}
                        </h2>
                      </div>
                    </div>

                    {/* Inline ExpressionEngine Channel & Custom Fields Editor */}
                    {channelEditorTenantId === tenant.tenantId && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="p-4 bg-[#06090f] border-b border-cyan-500/35 space-y-3"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-cyan-300">
                            ExpressionEngine Channel Entry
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

                        <div className="grid grid-cols-3 gap-2">
                          <label className="space-y-1 text-[10px] text-neutral-400">
                            <span>Channel</span>
                            <select
                              value={draftSlug}
                              onChange={(e) =>
                                setDraftSlug(e.target.value as TenantCmsChannelSlug)
                              }
                              className="w-full px-2 py-1.5 text-[11px] bg-[#0d1420] border border-white/15 text-white focus:border-cyan-400 focus:outline-none"
                            >
                              <option value="bare-metal-sovereign">Bare-Metal</option>
                              <option value="cloud-relay">Cloud Relay</option>
                              <option value="edge-field">Edge Field</option>
                            </select>
                          </label>
                          <label className="space-y-1 text-[10px] text-neutral-400">
                            <span>Template</span>
                            <select
                              value={draftTemplate}
                              onChange={(e) =>
                                setDraftTemplate(e.target.value as TenantCmsTemplateMode)
                              }
                              className="w-full px-2 py-1.5 text-[11px] bg-[#0d1420] border border-white/15 text-white focus:border-cyan-400 focus:outline-none"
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
                                setDraftStatus(
                                  e.target.value as 'OPEN' | 'FEATURED' | 'MAINTENANCE',
                                )
                              }
                              className="w-full px-2 py-1.5 text-[11px] bg-[#0d1420] border border-white/15 text-white focus:border-cyan-400 focus:outline-none"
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
                            className="w-full px-2.5 py-1.5 text-[11px] bg-[#0d1420] border border-white/15 text-white focus:border-cyan-400 focus:outline-none"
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
                            <div key={`${field.key}-${fIdx}`} className="flex items-center gap-1.5">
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
                                className="w-28 px-2 py-1 text-[11px] bg-[#0d1420] border border-white/15 text-neutral-300 focus:border-cyan-400 focus:outline-none"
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
                                className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-[#0d1420] border border-white/15 text-white focus:border-cyan-400 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftFields((prev) => prev.filter((_, i) => i !== fIdx))
                                }
                                aria-label="Remove custom field"
                                className="p-1 text-neutral-500 hover:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setChannelEditorTenantId(null)}
                            className="px-2.5 py-1.5 text-[11px] text-neutral-300 hover:text-white border border-white/12 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingChannel}
                            onClick={() => void saveChannelEntry(tenant.tenantId)}
                            className="px-3 py-1.5 text-[11px] font-semibold bg-cyan-400 hover:bg-cyan-300 text-[#080b10] cursor-pointer disabled:opacity-50"
                          >
                            {savingChannel ? 'Saving…' : 'Save Entry'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Video Slot Editor Popover */}
                    {videoEditorTenantId === tenant.tenantId && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="p-3.5 bg-[#06080d] border-b border-[#d4af37]/35 space-y-2.5"
                      >
                        <div className="flex items-center justify-between text-[11px] text-neutral-300">
                          <span className="font-medium">Channel Reel Video (MP4 / WebM)</span>
                          <button
                            type="button"
                            onClick={() => setVideoEditorTenantId(null)}
                            className="text-neutral-400 hover:text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            type="url"
                            value={videoUrlDraft}
                            onChange={(e) => setVideoUrlDraft(e.target.value)}
                            placeholder="https://.../tenant-reel.mp4"
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] bg-[#0d1420] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => saveTenantVideoUrl(tenant.tenantId)}
                            className="px-2.5 py-1.5 text-[11px] font-semibold bg-[#d4af37] text-[#080b10] cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-cyan-300 hover:text-cyan-200 cursor-pointer">
                          <Upload className="w-3 h-3" />
                          Upload local MP4 / WebM file
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            onChange={(e) => handleLocalTenantVideo(tenant.tenantId, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    )}

                    {/* Body Rendering Driven by Effective CMS Template Layout */}
                    <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-3">
                        <p className="text-xs text-neutral-400 leading-relaxed line-clamp-2">
                          {cms?.heroTagline ?? tenant.organization}
                        </p>

                        {/* Dynamic ExpressionEngine Custom Fields Grid */}
                        {cms?.customFields && cms.customFields.length > 0 && (
                          <div
                            className={`pt-2.5 border-t border-white/10 ${
                              effectiveTemplate === 'telemetry-split'
                                ? 'grid grid-cols-1 gap-1.5'
                                : 'grid grid-cols-2 gap-x-3 gap-y-2'
                            }`}
                          >
                            {cms.customFields.map((field) => (
                              <div
                                key={field.key}
                                className={
                                  effectiveTemplate === 'telemetry-split'
                                    ? 'flex items-center justify-between gap-2 text-[11px]'
                                    : 'min-w-0 space-y-0.5 text-[11px]'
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

                        {/* 4-Node Hardware Fabric Breakdown */}
                        <div className="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-white/10 text-[11px]">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1 text-[#d4af37] font-mono text-[9px] uppercase">
                              <Monitor className="w-3 h-3 shrink-0" />
                              Local OS
                            </div>
                            <div className="text-neutral-200 font-medium truncate">
                              {tenant.localNodeName}
                            </div>
                          </div>
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1 text-amber-400 font-mono text-[9px] uppercase">
                              <ShieldCheck className="w-3 h-3 shrink-0" />
                              Authority
                            </div>
                            <div className="text-neutral-200 font-medium truncate">
                              {tenant.authorityNodeName ?? 'Excalibur'}
                            </div>
                          </div>
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1 text-cyan-400 font-mono text-[9px] uppercase">
                              <Server className="w-3 h-3 shrink-0" />
                              VPS Hub
                            </div>
                            <div className="text-neutral-200 font-medium truncate">
                              {tenant.bridgeNodeName}
                            </div>
                          </div>
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-1 text-emerald-400 font-mono text-[9px] uppercase">
                              <Smartphone className="w-3 h-3 shrink-0" />
                              Edge
                            </div>
                            <div className="text-neutral-200 font-medium truncate">
                              {tenant.edgeNodeName}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 font-mono text-[11px] text-neutral-400 tabular-nums">
                          <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span>{tenant.watchtowerStatus}</span>
                          <span aria-hidden="true">·</span>
                          <span>{tenant.allowedCartridgeCount} cartridges</span>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleEnterTenant(tenant);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                            isFocused
                              ? 'bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10]'
                              : 'bg-[#121a26] hover:bg-[#1a2536] text-white border border-white/15'
                          }`}
                        >
                          {isBusy ? 'Mounting...' : 'Mount Empire'}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <footer className="relative z-20 px-6 sm:px-10 py-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500">
        <span>
          Authorized PWA Cartridges (Kickbox Audio · 1VIZION RCRDS · Google Drive · Knight Sanctum) mount automatically inside your Hardware Empire
        </span>
        <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
          {filteredDirectory.length} / {directory.length} Channel Entries
        </span>
      </footer>
    </div>
  );
}
