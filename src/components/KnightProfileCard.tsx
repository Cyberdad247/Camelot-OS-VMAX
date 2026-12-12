import { useEffect, useId, useRef } from 'react';
import { Sparkles } from 'lucide-react';
import type { KnightDivision, SwarmKnight } from '../shared/types.ts';
import { knightCard3DEngine } from './three/knightCardBackdrop.ts';

interface KnightProfileCardProps {
  knight: SwarmKnight;
  selected: boolean;
  onSelect: (knight: SwarmKnight) => void;
  onForgeKnight?: (knight: SwarmKnight) => void;
  variant?: 'grid' | 'dossier';
}

const DIVISION_ACCENT: Record<KnightDivision, string> = {
  'Authority Chain': '#d4af37',
  'Executive Knights': '#f59e0b',
  'Streaming & Customer Ops': '#10b981',
  'Property & Asset Logistics': '#eab308',
  'Core Engineering Vanguard': '#38bdf8',
};

function getKnightMonogram(name: string): string {
  const cleaned = name.replace(/^(Sir|Lady|Scribe)\s+/i, '').trim();
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function KnightProfileCard({
  knight,
  selected,
  onSelect,
  onForgeKnight,
  variant = 'grid',
}: KnightProfileCardProps) {
  const uniqueId = useId();
  const targetId = `${knight.id}_${variant}_${uniqueId}`;
  const cardRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const cardEl = cardRef.current;
    if (!canvas || !cardEl) return;

    knightCard3DEngine.register({
      id: targetId,
      knight,
      canvas,
      selected,
      hovered: false,
      pointerX: 0,
      pointerY: 0,
      visible: true,
      renderedOnce: false,
    });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          knightCard3DEngine.update(targetId, { visible: entry.isIntersecting });
        }
      },
      { threshold: 0.05 },
    );
    observer.observe(cardEl);

    return () => {
      observer.disconnect();
      knightCard3DEngine.unregister(targetId);
    };
  }, [targetId, knight]);

  useEffect(() => {
    knightCard3DEngine.update(targetId, { knight, selected });
  }, [targetId, knight, selected]);

  const accentHex = DIVISION_ACCENT[knight.division] ?? '#d4af37';
  const monogram = getKnightMonogram(knight.name);
  const statusColor =
    knight.status === 'Active'
      ? 'text-emerald-400'
      : knight.status === 'Verifying'
        ? 'text-[#d4af37]'
        : 'text-neutral-400';

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    knightCard3DEngine.update(targetId, { hovered: true, pointerX: nx, pointerY: ny });
  };

  const handlePointerLeave = () => {
    knightCard3DEngine.update(targetId, { hovered: false, pointerX: 0, pointerY: 0 });
  };

  if (variant === 'dossier') {
    return (
      <div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative overflow-hidden border border-white/15 bg-[#080b10] min-h-[210px] flex flex-col justify-between"
      >
        <canvas
          ref={canvasRef}
          width={360}
          height={220}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080b10]/95 via-[#080b10]/70 to-[#080b10]/20" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080b10]/90 via-transparent to-transparent" />

        <div className="relative z-10 p-5 flex flex-col justify-between h-full gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 shrink-0 flex items-center justify-center font-display text-sm font-bold bg-[#080b10]/90 border"
                style={{ borderColor: accentHex, color: accentHex }}
              >
                {monogram}
              </div>
              <div>
                <div
                  className="text-[10px] font-mono uppercase tracking-[0.2em]"
                  style={{ color: accentHex }}
                >
                  {knight.division}
                </div>
                <h3 className="font-display text-xl font-semibold text-white leading-tight">
                  {knight.name}
                </h3>
              </div>
            </div>
            <span className={`font-mono text-[11px] uppercase tracking-wider ${statusColor}`}>
              {knight.status}
            </span>
          </div>

          <div className="space-y-1">
            <div className="text-xs font-medium text-neutral-200">{knight.role}</div>
            <div className="text-[11px] font-mono text-neutral-400">
              {knight.layer} · {knight.model} · Ring {knight.coords.ring}
            </div>
          </div>

          {onForgeKnight && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => onForgeKnight(knight)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Load Knight into 3D Forge
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(knight)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(knight);
        }
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`group relative overflow-hidden border text-left transition-colors cursor-pointer min-h-[228px] flex flex-col justify-between bg-[#080b10] ${
        selected
          ? 'border-[#d4af37]'
          : 'border-white/10 hover:border-white/30'
      }`}
    >
      {/* Live Shared-Context 3D PBR Background */}
      <canvas
        ref={canvasRef}
        width={360}
        height={220}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      {/* High-Contrast Scrim for Crisp 2D Profile Legibility */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080b10]/94 via-[#080b10]/74 to-[#080b10]/22" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080b10]/95 via-[#080b10]/30 to-transparent" />

      {/* Top Accent Hairline on Selected Card */}
      {selected && (
        <div
          className="pointer-events-none absolute top-0 left-0 right-0 h-[2px]"
          style={{ backgroundColor: accentHex }}
        />
      )}

      {/* 2D Profile Foreground */}
      <div className="relative z-10 p-4 flex flex-col justify-between flex-1 gap-3">
        {/* Card Header: Sigil + Ring + Status */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 shrink-0 flex items-center justify-center font-display text-xs font-bold bg-[#080b10]/90 border"
              style={{ borderColor: selected ? accentHex : 'rgba(255,255,255,0.2)', color: accentHex }}
            >
              {monogram}
            </div>
            <div className="min-w-0">
              <div
                className="text-[10px] font-mono uppercase tracking-[0.16em] truncate"
                style={{ color: accentHex }}
              >
                {knight.division}
              </div>
              <div className="font-display text-base font-semibold text-white truncate">
                {knight.name}
              </div>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className={`font-mono text-[10px] uppercase tracking-wider ${statusColor}`}>
              {knight.status}
            </div>
            <div className="font-mono text-[10px] text-neutral-500 tabular-nums">
              Ring {knight.coords.ring}
            </div>
          </div>
        </div>

        {/* Role & Description */}
        <div className="space-y-1.5 max-w-[82%]">
          <div className="text-xs font-medium text-neutral-200">{knight.role}</div>
          <p className="text-[11px] text-neutral-400 leading-relaxed line-clamp-2">
            {knight.description}
          </p>
        </div>

        {/* Footer Telemetry & Capabilities */}
        <div className="pt-2.5 border-t border-white/10 flex items-end justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="font-mono text-[10px] text-neutral-300 truncate">
              {knight.capabilities.join(' · ')}
            </div>
            <div className="font-mono text-[10px] text-neutral-500 truncate">
              {knight.layer} · {knight.model}
            </div>
          </div>

          {onForgeKnight && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onForgeKnight(knight);
              }}
              className="shrink-0 px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider bg-[#0d1219]/95 hover:bg-[#d4af37] text-neutral-200 hover:text-[#080b10] border border-white/20 hover:border-[#d4af37] transition-colors whitespace-nowrap cursor-pointer"
            >
              Forge 3D
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
