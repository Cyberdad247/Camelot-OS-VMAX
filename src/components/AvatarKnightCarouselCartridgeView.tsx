import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type {
  ArmorAlloyId,
  CoreColorId,
  EmpireTenantProfile,
  EmpireTenantSession,
  HelmStyleId,
  WorkspaceSectionId,
} from '../shared/types.ts';

interface AvatarKnightCarouselCartridgeViewProps {
  empireSession: EmpireTenantSession;
  onTenantUpdated: (tenant: EmpireTenantProfile) => void;
  onNavigate: (view: WorkspaceSectionId) => void;
}

export function AvatarKnightCarouselCartridgeView({
  empireSession,
  onTenantUpdated,
  onNavigate,
}: AvatarKnightCarouselCartridgeViewProps) {
  const tenant = empireSession.tenant;
  const activeKnight =
    tenant.knights.find((k) => k.id === tenant.activeKnightId) ?? tenant.knights[0];

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [knightName, setKnightName] = useState('');
  const [knightCallsign, setKnightCallsign] = useState('');
  const [knightRole, setKnightRole] = useState('');
  const [knightAlloy, setKnightAlloy] = useState<ArmorAlloyId>('obsidian-steel');
  const [knightHelm, setKnightHelm] = useState<HelmStyleId>('sovereign');
  const [knightCore, setKnightCore] = useState<CoreColorId>('luxora-gold');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${empireSession.sessionToken}`,
  };

  const handleSelectKnight = async (knightId: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/empire/tenants/knights', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ selectKnightId: knightId }),
      });
      const data = await res.json();
      if (res.ok && data.tenant) {
        onTenantUpdated(data.tenant as EmpireTenantProfile);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateKnight = async () => {
    if (knightName.trim().length < 2) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/empire/tenants/knights', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          name: knightName.trim(),
          callsign: knightCallsign.trim() || undefined,
          role: knightRole.trim() || undefined,
          alloy: knightAlloy,
          helm: knightHelm,
          coreColor: knightCore,
        }),
      });
      const data = await res.json();
      if (res.ok && data.tenant) {
        onTenantUpdated(data.tenant as EmpireTenantProfile);
        setKnightName('');
        setKnightCallsign('');
        setKnightRole('');
        setShowCreateForm(false);
        setNotice(`Forged ${data.knight.name} (${data.knight.callsign}) in ${tenant.name}.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCardPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    el.dataset.tilting = 'true';
    el.style.setProperty('--rx', `${((0.5 - py) * 10).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${((px - 0.5) * 12).toFixed(2)}deg`);
    el.style.setProperty('--tz', '10px');
    el.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
  };

  const handleCardPointerLeave = (e: PointerEvent<HTMLButtonElement>, active: boolean) => {
    const el = e.currentTarget;
    el.dataset.tilting = 'false';
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--tz', active ? '8px' : '0px');
  };

  const scrollCarousel = (dir: -1 | 1) => {
    carouselRef.current?.scrollBy({ left: dir * 290, behavior: 'smooth' });
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.24em] text-[#d4af37]">
            SLOT-09 Cartridge · Avatar Knight Carousel ({tenant.name})
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-wide mt-1">
            Avatar Knight Roster &amp; Selection
          </h1>
          <p className="text-xs text-neutral-400 mt-1">
            Select your active tenant Avatar Knight or forge a new knight card directly into{' '}
            <span className="font-mono text-neutral-200">{tenant.tailnetDomain}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => scrollCarousel(-1)}
            aria-label="Scroll knights left"
            className="p-2 bg-[#0c1118] border border-white/15 text-neutral-300 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollCarousel(1)}
            aria-label="Scroll knights right"
            className="p-2 bg-[#0c1118] border border-white/15 text-neutral-300 hover:text-white cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#121924] hover:bg-[#1a2434] text-white border border-white/15 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
            {showCreateForm ? 'Close Creator' : 'Create Knight'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('forge')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Open 3D Forge
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {notice && (
        <div className="px-4 py-2.5 text-xs bg-emerald-950/30 border border-emerald-500/35 text-emerald-200">
          {notice}
        </div>
      )}

      {/* Create Knight Drawer */}
      {showCreateForm && (
        <section className="border border-[#d4af37]/40 bg-[#0b1018] p-5 space-y-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#d4af37]">
            Forge New Tenant Avatar Knight
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <div className="lg:col-span-2 space-y-1">
              <label className="block font-mono text-[10px] uppercase text-neutral-400">
                Knight Name
              </label>
              <input
                type="text"
                value={knightName}
                onChange={(e) => setKnightName(e.target.value)}
                placeholder="e.g. Sir Lancelot"
                maxLength={42}
                className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-neutral-400">
                Callsign
              </label>
              <input
                type="text"
                value={knightCallsign}
                onChange={(e) => setKnightCallsign(e.target.value)}
                placeholder="LANCE-05"
                maxLength={24}
                className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-neutral-400">
                Role
              </label>
              <input
                type="text"
                value={knightRole}
                onChange={(e) => setKnightRole(e.target.value)}
                placeholder="Edge Sentinel"
                maxLength={48}
                className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-neutral-400">
                Alloy / Helm / Core
              </label>
              <div className="grid grid-cols-3 gap-1">
                <select
                  value={knightAlloy}
                  onChange={(e) => setKnightAlloy(e.target.value as ArmorAlloyId)}
                  className="px-1.5 py-2 text-[11px] bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                >
                  <option value="obsidian-steel">Obsidian</option>
                  <option value="burnished-gold">Gold</option>
                  <option value="titanium-slate">Titanium</option>
                  <option value="emerald-plate">Emerald</option>
                </select>
                <select
                  value={knightHelm}
                  onChange={(e) => setKnightHelm(e.target.value as HelmStyleId)}
                  className="px-1.5 py-2 text-[11px] bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                >
                  <option value="sovereign">Sovereign</option>
                  <option value="sentinel">Sentinel</option>
                  <option value="archsage">Archsage</option>
                  <option value="valkyrie">Valkyrie</option>
                </select>
                <select
                  value={knightCore}
                  onChange={(e) => setKnightCore(e.target.value as CoreColorId)}
                  className="px-1.5 py-2 text-[11px] bg-[#080b10] border border-white/15 text-white focus:border-[#d4af37] focus:outline-none"
                >
                  <option value="luxora-gold">Gold</option>
                  <option value="emerald-pulse">Emerald</option>
                  <option value="frost-silver">Frost</option>
                  <option value="crimson-guard">Crimson</option>
                </select>
              </div>
            </div>
            <button
              type="button"
              disabled={busy || knightName.trim().length < 2}
              onClick={() => void handleCreateKnight()}
              className="py-2 px-4 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer disabled:opacity-45"
            >
              {busy ? 'Forging…' : 'Forge Knight'}
            </button>
          </div>
        </section>
      )}

      {/* Horizontal 3D Selection Carousel */}
      <section aria-label="Avatar Knight Carousel">
        <div
          ref={carouselRef}
          className="flex gap-4 overflow-x-auto pb-3 pt-1 snap-x snap-mandatory"
          role="list"
        >
          {tenant.knights.map((knight) => {
            const active = knight.id === tenant.activeKnightId;
            return (
              <div key={knight.id} className="empire-card-stage w-72 shrink-0 snap-start" role="listitem">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSelectKnight(knight.id)}
                  onPointerMove={handleCardPointerMove}
                  onPointerLeave={(e) => handleCardPointerLeave(e, active)}
                  data-selected={active ? 'true' : 'false'}
                  style={{ ['--card-sheen' as string]: 'rgba(212, 175, 55, 0.16)' }}
                  className={`empire-card-3d group relative w-full text-left p-5 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#121a26] border-[#d4af37]/75 shadow-[0_14px_32px_rgba(212,175,55,0.16)]'
                      : 'bg-[#0b1017] border-white/12 hover:border-white/30'
                  }`}
                >
                  <div
                    className={`empire-card-sheen pointer-events-none absolute inset-0 ${
                      active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  />
                  <div
                    className="absolute inset-x-0 top-0 h-[2px]"
                    style={{ backgroundColor: knight.accentHex, opacity: active ? 1 : 0.35 }}
                  />
                  <div className="empire-z-mid relative flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span style={{ color: knight.accentHex }}>{knight.callsign}</span>
                    <span className={active ? 'text-emerald-400 font-semibold' : 'text-neutral-500'}>
                      {active ? 'ACTIVE KNIGHT' : 'SELECT'}
                    </span>
                  </div>
                  <div className="empire-z-top relative mt-4 font-display text-xl font-semibold text-white truncate">
                    {knight.name}
                  </div>
                  <div className="empire-z-mid relative text-xs text-neutral-400 truncate mt-1">
                    {knight.role}
                  </div>
                  <div className="empire-z-mid relative mt-5 pt-3 border-t border-white/10 flex items-center justify-between font-mono text-[10px] text-neutral-400 uppercase">
                    <span>{knight.alloy.replace('-', ' ')}</span>
                    <span>{knight.helm}</span>
                    <span>{knight.voicePersonaId}</span>
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Knight Summary Strip */}
      {activeKnight && (
        <section className="border border-white/12 bg-[#0c1118] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <UserCheck className="w-5 h-5 shrink-0" style={{ color: activeKnight.accentHex }} />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white">
                {activeKnight.name}{' '}
                <span className="font-mono text-xs text-[#d4af37]">({activeKnight.callsign})</span>
              </div>
              <div className="font-mono text-[11px] text-neutral-400">
                {activeKnight.role} · {activeKnight.archetype} · Voice: {activeKnight.voicePersonaId}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('voice')}
              className="px-3 py-1.5 text-xs font-medium bg-[#121924] hover:bg-[#1a2434] text-white border border-white/15 cursor-pointer"
            >
              Voice Citadel
            </button>
            <button
              type="button"
              onClick={() => onNavigate('forge')}
              className="px-3.5 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer"
            >
              Customize in 3D Forge
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
