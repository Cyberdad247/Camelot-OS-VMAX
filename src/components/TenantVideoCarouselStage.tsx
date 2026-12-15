import { useState } from 'react';
import type { ChangeEvent, PointerEvent } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Film,
  Fingerprint,
  GitBranch,
  Monitor,
  Plus,
  Server,
  Shield,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import type {
  EmpireTenantDirectoryItem,
  EmpireTenantSession,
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
  onOpenForgeModal: () => void;
  onReplayIntro: () => void;
}

const TENANT_ARTWORK_FALLBACKS = [
  CAMELOT_CITADEL_INTRO_IMG,
  KNIGHT_STYLE_PORTRAITS.hyperArthur,
  KNIGHT_STYLE_PORTRAITS.hyperAnya,
];

export function TenantVideoCarouselStage({
  directory,
  gateSecretRequired,
  onEnterEmpire,
  onOpenForgeModal,
  onReplayIntro,
}: TenantVideoCarouselStageProps) {
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [operatorHandle, setOperatorHandle] = useState('Arch-Sovereign');
  const [gateSecret, setGateSecret] = useState('');
  const [busyTenantId, setBusyTenantId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [tenantVideos, setTenantVideos] = useState<Record<string, string>>(
    () => loadCustomVideoSlots().tenantVideos,
  );
  const [videoEditorTenantId, setVideoEditorTenantId] = useState<string | null>(null);
  const [videoUrlDraft, setVideoUrlDraft] = useState('');
  const [failedVideos, setFailedVideos] = useState<Record<string, boolean>>({});

  const safeIndex = directory.length > 0 ? Math.min(focusedIndex, directory.length - 1) : 0;
  const focusedTenant = directory[safeIndex] ?? null;

  const shiftFocus = (delta: -1 | 1) => {
    if (directory.length === 0) return;
    setFocusedIndex((prev) => (prev + delta + directory.length) % directory.length);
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

  const openVideoEditor = (tenantId: string) => {
    setVideoEditorTenantId(tenantId);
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
          <span className="text-[#d4af37] font-medium">02 Tenant Carousel</span>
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

      {/* Main Carousel Stage */}
      <main className="relative z-20 flex-1 max-w-7xl w-full mx-auto px-6 sm:px-10 py-8 flex flex-col justify-center space-y-6 animate-page-fade-enter">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#d4af37]">
              PWA Shell Authorized · Hardware Node Empires
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white tracking-wide">
              Select Hardware Empire Cluster
            </h1>
            <p className="text-sm text-neutral-400 max-w-2xl">
              Empires are physical &amp; Tailscale hardware clusters (Cybertronia, Excalibur, S26, Camelot-VPS Hub). Mount an Empire to access your authorized PWA Cartridges including Kickbox Audio and 1VIZION RCRDS.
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

        {error && (
          <div className="px-4 py-2.5 text-xs bg-rose-950/40 border border-rose-500/40 text-rose-200">
            {error}
          </div>
        )}

        {/* Video-Backed Tenant Cards Grid / Carousel */}
        {directory.length === 0 ? (
          <div className="border border-white/12 bg-[#0b1017] p-10 text-center space-y-3">
            <div className="text-sm text-neutral-300">Loading Tailscale Tenant Directory...</div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
            {directory.map((tenant, idx) => {
              const isFocused = idx === safeIndex;
              const customVideo = tenantVideos[tenant.tenantId];
              const showVideo = Boolean(customVideo && !failedVideos[tenant.tenantId]);
              const fallbackArt =
                TENANT_ARTWORK_FALLBACKS[idx % TENANT_ARTWORK_FALLBACKS.length];
              const isBusy = busyTenantId === tenant.tenantId;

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
                    {/* Top 16:9 Video / Animated Artwork Canvas */}
                    <div className="relative h-52 w-full overflow-hidden border-b border-white/10 bg-[#06080d]">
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
                      <div className="absolute inset-0 bg-gradient-to-t from-[#090e15] via-[#090e15]/35 to-transparent" />
                      <div className="absolute inset-0 camelot-scanlines opacity-40 pointer-events-none" />

                      {/* Video Slot Trigger */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openVideoEditor(tenant.tenantId);
                        }}
                        className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium bg-[#06080d]/85 hover:bg-[#0d1420] text-neutral-200 border border-white/15 cursor-pointer"
                      >
                        <Film className="w-3 h-3 text-[#d4af37]" />
                        {showVideo ? 'Change Video' : 'Attach Video'}
                      </button>

                      {/* Bottom Overlay Title */}
                      <div className="absolute bottom-3 left-4 right-4">
                        <div className="font-mono text-[10px] text-cyan-300 truncate">
                          {tenant.tailnetDomain}
                        </div>
                        <h2 className="font-display text-xl font-semibold text-white tracking-wide truncate mt-0.5">
                          {tenant.name}
                        </h2>
                      </div>
                    </div>

                    {/* Inline Video Slot Editor Popover */}
                    {videoEditorTenantId === tenant.tenantId && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="p-3.5 bg-[#06080d] border-b border-[#d4af37]/35 space-y-2.5"
                      >
                        <div className="flex items-center justify-between text-[11px] text-neutral-300">
                          <span className="font-medium">Tenant Reel Video (MP4 / WebM)</span>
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

                    {/* Hardware Cluster Nodes Breakdown */}
                    <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-3">
                        <div className="text-xs text-neutral-400 truncate">
                          {tenant.organization}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/10 text-[11px]">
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
        <span>Authorized PWA Cartridges (Kickbox Audio · 1VIZION RCRDS · Google Drive · Knight Sanctum) mount automatically inside your Hardware Empire</span>
        <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
          {directory.length} Hardware Empires
        </span>
      </footer>
    </div>
  );
}
