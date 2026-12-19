import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowUpDown,
  FolderOpen,
  FolderSync,
  ImagePlus,
  Moon,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {SAMPLE_PHOTOS} from './data/samplePhotos';
import {
  AndroidCapabilities,
  PhotoItem,
  ScanResult,
  SlideshowSettings,
  SortMode,
} from './types/photo';
import {
  clearLastDirectoryHandle,
  detectAndroidCapabilities,
  formatBytes,
  loadLastDirectoryHandle,
  pickSDCardFolderNative,
  processFileList,
  reopenDirectoryHandle,
} from './lib/sdCardAccess';
import {loadSettings, saveSettings} from './lib/storage';
import {PhotoThumbnailCard} from './components/PhotoThumbnailCard';
import {SlideshowPlayer} from './components/SlideshowPlayer';
import {SettingsDrawer} from './components/SettingsDrawer';
import {AndroidGuideModal} from './components/AndroidGuideModal';
import {PWAInstallButton} from './components/PWAInstallButton';
import {OfflineIndicator} from './components/OfflineIndicator';

const SORT_LABELS: Record<SortMode, string> = {
  'name-asc': 'Name A–Z',
  'name-desc': 'Name Z–A',
  'date-desc': 'Newest first',
  'date-asc': 'Oldest first',
  'size-desc': 'Largest first',
  random: 'Random order',
};

export default function App() {
  const [settings, setSettings] = useState<SlideshowSettings>(() => loadSettings());
  const [photos, setPhotos] = useState<PhotoItem[]>(() => SAMPLE_PHOTOS);
  const [sourceLabel, setSourceLabel] = useState<string>('Sample Gallery');
  const [isUsingSamples, setIsUsingSamples] = useState<boolean>(true);
  const [skippedFiles, setSkippedFiles] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);

  const [savedDirHandle, setSavedDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [randomSeed, setRandomSeed] = useState<number>(1);

  const [playerState, setPlayerState] = useState<{
    open: boolean;
    startIndex: number;
    autoPlay: boolean;
  }>({open: false, startIndex: 0, autoPlay: true});

  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [previewIdx, setPreviewIdx] = useState<number>(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const librarySectionRef = useRef<HTMLElement | null>(null);

  const capabilities: AndroidCapabilities = useMemo(() => detectAndroidCapabilities(), []);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', settings.theme === 'dark' ? '#0A0A0B' : '#F7F7F5');
    }
  }, [settings.theme]);

  // Persist settings
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Load previously authorized SD folder handle (modern Android Chrome / Desktop)
  useEffect(() => {
    let active = true;
    void loadLastDirectoryHandle().then((handle) => {
      if (active && handle) setSavedDirHandle(handle);
    });
    return () => {
      active = false;
    };
  }, []);

  // Ensure legacy webkitdirectory attribute is cleanly attached
  useEffect(() => {
    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
  }, []);

  // Auto-dismiss transient feedback toast
  useEffect(() => {
    if (!statusMessage) return;
    const id = window.setTimeout(() => setStatusMessage(null), 5000);
    return () => window.clearTimeout(id);
  }, [statusMessage]);

  const updateSettings = useCallback((patch: Partial<SlideshowSettings>) => {
    setSettings((prev) => ({...prev, ...patch}));
  }, []);

  const applyScanResult = useCallback((result: ScanResult, append = false) => {
    if (result.photos.length === 0) {
      setStatusMessage(
        result.skippedUnsupported.length > 0
          ? `Found ${result.skippedUnsupported.length} unsupported camera files (HEIC/RAW). No standard web images found.`
          : 'No photos found in that selection. Try another folder on your SD card.',
      );
      return;
    }

    setPhotos((prev) => {
      if (!append) return result.photos;
      const existing = new Set(prev.map((p) => p.id));
      const additions = result.photos.filter((p) => !existing.has(p.id));
      return [...prev, ...additions];
    });
    setSourceLabel(result.folderLabel || 'SD Card');
    setIsUsingSamples(false);
    setSkippedFiles(result.skippedUnsupported);
    setSelectedFolder('ALL');
    setPreviewIdx(0);
    setStatusMessage(
      append
        ? `Added ${result.photos.length} photo${result.photos.length === 1 ? '' : 's'} from ${result.folderLabel}.`
        : `Loaded ${result.photos.length} photo${result.photos.length === 1 ? '' : 's'} from ${result.folderLabel}.`,
    );
  }, []);

  const handleOpenFolderPicker = useCallback(async () => {
    if (capabilities.hasDirectoryPicker) {
      try {
        setIsScanning(true);
        const picked = await pickSDCardFolderNative();
        if (picked) {
          setSavedDirHandle(picked.handle);
          applyScanResult(picked.result, false);
        }
      } catch (err) {
        const name = (err as DOMException)?.name;
        if (name !== 'AbortError') {
          // Gracefully fall back to legacy folder/file picker on restrictive Android WebViews
          if (capabilities.hasWebkitDirectory && folderInputRef.current) {
            folderInputRef.current.click();
          } else {
            fileInputRef.current?.click();
          }
        }
      } finally {
        setIsScanning(false);
      }
      return;
    }

    if (capabilities.hasWebkitDirectory && folderInputRef.current) {
      folderInputRef.current.click();
      return;
    }

    fileInputRef.current?.click();
  }, [applyScanResult, capabilities.hasDirectoryPicker, capabilities.hasWebkitDirectory]);

  const handleReopenSavedFolder = useCallback(async () => {
    if (!savedDirHandle) return;
    try {
      setIsScanning(true);
      const res = await reopenDirectoryHandle(savedDirHandle);
      if (res) {
        applyScanResult(res, false);
      } else {
        setStatusMessage('Permission was declined. Please choose the SD card folder again.');
      }
    } catch {
      setSavedDirHandle(null);
      await clearLastDirectoryHandle();
      setStatusMessage('Saved folder is no longer available. Select your SD card folder again.');
    } finally {
      setIsScanning(false);
    }
  }, [applyScanResult, savedDirHandle]);

  const handleOpenFilesPicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const result = processFileList(files, 'sdcard-files', 'SD Card');
    applyScanResult(result, !isUsingSamples);
    e.target.value = '';
  };

  const handleFolderInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const result = processFileList(files, 'sdcard-folder', 'SD Card');
    applyScanResult(result, false);
    e.target.value = '';
  };

  // Drag & drop support for desktop/tablet card readers
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const result = processFileList(e.dataTransfer.files, 'sdcard-files', 'Dropped Photos');
      applyScanResult(result, !isUsingSamples);
    }
  };

  const handleToggleFavorite = useCallback((id: string) => {
    setPhotos((prev) => prev.map((p) => (p.id === id ? {...p, favorite: !p.favorite} : p)));
  }, []);

  const handleRotatePhoto = useCallback((id: string) => {
    setPhotos((prev) =>
      prev.map((p) =>
        p.id === id ? {...p, rotation: ((p.rotation + 90) % 360) as 0 | 90 | 180 | 270} : p,
      ),
    );
  }, []);

  const handleToggleHidden = useCallback((id: string) => {
    setPhotos((prev) => prev.map((p) => (p.id === id ? {...p, hidden: !p.hidden} : p)));
  }, []);

  const handleRestoreSamples = () => {
    setPhotos(SAMPLE_PHOTOS);
    setSourceLabel('Sample Gallery');
    setIsUsingSamples(true);
    setSkippedFiles([]);
    setSelectedFolder('ALL');
    setSearchQuery('');
    setStatusMessage('Restored built-in sample photos.');
  };

  const handleClearPhotos = () => {
    setPhotos([]);
    setSourceLabel('Empty Library');
    setIsUsingSamples(false);
    setSkippedFiles([]);
    setSelectedFolder('ALL');
    setSearchQuery('');
  };

  // Unique folders from current library
  const folders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of photos) {
      counts.set(p.folder, (counts.get(p.folder) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [photos]);

  const favoriteCount = useMemo(() => photos.filter((p) => p.favorite).length, [photos]);
  const totalBytes = useMemo(() => photos.reduce((sum, p) => sum + p.size, 0), [photos]);

  // Filtered + sorted photos displayed in gallery
  const displayedPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = photos.filter((p) => {
      if (selectedFolder === 'FAVORITES' && !p.favorite) return false;
      if (selectedFolder !== 'ALL' && selectedFolder !== 'FAVORITES' && p.folder !== selectedFolder) {
        return false;
      }
      if (q && !p.name.toLowerCase().includes(q) && !p.folder.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    switch (settings.sortMode) {
      case 'name-asc':
        sorted.sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
        break;
      case 'name-desc':
        sorted.sort((a, b) => b.name.localeCompare(a.name, undefined, {numeric: true}));
        break;
      case 'date-desc':
        sorted.sort((a, b) => b.lastModified - a.lastModified);
        break;
      case 'date-asc':
        sorted.sort((a, b) => a.lastModified - b.lastModified);
        break;
      case 'size-desc':
        sorted.sort((a, b) => b.size - a.size);
        break;
      case 'random': {
        const hash = (str: string) => {
          let h = randomSeed * 31;
          for (let i = 0; i < str.length; i++) h = (h * 33 + str.charCodeAt(i)) | 0;
          return h;
        };
        sorted.sort((a, b) => hash(a.id) - hash(b.id));
        break;
      }
    }
    return sorted;
  }, [photos, selectedFolder, searchQuery, settings.sortMode, randomSeed]);

  // Photos eligible for slideshow playback (excludes manually skipped ones)
  const playablePhotos = useMemo(
    () => displayedPhotos.filter((p) => !p.hidden),
    [displayedPhotos],
  );

  // Subtle hero cover rotation (uses static sample URLs safely to avoid leaking object URLs)
  const heroPreviewCandidates = useMemo(() => {
    const withStaticUrl = photos.filter((p) => Boolean(p.url) && !p.hidden);
    return withStaticUrl.length > 0 ? withStaticUrl : SAMPLE_PHOTOS;
  }, [photos]);

  useEffect(() => {
    if (heroPreviewCandidates.length <= 1 || playerState.open) return;
    const id = window.setInterval(() => {
      setPreviewIdx((i) => (i + 1) % heroPreviewCandidates.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, [heroPreviewCandidates.length, playerState.open]);

  const heroPhoto = heroPreviewCandidates[previewIdx % heroPreviewCandidates.length];

  const startSlideshowFromIndex = (galleryIndex: number) => {
    const target = displayedPhotos[galleryIndex];
    if (!target) return;
    const playableIdx = playablePhotos.findIndex((p) => p.id === target.id);
    if (playableIdx >= 0) {
      setPlayerState({open: true, startIndex: playableIdx, autoPlay: true});
    } else if (playablePhotos.length > 0) {
      setPlayerState({open: true, startIndex: 0, autoPlay: true});
    } else {
      setStatusMessage('All visible photos are marked skipped. Unhide at least one to play.');
    }
  };

  const startSlideshow = () => {
    if (playablePhotos.length === 0) {
      if (photos.length === 0) {
        void handleOpenFilesPicker();
      } else {
        setStatusMessage('No playable photos in the current filter.');
      }
      return;
    }
    setPlayerState({open: true, startIndex: 0, autoPlay: true});
  };

  const scrollToLibrary = () => {
    librarySectionRef.current?.scrollIntoView({behavior: 'smooth'});
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={handleDrop}
      className="min-h-screen bg-[#F7F7F5] text-[#141416] dark:bg-[#0A0A0B] dark:text-[#F4F4F5] transition-colors duration-200"
    >
      {/* Hidden universal Android inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileInputChange}
        className="sr-only"
        aria-hidden="true"
      />
      <input
        ref={folderInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFolderInputChange}
        className="sr-only"
        aria-hidden="true"
      />

      {/* Drag & drop overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-[#D99B26] bg-[#141418]/90 px-10 py-8 text-white">
            <Upload className="h-8 w-8 text-[#D99B26]" />
            <p className="font-display text-lg font-semibold">Drop photos to load</p>
            <p className="text-xs text-white/70">Images stay private on your device</p>
          </div>
        </div>
      )}

      {/* Top Bar Contract: exactly 3 zones (Wordmark — Nav links — 1 primary CTA) */}
      <header className="sticky top-0 z-30 border-b border-black/[0.08] bg-[#F7F7F5]/90 backdrop-blur-md dark:border-white/[0.08] dark:bg-[#0A0A0B]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#141416] dark:text-white whitespace-nowrap shrink-0"
          >
            CardFrame
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#52525B] dark:text-[#A1A1AA]"
          >
            <button
              type="button"
              onClick={() => {
                setSelectedFolder('ALL');
                scrollToLibrary();
              }}
              className="hover:text-[#141416] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Library
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedFolder('FAVORITES');
                scrollToLibrary();
              }}
              className="hover:text-[#141416] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Favorites
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="hover:text-[#141416] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="hover:text-[#141416] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Android Guide
            </button>
          </nav>

          <button
            type="button"
            onClick={startSlideshow}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#D99B26] px-4 text-sm font-semibold text-[#0A0A0B] transition-colors hover:bg-[#E5AA38] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Play Slideshow
          </button>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6 sm:pt-12 lg:px-8">
        {/* Hero Split Section */}
        <section className="grid items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-between gap-8 lg:col-span-6">
            <div className="space-y-5">
              <p className="text-xs font-medium text-[#B45309] dark:text-[#D99B26]">
                {capabilities.isAndroid && capabilities.androidVersion
                  ? `Ready for Android ${capabilities.androidVersion}`
                  : 'Compatible with Android 4.4 through Android 15+'}
              </p>

              <h1 className="font-display max-w-xl text-4xl font-semibold leading-[1.08] tracking-tight text-balance text-[#141416] dark:text-white sm:text-5xl">
                Turn any SD card into a photo frame.
              </h1>

              <p className="max-w-lg text-[15px] leading-relaxed text-[#52525B] dark:text-[#A1A1AA]">
                Open photos straight from a microSD card or device folder with zero cloud uploads. Runs offline, keeps your screen awake, and frees memory automatically for older phones and tablets.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleOpenFolderPicker()}
                  disabled={isScanning}
                  className="inline-flex h-12 items-center gap-2.5 rounded-xl bg-[#141416] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#27272A] dark:bg-[#F4F4F5] dark:text-[#0A0A0B] dark:hover:bg-white cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <FolderOpen className="h-4 w-4" />
                  {isScanning ? 'Scanning folder…' : 'Open SD Folder'}
                </button>

                <button
                  type="button"
                  onClick={handleOpenFilesPicker}
                  className="inline-flex h-12 items-center gap-2.5 rounded-xl border border-black/[0.14] px-5 text-sm font-medium text-[#141416] transition-colors hover:bg-black/[0.04] dark:border-white/[0.14] dark:text-[#F4F4F5] dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
                >
                  <ImagePlus className="h-4 w-4" />
                  Select Photos
                </button>

                {savedDirHandle && (
                  <button
                    type="button"
                    onClick={() => void handleReopenSavedFolder()}
                    className="inline-flex h-12 items-center gap-2 rounded-xl px-3 text-sm font-medium text-[#B45309] hover:bg-[#D99B26]/10 dark:text-[#D99B26] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <FolderSync className="h-4 w-4" />
                    Reopen {savedDirHandle.name}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[#6B6B73] dark:text-[#8E8E98]">
                <button
                  type="button"
                  onClick={() => setGuideOpen(true)}
                  className="underline decoration-black/20 underline-offset-4 hover:text-[#141416] dark:decoration-white/25 dark:hover:text-white cursor-pointer"
                >
                  Android version setup guide
                </button>
                <span aria-hidden="true">·</span>
                <span>No account or uploads required</span>
                <PWAInstallButton />
              </div>
            </div>
          </div>

          {/* Right column: matching-height live preview stage */}
          <div className="lg:col-span-6">
            <button
              type="button"
              onClick={startSlideshow}
              aria-label="Start full-screen slideshow"
              className="group relative flex aspect-[16/10] w-full overflow-hidden rounded-2xl border border-black/[0.08] bg-[#141418] text-left dark:border-white/[0.08] lg:aspect-auto lg:h-full lg:min-h-[340px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D99B26]"
            >
              {heroPhoto?.url && (
                <img
                  key={heroPhoto.id}
                  src={heroPhoto.url}
                  alt={heroPhoto.name.replace(/\.[^/.]+$/, '')}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover animate-transition-fade transition-transform duration-700 group-hover:scale-[1.03]"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 sm:p-6">
                <div className="min-w-0">
                  <p className="font-mono-tabular text-xs text-white/75">
                    {sourceLabel}
                    <span aria-hidden="true"> · </span>
                    {settings.durationSec}s interval
                  </p>
                  <p className="mt-1 truncate font-display text-lg font-medium text-white sm:text-xl">
                    {heroPhoto ? heroPhoto.name.replace(/\.[^/.]+$/, '') : 'Ready for SD card'}
                  </p>
                </div>

                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#D99B26] text-[#0A0A0B] shadow-lg transition-transform duration-200 group-hover:scale-105">
                  <Play className="ml-0.5 h-5 w-5 fill-current" />
                </span>
              </div>
            </button>
          </div>
        </section>

        {/* Full-width summary strip below split (tabular numerals, zero pills) */}
        <section
          aria-label="Library summary"
          className="mt-10 grid grid-cols-2 gap-6 border-y border-black/[0.08] py-5 dark:border-white/[0.08] sm:grid-cols-4"
        >
          <div>
            <p className="text-xs text-[#6B6B73] dark:text-[#8E8E98]">Photos ready</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#141416] dark:text-white">
              {playablePhotos.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6B6B73] dark:text-[#8E8E98]">Folders</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#141416] dark:text-white">
              {folders.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6B6B73] dark:text-[#8E8E98]">Library size</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#141416] dark:text-white">
              {formatBytes(totalBytes)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6B6B73] dark:text-[#8E8E98]">Slide pace</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[#141416] dark:text-white">
              {settings.durationSec}s
            </p>
          </div>
        </section>

        {/* Transient feedback line */}
        {(statusMessage || skippedFiles.length > 0) && (
          <div
            role="status"
            className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#D99B26]/30 pb-3 text-sm text-[#78350F] dark:text-[#E5C17B]"
          >
            <p>
              {statusMessage ||
                `Skipped ${skippedFiles.length} unsupported camera file${
                  skippedFiles.length === 1 ? '' : 's'
                } (such as HEIC or RAW). Standard JPG, PNG, WebP, GIF, and AVIF photos are loaded.`}
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusMessage(null);
                setSkippedFiles([]);
              }}
              className="text-xs font-medium underline underline-offset-4 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Photo Library & Toolbar */}
        <section ref={librarySectionRef} className="mt-10 scroll-mt-24">
          <div className="flex flex-col gap-4 border-b border-black/[0.08] pb-5 dark:border-white/[0.08] lg:flex-row lg:items-center lg:justify-between">
            {/* Folder filter segmented bar */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
              <button
                type="button"
                onClick={() => setSelectedFolder('ALL')}
                className={`h-9 shrink-0 rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  selectedFolder === 'ALL'
                    ? 'bg-[#141416] text-white dark:bg-[#F4F4F5] dark:text-[#0A0A0B]'
                    : 'text-[#52525B] hover:bg-black/[0.05] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]'
                }`}
              >
                All ({photos.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedFolder('FAVORITES')}
                className={`h-9 shrink-0 rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  selectedFolder === 'FAVORITES'
                    ? 'bg-[#141416] text-white dark:bg-[#F4F4F5] dark:text-[#0A0A0B]'
                    : 'text-[#52525B] hover:bg-black/[0.05] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]'
                }`}
              >
                Favorites ({favoriteCount})
              </button>
              {folders.map(([folderName, count]) => (
                <button
                  key={folderName}
                  type="button"
                  onClick={() => setSelectedFolder(folderName)}
                  className={`h-9 shrink-0 rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    selectedFolder === folderName
                      ? 'bg-[#141416] text-white dark:bg-[#F4F4F5] dark:text-[#0A0A0B]'
                      : 'text-[#52525B] hover:bg-black/[0.05] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  {folderName} ({count})
                </button>
              ))}
            </div>

            {/* Search, Sort, Theme & Utility Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-48 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6B6B73]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter photos…"
                  aria-label="Filter photos by name or folder"
                  className="h-10 w-full rounded-lg border border-black/[0.1] bg-white pl-9 pr-3 text-xs text-[#141416] placeholder:text-[#71717A] focus:border-[#D99B26] focus:outline-none dark:border-white/[0.1] dark:bg-[#141418] dark:text-[#F4F4F5]"
                />
              </div>

              <div className="relative inline-flex items-center">
                <ArrowUpDown className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#6B6B73]" />
                <select
                  aria-label="Sort photos"
                  value={settings.sortMode}
                  onChange={(e) => {
                    const next = e.target.value as SortMode;
                    updateSettings({sortMode: next});
                    if (next === 'random') setRandomSeed((s) => s + 1);
                  }}
                  className="h-10 appearance-none rounded-lg border border-black/[0.1] bg-white pl-8 pr-7 text-xs font-medium text-[#141416] focus:border-[#D99B26] focus:outline-none dark:border-white/[0.1] dark:bg-[#141418] dark:text-[#F4F4F5] cursor-pointer"
                >
                  {(Object.keys(SORT_LABELS) as SortMode[]).map((mode) => (
                    <option key={mode} value={mode}>
                      {SORT_LABELS[mode]}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Slideshow settings"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-black/[0.1] px-3 text-xs font-medium text-[#3F3F46] hover:bg-black/[0.04] dark:border-white/[0.1] dark:text-[#D4D4D8] dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Settings</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  updateSettings({theme: settings.theme === 'dark' ? 'light' : 'dark'})
                }
                aria-label={
                  settings.theme === 'dark' ? 'Switch to light gallery' : 'Switch to darkroom mode'
                }
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-black/[0.1] text-[#3F3F46] hover:bg-black/[0.04] dark:border-white/[0.1] dark:text-[#D4D4D8] dark:hover:bg-white/[0.06] cursor-pointer"
              >
                {settings.theme === 'dark' ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>

              {isUsingSamples ? (
                <button
                  type="button"
                  onClick={handleClearPhotos}
                  aria-label="Clear sample photos"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-black/[0.1] px-3 text-xs font-medium text-[#52525B] hover:bg-black/[0.04] dark:border-white/[0.1] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Clear</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRestoreSamples}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-black/[0.1] px-3 text-xs font-medium text-[#52525B] hover:bg-black/[0.04] dark:border-white/[0.1] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Samples</span>
                </button>
              )}
            </div>
          </div>

          {/* Photo Grid or Clean Empty State */}
          {displayedPhotos.length > 0 ? (
            <div className="mt-7 grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
              {displayedPhotos.map((photo, index) => (
                <PhotoThumbnailCard
                  key={photo.id}
                  photo={photo}
                  index={index}
                  globalRotation={settings.globalRotation}
                  onOpen={startSlideshowFromIndex}
                  onToggleFavorite={handleToggleFavorite}
                  onRotate={handleRotatePhoto}
                  onToggleHidden={handleToggleHidden}
                />
              ))}
            </div>
          ) : (
            <div className="mt-10 flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.14] px-6 py-16 text-center dark:border-white/[0.14]">
              <FolderOpen className="h-9 w-9 text-[#6B6B73] dark:text-[#8E8E98]" strokeWidth={1.5} />
              <h2 className="mt-4 font-display text-lg font-semibold">
                {photos.length === 0 ? 'No photos loaded yet' : 'No matching photos'}
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-[#52525B] dark:text-[#A1A1AA]">
                {photos.length === 0
                  ? 'Select a folder or individual images from your Android SD card to start your private offline slideshow.'
                  : 'Try clearing your search term or switching back to All folders.'}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {photos.length === 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleOpenFolderPicker()}
                      className="h-11 rounded-xl bg-[#D99B26] px-5 text-sm font-semibold text-[#0A0A0B] hover:bg-[#E5AA38] cursor-pointer"
                    >
                      Open SD Folder
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenFilesPicker}
                      className="h-11 rounded-xl border border-black/[0.12] px-5 text-sm font-medium hover:bg-black/[0.04] dark:border-white/[0.12] dark:hover:bg-white/[0.06] cursor-pointer"
                    >
                      Select Photos
                    </button>
                    <button
                      type="button"
                      onClick={handleRestoreSamples}
                      className="h-11 rounded-xl px-4 text-sm font-medium text-[#52525B] hover:text-[#141416] dark:text-[#A1A1AA] dark:hover:text-white cursor-pointer"
                    >
                      Load Samples
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFolder('ALL');
                      setSearchQuery('');
                    }}
                    className="h-11 rounded-xl bg-[#141416] px-5 text-sm font-medium text-white dark:bg-[#F4F4F5] dark:text-[#0A0A0B] cursor-pointer"
                  >
                    Show All Photos
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-black/[0.08] py-8 dark:border-white/[0.08]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 text-xs text-[#6B6B73] dark:text-[#8E8E98] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>
            CardFrame
            <span aria-hidden="true"> · </span>
            Local SD card photo slideshow for Android 4.4–15+
          </p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="hover:text-[#141416] dark:hover:text-white transition-colors cursor-pointer"
            >
              Android Guide
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="hover:text-[#141416] dark:hover:text-white transition-colors cursor-pointer"
            >
              Settings
            </button>
          </div>
        </div>
      </footer>

      {/* Fullscreen Slideshow Player */}
      {playerState.open && playablePhotos.length > 0 && (
        <SlideshowPlayer
          photos={playablePhotos}
          startIndex={playerState.startIndex}
          isPlayingInitial={playerState.autoPlay}
          settings={settings}
          onUpdateSettings={updateSettings}
          onToggleFavorite={handleToggleFavorite}
          onRotatePhoto={handleRotatePhoto}
          onOpenSettings={() => setSettingsOpen(true)}
          onClose={() => setPlayerState((prev) => ({...prev, open: false}))}
        />
      )}

      {/* Settings Drawer */}
      <SettingsDrawer
        open={settingsOpen}
        settings={settings}
        onUpdate={updateSettings}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Android Compatibility Guide */}
      <AndroidGuideModal
        open={guideOpen}
        capabilities={capabilities}
        onClose={() => setGuideOpen(false)}
        onPickFolder={() => void handleOpenFolderPicker()}
        onPickFiles={handleOpenFilesPicker}
      />

      <OfflineIndicator />
    </div>
  );
}
