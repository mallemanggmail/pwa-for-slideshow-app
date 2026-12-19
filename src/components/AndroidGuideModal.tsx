import React from 'react';
import {Check, Minus, X} from 'lucide-react';
import {AndroidCapabilities} from '../types/photo';

interface AndroidGuideModalProps {
  open: boolean;
  capabilities: AndroidCapabilities;
  onClose: () => void;
  onPickFolder: () => void;
  onPickFiles: () => void;
}

export const AndroidGuideModal: React.FC<AndroidGuideModalProps> = ({
  open,
  capabilities,
  onClose,
  onPickFolder,
  onPickFiles,
}) => {
  if (!open) return null;

  const deviceSummary = capabilities.isAndroid
    ? `Detected Android ${capabilities.androidVersion ?? ''}`.trim()
    : 'Desktop or non-Android browser';

  const checks = [
    {
      label: 'Photo Picker (All Android 4.4–15+)',
      supported: true,
      note: 'Works everywhere',
    },
    {
      label: 'Folder Scanning (DCIM / SD Card)',
      supported: capabilities.hasDirectoryPicker || capabilities.hasWebkitDirectory,
      note: capabilities.hasDirectoryPicker
        ? 'Native API'
        : capabilities.hasWebkitDirectory
          ? 'Fallback input'
          : 'Use Select Photos',
    },
    {
      label: 'Keep Screen Awake (Wake Lock)',
      supported: capabilities.hasWakeLock,
      note: capabilities.hasWakeLock ? 'Supported' : 'Adjust Display Timeout',
    },
    {
      label: 'Fullscreen Frame Mode',
      supported: capabilities.hasFullscreen,
      note: capabilities.hasFullscreen ? 'Supported' : 'Install to Home Screen',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Android SD Card Compatibility Guide"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white text-[#141416] shadow-2xl dark:bg-[#111114] dark:text-[#F4F4F5] sm:rounded-2xl sm:border sm:border-black/[0.08] sm:dark:border-white/[0.08]"
      >
        <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />

        <div className="flex items-center justify-between border-b border-black/[0.08] px-6 py-4 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight">
              Android &amp; SD Card Guide
            </h2>
            <p className="text-xs text-[#6B6B73] dark:text-[#8E8E98]">{deviceSummary}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#52525B] hover:bg-black/5 dark:text-[#A1A1AA] dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 pb-safe">
          {/* Device capability list */}
          <div className="divide-y divide-black/[0.06] border-y border-black/[0.06] dark:divide-white/[0.06] dark:border-white/[0.06]">
            {checks.map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-4 py-3 text-sm">
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.supported ? (
                    <Check className="h-4 w-4 shrink-0 text-[#B45309] dark:text-[#D99B26]" />
                  ) : (
                    <Minus className="h-4 w-4 shrink-0 text-[#8E8E98]" />
                  )}
                  <span className="truncate">{item.label}</span>
                </div>
                <span className="shrink-0 text-xs text-[#6B6B73] dark:text-[#8E8E98]">
                  {item.note}
                </span>
              </div>
            ))}
          </div>

          {/* Version-by-version instructions */}
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold">Android 13, 14 &amp; 15 (Modern Scoped Storage)</h3>
              <p className="mt-1 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                Tap <strong>Open SD Folder</strong> in Chrome or Edge to pick a folder such as{' '}
                <span className="font-mono-tabular text-xs">SD Card/DCIM</span> or{' '}
                <span className="font-mono-tabular text-xs">Pictures</span>. Android prevents selecting the bare card root, so pick the subfolder containing your photos. CardFrame remembers your folder for quick reopening.
              </p>
            </div>

            <div className="border-t border-black/[0.06] pt-4 dark:border-white/[0.06]">
              <h3 className="text-sm font-semibold">Android 10, 11 &amp; 12</h3>
              <p className="mt-1 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                Use <strong>Open SD Folder</strong> when supported by Chrome or Samsung Internet. If your browser blocks folder picking, tap <strong>Select Photos</strong>, open the side menu in the Android file picker, choose your SD card, and select your images.
              </p>
            </div>

            <div className="border-t border-black/[0.06] pt-4 dark:border-white/[0.06]">
              <h3 className="text-sm font-semibold">Android 4.4 – 9 (Legacy Phones &amp; Tablets)</h3>
              <p className="mt-1 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                Tap <strong>Select Photos</strong> to load images directly from your microSD card with zero extra permissions. Set transition style to <strong>Cut</strong> and disable <strong>Gentle zoom motion</strong> in Settings for smooth performance on 1–2 GB RAM devices. CardFrame automatically frees off-screen photos from memory.
              </p>
            </div>

            <div className="border-t border-black/[0.06] pt-4 dark:border-white/[0.06]">
              <h3 className="text-sm font-semibold">Privacy &amp; Offline Use</h3>
              <p className="mt-1 text-sm leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                Your photos never leave your device and are never uploaded anywhere. Once installed to your Android home screen, CardFrame launches offline and displays full-screen without browser bars.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-black/[0.08] px-6 py-4 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onPickFiles();
            }}
            className="h-11 rounded-xl border border-black/[0.12] px-4 text-sm font-medium hover:bg-black/[0.04] dark:border-white/[0.12] dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
          >
            Select Photos
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onPickFolder();
            }}
            className="h-11 rounded-xl bg-[#D99B26] px-5 text-sm font-semibold text-[#0A0A0B] hover:bg-[#E5AA38] transition-colors cursor-pointer whitespace-nowrap"
          >
            Open SD Folder
          </button>
        </div>
      </div>
    </div>
  );
};
