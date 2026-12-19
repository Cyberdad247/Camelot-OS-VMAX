import type { PointerEvent } from 'react';
import type { TenantCmsChannelSlug } from '../shared/types.ts';

interface TenantSigilMedallionProps {
  tenantId: string;
  name: string;
  channelSlug: TenantCmsChannelSlug;
  publishStatus?: 'OPEN' | 'FEATURED' | 'MAINTENANCE';
  active: boolean;
  size?: 'hero' | 'flank';
}

function getSigilPalette(channelSlug: TenantCmsChannelSlug) {
  if (channelSlug === 'cloud-relay') {
    return {
      primary: '#22d3ee',
      secondary: '#d4af37',
      glow: 'rgba(34, 211, 238, 0.34)',
      rimClass: 'border-cyan-300/60',
      labelClass: 'text-cyan-200',
    };
  }
  if (channelSlug === 'edge-field') {
    return {
      primary: '#10b981',
      secondary: '#d4af37',
      glow: 'rgba(16, 185, 129, 0.34)',
      rimClass: 'border-emerald-400/60',
      labelClass: 'text-emerald-300',
    };
  }
  return {
    primary: '#d4af37',
    secondary: '#22d3ee',
    glow: 'rgba(212, 175, 55, 0.36)',
    rimClass: 'border-[#d4af37]/65',
    labelClass: 'text-[#d4af37]',
  };
}

function getTenantMonogram(tenantId: string, name: string): string {
  const cleanId = tenantId.replace(/^tenant-/i, '').replace(/[^a-z0-9]/gi, '').toUpperCase();
  if (cleanId.length >= 2) return cleanId.slice(0, 6);
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 4);
}

export function TenantSigilMedallion({
  tenantId,
  name,
  channelSlug,
  publishStatus = 'OPEN',
  active,
  size = 'hero',
}: TenantSigilMedallionProps) {
  const palette = getSigilPalette(channelSlug);
  const monogram = getTenantMonogram(tenantId, name);
  const isHero = size === 'hero';

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!active) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    el.dataset.tilting = 'true';
    el.style.setProperty('--srx', `${((0.5 - py) * 18).toFixed(2)}deg`);
    el.style.setProperty('--sry', `${((px - 0.5) * 22).toFixed(2)}deg`);
    el.style.setProperty('--stz', '24px');
    el.style.setProperty('--ssc', '1.03');
  };

  const handlePointerLeave = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.dataset.tilting = 'false';
    el.style.setProperty('--srx', '0deg');
    el.style.setProperty('--sry', '0deg');
    el.style.setProperty('--stz', '0px');
    el.style.setProperty('--ssc', '1');
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      data-active={active ? 'true' : 'false'}
      data-tilting="false"
      className={`sigil-medallion-3d relative flex items-center justify-center ${
        isHero ? 'w-56 h-56 sm:w-64 sm:h-64' : 'w-36 h-36 sm:w-44 sm:h-44'
      }`}
    >
      {/* Ambient Radial Aura Behind Medallion */}
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(circle, ${palette.glow} 0%, transparent 70%)`,
        }}
        className="sigil-layer-back pointer-events-none absolute -inset-6 rounded-full blur-xl opacity-85"
      />

      {/* Outer Clockwise Rotating Astrolabe Rune Ring */}
      <svg
        viewBox="0 0 240 240"
        aria-hidden="true"
        className="sigil-layer-back sigil-ring-cw pointer-events-none absolute inset-0 w-full h-full"
      >
        <circle
          cx="120"
          cy="120"
          r="114"
          fill="none"
          stroke={palette.primary}
          strokeOpacity="0.45"
          strokeWidth="1.25"
          strokeDasharray="10 6 2 6"
        />
        <circle
          cx="120"
          cy="120"
          r="106"
          fill="none"
          stroke={palette.secondary}
          strokeOpacity="0.32"
          strokeWidth="1"
          strokeDasharray="2 8"
        />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 120 120)`}>
            <polygon
              points="120,2 123,9 120,14 117,9"
              fill={deg % 90 === 0 ? palette.primary : palette.secondary}
              fillOpacity={deg % 90 === 0 ? '0.9' : '0.55'}
            />
          </g>
        ))}
      </svg>

      {/* Inner Counter-Rotating Geometric Filigree Ring */}
      <svg
        viewBox="0 0 240 240"
        aria-hidden="true"
        className="sigil-layer-mid sigil-ring-ccw pointer-events-none absolute inset-[8%] w-[84%] h-[84%]"
      >
        <circle
          cx="120"
          cy="120"
          r="102"
          fill="none"
          stroke={palette.primary}
          strokeOpacity="0.55"
          strokeWidth="1.4"
          strokeDasharray="24 8 4 8"
        />
        <polygon
          points="120,16 194,46 224,120 194,194 120,224 46,194 16,120 46,46"
          fill="none"
          stroke={palette.secondary}
          strokeOpacity="0.34"
          strokeWidth="1.2"
        />
      </svg>

      {/* Obsidian & Burnished Metal Medallion Disc */}
      <div
        className={`sigil-layer-mid relative w-[72%] h-[72%] rounded-full border ${palette.rimClass} overflow-hidden flex items-center justify-center shadow-[inset_0_2px_18px_rgba(255,255,255,0.12),0_18px_40px_rgba(0,0,0,0.78)]`}
        style={{
          background:
            'radial-gradient(circle at 32% 24%, #182334 0%, #0b111c 56%, #05080f 100%)',
        }}
      >
        {/* Inner Subtle Bevel Ring */}
        <div className="pointer-events-none absolute inset-1.5 rounded-full border border-white/10" />

        {/* Metallic Specular Sheen Sweep */}
        {active && (
          <div
            aria-hidden="true"
            className="sigil-sheen-bar pointer-events-none absolute -inset-y-8 w-10 bg-gradient-to-r from-transparent via-white/30 to-transparent"
          />
        )}

        {/* Elevated Heraldic Channel Crest SVG */}
        <div className="sigil-layer-crest relative flex flex-col items-center justify-center gap-1.5">
          {channelSlug === 'bare-metal-sovereign' && (
            <svg
              viewBox="0 0 96 96"
              aria-hidden="true"
              className={isHero ? 'w-20 h-20 sm:w-24 sm:h-24' : 'w-12 h-12 sm:w-14 sm:h-14'}
            >
              {/* Sovereign Crown & Excalibur Axis */}
              <polygon
                points="48,10 56,28 76,22 68,48 48,54 28,48 20,22 40,28"
                fill="none"
                stroke="#d4af37"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <line x1="48" y1="16" x2="48" y2="86" stroke="#22d3ee" strokeWidth="2.2" />
              <line x1="34" y1="62" x2="62" y2="62" stroke="#d4af37" strokeWidth="2.4" />
              <polygon
                points="48,32 55,44 48,56 41,44"
                fill="#d4af37"
                fillOpacity="0.22"
                stroke="#22d3ee"
                strokeWidth="1.6"
              />
              <circle cx="48" cy="10" r="3" fill="#d4af37" />
              <circle cx="20" cy="22" r="2.5" fill="#d4af37" />
              <circle cx="76" cy="22" r="2.5" fill="#d4af37" />
            </svg>
          )}

          {channelSlug === 'cloud-relay' && (
            <svg
              viewBox="0 0 96 96"
              aria-hidden="true"
              className={isHero ? 'w-20 h-20 sm:w-24 sm:h-24' : 'w-12 h-12 sm:w-14 sm:h-14'}
            >
              {/* Bifrost Octagram Astral Star */}
              <polygon
                points="48,8 59,37 88,48 59,59 48,88 37,59 8,48 37,37"
                fill="#22d3ee"
                fillOpacity="0.12"
                stroke="#22d3ee"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <rect
                x="28"
                y="28"
                width="40"
                height="40"
                transform="rotate(45 48 48)"
                fill="none"
                stroke="#d4af37"
                strokeWidth="1.8"
              />
              <circle cx="48" cy="48" r="10" fill="none" stroke="#d4af37" strokeWidth="2" />
              <circle cx="48" cy="48" r="3.5" fill="#22d3ee" />
            </svg>
          )}

          {channelSlug === 'edge-field' && (
            <svg
              viewBox="0 0 96 96"
              aria-hidden="true"
              className={isHero ? 'w-20 h-20 sm:w-24 sm:h-24' : 'w-12 h-12 sm:w-14 sm:h-14'}
            >
              {/* Vanguard Aegis Shield & Signal Spire */}
              <path
                d="M48 10 L78 22 V48 C78 67 64 79 48 87 C32 79 18 67 18 48 V22 Z"
                fill="#10b981"
                fillOpacity="0.12"
                stroke="#10b981"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path
                d="M48 22 L66 30 V47 C66 59 58 68 48 74 C38 68 30 59 30 47 V30 Z"
                fill="none"
                stroke="#d4af37"
                strokeWidth="1.6"
              />
              <line x1="48" y1="28" x2="48" y2="66" stroke="#d4af37" strokeWidth="2" />
              <circle cx="48" cy="44" r="5" fill="#10b981" />
            </svg>
          )}

          {/* Etched Tenant ID Monogram */}
          <span
            className={`font-mono uppercase tracking-[0.22em] ${palette.labelClass} ${
              isHero ? 'text-[11px] font-semibold' : 'text-[9px]'
            }`}
          >
            {monogram}
          </span>
        </div>

        {/* Status Micro-Pip at Bottom Rim */}
        <span
          aria-hidden="true"
          className={`absolute bottom-2.5 w-1.5 h-1.5 rounded-full ${
            publishStatus === 'FEATURED'
              ? 'bg-[#d4af37] shadow-[0_0_8px_#d4af37]'
              : publishStatus === 'MAINTENANCE'
                ? 'bg-amber-400'
                : 'bg-emerald-400 shadow-[0_0_8px_#10b981]'
          }`}
        />
      </div>
    </div>
  );
}
