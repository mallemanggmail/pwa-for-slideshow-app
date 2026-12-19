import React, {useState} from 'react';
import {Download} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-black/[0.12] px-3.5 text-xs font-medium text-[#141416] transition-colors hover:bg-black/[0.04] dark:border-white/[0.14] dark:text-[#F4F4F5] dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-black/[0.12] px-3.5 text-xs font-medium text-[#141416] transition-colors hover:bg-black/[0.04] dark:border-white/[0.14] dark:text-[#F4F4F5] dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Install App
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white p-6 text-[#141416] shadow-2xl dark:bg-[#141418] dark:text-[#F4F4F5]"
            >
              <h3 className="font-display text-lg font-semibold">Install CardFrame</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                1. Tap the <strong>Share</strong> button in your browser toolbar.
                <br />
                2. Choose <strong>Add to Home Screen</strong> to run CardFrame full-screen offline.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 h-11 w-full rounded-xl bg-[#D99B26] text-sm font-semibold text-[#0A0A0B] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
