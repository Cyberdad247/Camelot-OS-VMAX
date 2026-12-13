import { useEffect, useMemo, useRef, useState } from 'react';
import { Globe, Power, Search, Shield, X } from 'lucide-react';
import type { WorkspaceSectionId } from '../shared/types.ts';

export interface CommandPaletteViewItem {
  id: WorkspaceSectionId;
  label: string;
  section: string;
  layerLabel: string;
  slotCode: string;
  mounted: boolean;
}

export interface CommandPaletteCartridgeItem {
  cartridgeId: string;
  slotCode: string;
  label: string;
  mounted: boolean;
  pinned: boolean;
  ramMb: number;
}

interface CommandPaletteModalProps {
  open: boolean;
  views: CommandPaletteViewItem[];
  cartridges: CommandPaletteCartridgeItem[];
  onClose: () => void;
  onSelectView: (viewId: WorkspaceSectionId) => void;
  onToggleCartridge: (cartridgeId: string, label: string) => void;
  onOpenPublicPortfolio: () => void;
  onOpenExcaliburGate: () => void;
}

export function CommandPaletteModal({
  open,
  views,
  cartridges,
  onClose,
  onSelectView,
  onToggleCartridge,
  onOpenPublicPortfolio,
  onOpenExcaliburGate,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const filteredViews = useMemo(() => {
    const mounted = views.filter((v) => v.mounted);
    if (!q) return mounted;
    return mounted.filter((v) =>
      `${v.label} ${v.section} ${v.layerLabel} ${v.slotCode}`.toLowerCase().includes(q),
    );
  }, [views, q]);

  const filteredCartridges = useMemo(() => {
    const swappable = cartridges.filter((c) => !c.pinned);
    if (!q) return swappable;
    return swappable.filter((c) =>
      `${c.label} ${c.slotCode} ${c.mounted ? 'eject' : 'mount'}`.toLowerCase().includes(q),
    );
  }, [cartridges, q]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-label="Camelot-OS Command Jump"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl border border-white/15 bg-[#0a0e15] shadow-2xl overflow-hidden">
        {/* Search Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10">
          <Search className="w-4 h-4 text-[#d4af37] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to workspace, layer (L1–L5), or cartridge action..."
            className="flex-1 bg-transparent text-sm text-white placeholder-neutral-500 focus:outline-none"
          />
          <span className="font-mono text-[10px] text-neutral-500 border border-white/10 px-1.5 py-0.5">
            ESC
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command jump"
            className="p-1 text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-white/10">
          {/* Quick System Actions */}
          {!q && (
            <div className="p-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onOpenPublicPortfolio();
                  onClose();
                }}
                className="flex items-center gap-2 px-3 py-2 text-xs text-neutral-200 bg-[#0d1219] border border-white/10 hover:border-[#d4af37]/50 transition-colors cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Open Public Portfolio</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenExcaliburGate();
                  onClose();
                }}
                className="flex items-center gap-2 px-3 py-2 text-xs text-neutral-200 bg-[#0d1219] border border-white/10 hover:border-[#d4af37]/50 transition-colors cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                <span>Unlock Excalibur Gate</span>
              </button>
            </div>
          )}

          {/* Workspaces */}
          <div className="p-2 space-y-0.5">
            <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-500">
              Workspaces ({filteredViews.length})
            </div>
            {filteredViews.length === 0 ? (
              <div className="px-2.5 py-3 text-xs text-neutral-500">
                No mounted workspace matches &ldquo;{query}&rdquo;.
              </div>
            ) : (
              filteredViews.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    onSelectView(v.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left hover:bg-white/[0.05] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">{v.label}</div>
                    <div className="text-[11px] text-neutral-500 truncate">{v.section}</div>
                  </div>
                  <span className="font-mono text-[10px] text-neutral-400 shrink-0">
                    {v.layerLabel}
                  </span>
                </button>
              ))
            )}
          </div>

          {/* Hot-Swap Pillar Cartridges */}
          {filteredCartridges.length > 0 && (
            <div className="p-2 space-y-0.5">
              <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-500">
                Hot-Swap Cartridges
              </div>
              {filteredCartridges.map((c) => (
                <button
                  key={c.cartridgeId}
                  type="button"
                  onClick={() => {
                    onToggleCartridge(c.cartridgeId, c.label);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-2.5 py-2 text-left hover:bg-white/[0.05] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Power
                      className={`w-3.5 h-3.5 shrink-0 ${
                        c.mounted ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    />
                    <span className="text-xs text-neutral-200 truncate">
                      {c.mounted ? 'Eject' : 'Mount'} {c.label}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-neutral-500 tabular-nums shrink-0">
                    {c.slotCode} · {c.ramMb} MB
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
