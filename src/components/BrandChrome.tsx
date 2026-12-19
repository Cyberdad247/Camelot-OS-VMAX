import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { BRAND_LOGO_IMG, CITADEL_BG_IMG, CROWN_FAVICON_IMG } from '../assets/brandAssets.ts';

interface WorkspaceHeaderBannerProps {
  kicker: string;
  title: string;
  description?: string;
  meta?: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
  backgroundImage?: string;
}

export function WorkspaceHeaderBanner({
  kicker,
  title,
  description,
  meta,
  actions,
  compact = false,
  backgroundImage,
}: WorkspaceHeaderBannerProps) {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#0d1219]/90 apple-specular shadow-xl shadow-black/35">
      {/* Chamber-Specific Camelot Architectural Background */}
      <img
        src={backgroundImage || CITADEL_BG_IMG}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-[0.44] select-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080b10]/94 via-[#080b10]/78 to-[#080b10]/45"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080b10]/92 via-transparent to-[#080b10]/30"
      />

      <div
        className={`relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between ${
          compact ? 'p-5 sm:p-6' : 'p-6 sm:p-7'
        }`}
      >
        <div className="flex items-start gap-4 min-w-0 max-w-3xl">
          {/* Official Invisioned Marketing Golden Cyber-Knight Logo */}
          <div className="hidden sm:block w-14 h-14 shrink-0 overflow-hidden rounded-xl border border-[#d4af37]/40 bg-[#080b10] shadow-md">
            <img
              src={BRAND_LOGO_IMG}
              alt="Invisioned Marketing — Agentic Systems Consulting"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top scale-105"
            />
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.22em] text-[#d4af37]">
              <img
                src={CROWN_FAVICON_IMG}
                alt="Camelot-OS Crown Crest"
                referrerPolicy="no-referrer"
                className="w-4 h-4 shrink-0 object-cover border border-[#d4af37]/40 bg-[#080b10]"
              />
              <span className="truncate">{kicker}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-wide text-white leading-tight">
              {title}
            </h1>
            {description && (
              <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-2xl">
                {description}
              </p>
            )}
            {meta && <div className="pt-1">{meta}</div>}
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 border-t border-white/10 pt-3 lg:border-t-0 lg:pt-0 shrink-0">
            {actions}
          </div>
        )}
      </div>
    </section>
  );
}

interface BrandedModalFrameProps {
  title: string;
  subtitle?: string;
  titleId: string;
  onClose: () => void;
  closeLabel?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
}

export function BrandedModalFrame({
  title,
  subtitle = 'Invisioned Marketing · Camelot-OS',
  titleId,
  onClose,
  closeLabel = 'Close dialog',
  children,
  footer,
  maxWidthClass = 'max-w-md',
}: BrandedModalFrameProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className={`relative w-full ${maxWidthClass} overflow-hidden rounded-2xl border border-[#d4af37]/30 apple-vibrancy-strong`}
      >
        {/* Official Knights of the Round Citadel Backdrop inside Modal */}
        <img
          src={CITADEL_BG_IMG}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-[0.26] select-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#080b10]/92 via-[#080b10]/86 to-[#080b10]/96"
        />

        <div className="relative z-10">
          {/* Modal Brand Header */}
          <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 shrink-0 overflow-hidden rounded-xl border border-[#d4af37]/40 bg-[#080b10]">
                <img
                  src={BRAND_LOGO_IMG}
                  alt="Invisioned Marketing"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-top scale-105"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#d4af37]">
                  <img
                    src={CROWN_FAVICON_IMG}
                    alt="Camelot-OS Crown Crest"
                    referrerPolicy="no-referrer"
                    className="w-3.5 h-3.5 shrink-0 object-cover border border-[#d4af37]/40 bg-[#080b10]"
                  />
                  <span className="truncate">{subtitle}</span>
                </div>
                <h3
                  id={titleId}
                  className="mt-0.5 font-display text-base font-semibold text-white truncate"
                >
                  {title}
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.06] border border-transparent hover:border-white/15 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-5">{children}</div>

          {/* Optional Footer */}
          {footer && (
            <div className="flex items-center justify-end gap-2.5 border-t border-white/10 bg-[#080b10]/70 px-5 py-3.5">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
