import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { BrandedModalFrame } from './BrandChrome.tsx';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#080b10] bg-[#d4af37] hover:bg-[#e1be4d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3 h-3" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-neutral-200 border border-white/15 hover:border-[#d4af37]/60 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3 h-3 text-[#d4af37]" />
        {isIOS ? 'Install on iOS' : 'Install PWA'}
      </button>

      {showGuide && (
        <BrandedModalFrame
          title="Install Camelot-OS PWA"
          subtitle="Invisioned Marketing · Node PWA Shell"
          titleId="pwa-install-title"
          onClose={() => setShowGuide(false)}
          closeLabel="Close install instructions"
          footer={
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="px-4 py-2 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] transition-colors cursor-pointer"
            >
              Close
            </button>
          }
        >
          {isIOS ? (
            <ol className="text-sm text-neutral-200 space-y-2 list-decimal list-inside leading-relaxed">
              <li>Tap the Share button in Safari.</li>
              <li>Scroll down and choose Add to Home Screen.</li>
              <li>Launch Camelot-OS directly in standalone mode.</li>
            </ol>
          ) : (
            <p className="text-sm text-neutral-200 leading-relaxed">
              Open this app directly in a standalone browser tab and choose{' '}
              <span className="text-white font-semibold">Install Camelot-OS</span> from your browser
              address bar or menu. Service worker caching and the Web App Manifest are active for
              offline draft support.
            </p>
          )}
        </BrandedModalFrame>
      )}
    </>
  );
}
