import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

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
        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#050505] bg-[#d4af37] hover:bg-[#e1be4d] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-neutral-200 border border-white/15 hover:border-[#d4af37]/60 hover:text-white rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-[#d4af37]" />
        {isIOS ? 'Install on iOS' : 'Install PWA'}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-md bg-[#121214] border border-white/15 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 id="pwa-install-title" className="font-display text-base font-semibold text-white">
                Install Camelot-OS PWA
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="text-sm text-neutral-300 space-y-2 list-decimal list-inside leading-relaxed">
                <li>Tap the Share button in Safari.</li>
                <li>Scroll down and choose Add to Home Screen.</li>
                <li>Launch Camelot-OS directly in standalone mode.</li>
              </ol>
            ) : (
              <p className="text-sm text-neutral-300 leading-relaxed">
                Open this app directly in a standalone browser tab and choose{' '}
                <span className="text-white font-medium">Install Camelot-OS</span> from your
                browser address bar or menu. Service worker caching and the Web App Manifest are
                active for offline draft support.
              </p>
            )}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-medium bg-white/10 hover:bg-white/15 text-white rounded transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
