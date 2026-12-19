import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  ImageIcon,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCw,
  Shuffle,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import {PhotoItem, SlideshowSettings} from '../types/photo';
import {useObjectUrlWindow} from '../hooks/useObjectUrlWindow';
import {useWakeLock} from '../hooks/useWakeLock';
import {formatPhotoDate} from '../lib/sdCardAccess';

interface SlideshowPlayerProps {
  photos: PhotoItem[];
  startIndex: number;
  isPlayingInitial?: boolean;
  settings: SlideshowSettings;
  onUpdateSettings: (patch: Partial<SlideshowSettings>) => void;
  onToggleFavorite: (id: string) => void;
  onRotatePhoto: (id: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export const SlideshowPlayer: React.FC<SlideshowPlayerProps> = ({
  photos,
  startIndex,
  isPlayingInitial = true,
  settings,
  onUpdateSettings,
  onToggleFavorite,
  onRotatePhoto,
  onOpenSettings,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{x: number; y: number; time: number} | null>(null);
  const lastTapRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(isPlayingInitial);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [clockText, setClockText] = useState(() =>
    new Intl.DateTimeFormat(undefined, {hour: 'numeric', minute: '2-digit'}).format(new Date()),
  );
  const [dateText, setDateText] = useState(() =>
    new Intl.DateTimeFormat(undefined, {weekday: 'short', month: 'short', day: 'numeric'}).format(
      new Date(),
    ),
  );

  // Build ordered index list (shuffle preserves startIndex as first visible photo)
  const playOrder = useMemo(() => {
    const indices = photos.map((_, i) => i);
    if (!settings.shuffle || indices.length <= 1) return indices;

    const rest = indices.filter((i) => i !== startIndex);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return [startIndex >= 0 && startIndex < photos.length ? startIndex : 0, ...rest];
  }, [photos, settings.shuffle, startIndex]);

  const [position, setPosition] = useState(() => {
    if (settings.shuffle) return 0;
    return Math.max(0, Math.min(startIndex, Math.max(0, photos.length - 1)));
  });

  const [slideTick, setSlideTick] = useState(0);

  useEffect(() => {
    if (position >= playOrder.length) {
      setPosition(0);
    }
  }, [playOrder.length, position]);

  const activePhotoIndex = playOrder[position] ?? 0;
  const currentPhoto = photos[activePhotoIndex];

  const orderedPhotos = useMemo(() => playOrder.map((i) => photos[i]).filter(Boolean), [playOrder, photos]);
  const {getUrl} = useObjectUrlWindow(orderedPhotos, position, 2);
  const activeUrl = getUrl(currentPhoto);

  const wakeLocked = useWakeLock(settings.keepScreenAwake && isPlaying);

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    setControlsVisible(true);
    if (isPlaying) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 3400);
    }
  }, [isPlaying]);

  useEffect(() => {
    scheduleHideControls();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [isPlaying, scheduleHideControls]);

  // Clock ticker
  useEffect(() => {
    if (!settings.showClock) return;
    const update = () => {
      const now = new Date();
      setClockText(new Intl.DateTimeFormat(undefined, {hour: 'numeric', minute: '2-digit'}).format(now));
      setDateText(
        new Intl.DateTimeFormat(undefined, {weekday: 'short', month: 'short', day: 'numeric'}).format(
          now,
        ),
      );
    };
    update();
    const id = window.setInterval(update, 15_000);
    return () => window.clearInterval(id);
  }, [settings.showClock]);

  const goNext = useCallback(() => {
    if (playOrder.length <= 1) return;
    setDirection('next');
    setSlideTick((t) => t + 1);
    setPosition((prev) => {
      if (prev + 1 < playOrder.length) return prev + 1;
      if (settings.repeat) return 0;
      setIsPlaying(false);
      return prev;
    });
  }, [playOrder.length, settings.repeat]);

  const goPrev = useCallback(() => {
    if (playOrder.length <= 1) return;
    setDirection('prev');
    setSlideTick((t) => t + 1);
    setPosition((prev) => (prev - 1 + playOrder.length) % playOrder.length);
  }, [playOrder.length]);

  // Auto-advance timer
  useEffect(() => {
    if (!isPlaying || playOrder.length <= 1) return;
    const ms = Math.max(2000, settings.durationSec * 1000);
    const id = window.setTimeout(goNext, ms);
    return () => window.clearTimeout(id);
  }, [isPlaying, position, slideTick, settings.durationSec, playOrder.length, goNext]);

  // Fullscreen sync
  const toggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const el = containerRef.current as
      | (HTMLDivElement & {webkitRequestFullscreen?: () => Promise<void>})
      | null;

    const currentlyFull = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
    try {
      if (currentlyFull) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else if (el) {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      }
    } catch {
      // Some older Android WebViews ignore programmatic fullscreen
    }
  }, []);

  useEffect(() => {
    if (settings.autoFullscreen) {
      void toggleFullscreen();
    }
    const handleFsChange = () => {
      const doc = document as Document & {webkitFullscreenElement?: Element};
      setIsFullscreen(Boolean(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, [settings.autoFullscreen, toggleFullscreen]);

  // Exit fullscreen on unmount if active
  useEffect(() => {
    return () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element;
        webkitExitFullscreen?: () => Promise<void>;
      };
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        void doc.webkitExitFullscreen().catch(() => {});
      }
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
        scheduleHideControls();
      } else if (e.key === 'ArrowRight') {
        goNext();
        scheduleHideControls();
      } else if (e.key === 'ArrowLeft') {
        goPrev();
        scheduleHideControls();
      } else if (e.key === 'f' || e.key === 'F') {
        void toggleFullscreen();
      } else if (e.key === 'r' || e.key === 'R') {
        if (currentPhoto) onRotatePhoto(currentPhoto.id);
      } else if (e.key === 's' || e.key === 'S') {
        onUpdateSettings({shuffle: !settings.shuffle});
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentPhoto,
    goNext,
    goPrev,
    onClose,
    onRotatePhoto,
    onUpdateSettings,
    scheduleHideControls,
    settings.shuffle,
    toggleFullscreen,
  ]);

  // Touch swipe & double-tap support for Android phones/tablets
  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = {x: touch.clientX, y: touch.clientY, time: Date.now()};
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    const touch = e.changedTouches[0];
    touchStartRef.current = null;
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const elapsed = Date.now() - start.time;

    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4 && elapsed < 700) {
      if (dx < 0) goNext();
      else goPrev();
      scheduleHideControls();
      return;
    }

    // Double-tap toggles fit/cover
    if (Math.abs(dx) < 14 && Math.abs(dy) < 14) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        onUpdateSettings({fitMode: settings.fitMode === 'contain' ? 'cover' : 'contain'});
        lastTapRef.current = 0;
      } else {
        lastTapRef.current = now;
      }
    }
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    // Left/right edge click navigation on desktop pointers
    if (!controlsVisible && relX > 0.25 && relX < 0.75) {
      scheduleHideControls();
      return;
    }
    if (relX <= 0.16 && controlsVisible) {
      goPrev();
      scheduleHideControls();
    } else if (relX >= 0.84 && controlsVisible) {
      goNext();
      scheduleHideControls();
    } else {
      setControlsVisible((v) => {
        const next = !v;
        if (next && isPlaying) {
          if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
          hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 3400);
        }
        return next;
      });
    }
  };

  if (!currentPhoto) return null;

  const cleanTitle = currentPhoto.name.replace(/\.[^/.]+$/, '');
  const rotation = ((currentPhoto.rotation + settings.globalRotation) % 360) as 0 | 90 | 180 | 270;
  const isSideways = rotation === 90 || rotation === 270;
  const transitionClass =
    settings.transition === 'fade'
      ? 'animate-transition-fade'
      : settings.transition === 'slide'
        ? direction === 'next'
          ? 'animate-transition-slide-next'
          : 'animate-transition-slide-prev'
        : settings.transition === 'zoom'
          ? 'animate-transition-zoom'
          : '';

  const kenBurnsClass =
    settings.kenBurns && isPlaying
      ? position % 2 === 0
        ? 'animate-ken-burns-a'
        : 'animate-ken-burns-b'
      : '';

  const isFailed = Boolean(failedIds[currentPhoto.id]);

  return (
    <div
      ref={containerRef}
      onMouseMove={scheduleHideControls}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="fixed inset-0 z-50 flex flex-col bg-[#050506] text-white select-none overflow-hidden"
      style={{['--slide-duration' as string]: `${settings.durationSec}s`}}
    >
      {/* Thin top slide progress bar */}
      {isPlaying && playOrder.length > 1 && (
        <div className="pointer-events-none absolute left-0 right-0 top-0 z-30 h-[2px] bg-white/10">
          <div
            key={`${currentPhoto.id}-${slideTick}-${settings.durationSec}`}
            className="h-full w-full bg-[#D99B26] animate-slide-progress"
          />
        </div>
      )}

      {/* Ambient blurred backdrop when letterboxed portrait sits on landscape screen */}
      {settings.ambientBackdrop && settings.fitMode === 'contain' && activeUrl && !isFailed && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden opacity-35"
        >
          <img
            src={activeUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="h-full w-full scale-110 object-cover blur-3xl saturate-125"
          />
          <div className="absolute inset-0 bg-black/45" />
        </div>
      )}

      {/* Main Photo Stage */}
      <div
        onClick={handleStageClick}
        className="relative flex flex-1 items-center justify-center overflow-hidden cursor-pointer"
      >
        {activeUrl && !isFailed ? (
          <div
            key={`${currentPhoto.id}-${slideTick}`}
            className={`relative flex h-full w-full items-center justify-center ${transitionClass}`}
          >
            <div
              className={`flex h-full w-full items-center justify-center ${kenBurnsClass}`}
            >
              <img
                src={activeUrl}
                alt={cleanTitle}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedIds((prev) => ({
                    ...prev,
                    [currentPhoto.id]: true,
                  }))
                }
                style={{
                  transform: rotation ? `rotate(${rotation}deg)` : undefined,
                  maxWidth: isSideways ? '100vh' : '100%',
                  maxHeight: isSideways ? '100vw' : '100%',
                }}
                className={
                  settings.fitMode === 'cover'
                    ? 'h-full w-full object-cover'
                    : 'h-full w-full object-contain'
                }
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 px-6 text-center text-white/75">
            <ImageIcon className="h-10 w-10 text-white/40" strokeWidth={1.5} />
            <p className="text-base font-medium">{cleanTitle}</p>
            <p className="max-w-sm text-xs text-white/55">
              This image format could not be decoded by your Android browser. Tap Next or skip it from the library.
            </p>
          </div>
        )}
      </div>

      {/* Persistent ambient clock overlay (when enabled) */}
      {settings.showClock && (
        <div
          className={`pointer-events-none absolute right-6 top-6 z-20 text-right transition-opacity duration-300 ${
            controlsVisible ? 'opacity-0' : 'opacity-100'
          }`}
          style={{textShadow: '0 2px 12px rgba(0,0,0,0.7)'}}
        >
          <p className="font-display text-3xl font-semibold tracking-tight text-white/95 tabular-nums sm:text-4xl">
            {clockText}
          </p>
          <p className="mt-0.5 text-xs text-white/80">{dateText}</p>
        </div>
      )}

      {/* Top HUD Bar */}
      <div
        className={`absolute left-0 right-0 top-0 z-30 flex items-center justify-between gap-4 bg-gradient-to-b from-black/80 via-black/45 to-transparent px-4 pb-8 pt-safe sm:px-6 transition-opacity duration-300 ${
          controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Exit slideshow"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-white/20 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            {settings.showCounter && (
              <p className="font-mono-tabular text-xs text-white/75">
                {String(position + 1).padStart(2, '0')} / {String(playOrder.length).padStart(2, '0')}
                {wakeLocked ? ' · Screen awake' : ''}
              </p>
            )}
            {settings.showCaption && (
              <p className="truncate text-sm font-medium text-white sm:text-base">{cleanTitle}</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(currentPhoto.id);
              scheduleHideControls();
            }}
            aria-label={currentPhoto.favorite ? 'Remove favorite' : 'Favorite photo'}
            className={`flex h-11 w-11 items-center justify-center rounded-full backdrop-blur-md transition-colors cursor-pointer ${
              currentPhoto.favorite
                ? 'bg-[#D99B26] text-[#0A0A0B]'
                : 'bg-black/50 text-white hover:bg-white/20'
            }`}
          >
            <Heart className={`h-5 w-5 ${currentPhoto.favorite ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRotatePhoto(currentPhoto.id);
              scheduleHideControls();
            }}
            aria-label="Rotate photo 90 degrees"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-white/20 cursor-pointer"
          >
            <RotateCw className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenSettings();
            }}
            aria-label="Slideshow settings"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-white/20 cursor-pointer"
          >
            <SlidersHorizontal className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Side navigation arrows for desktop / tablet */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          goPrev();
          scheduleHideControls();
        }}
        aria-label="Previous photo"
        className={`hidden sm:flex absolute left-5 top-1/2 z-30 h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition-all hover:bg-black/75 cursor-pointer ${
          controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <ChevronLeft className="h-6 w-6" />
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          goNext();
          scheduleHideControls();
        }}
        aria-label="Next photo"
        className={`hidden sm:flex absolute right-5 top-1/2 z-30 h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition-all hover:bg-black/75 cursor-pointer ${
          controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <ChevronRight className="h-6 w-6" />
      </button>

      {/* Bottom HUD Bar */}
      <div
        className={`absolute bottom-0 left-0 right-0 z-30 flex flex-col gap-3 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-4 pt-12 pb-safe sm:px-6 transition-opacity duration-300 ${
          controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {settings.showCaption && (
          <div className="flex items-center justify-between gap-4 text-xs text-white/75">
            <p className="truncate">
              <span>{currentPhoto.folder}</span>
              <span aria-hidden="true"> · </span>
              <span className="tabular-nums">{formatPhotoDate(currentPhoto.lastModified)}</span>
            </p>
            <p className="font-mono-tabular shrink-0">{settings.durationSec}s per photo</p>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 sm:justify-center sm:gap-4">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateSettings({shuffle: !settings.shuffle});
              scheduleHideControls();
            }}
            aria-label="Toggle shuffle"
            className={`flex h-11 min-w-[44px] items-center justify-center rounded-full px-3 transition-colors cursor-pointer ${
              settings.shuffle
                ? 'bg-[#D99B26]/20 text-[#D99B26]'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Shuffle className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
              scheduleHideControls();
            }}
            aria-label="Previous photo"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsPlaying((p) => !p);
              scheduleHideControls();
            }}
            aria-label={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-[#D99B26] text-[#0A0A0B] shadow-lg transition-transform active:scale-95 hover:bg-[#E5AA38] cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="h-6 w-6 fill-current" />
            ) : (
              <Play className="ml-0.5 h-6 w-6 fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
              scheduleHideControls();
            }}
            aria-label="Next photo"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void toggleFullscreen();
              scheduleHideControls();
            }}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="flex h-11 min-w-[44px] items-center justify-center rounded-full bg-white/10 px-3 text-white transition-colors hover:bg-white/20 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>

        {/* Quiet inline quick-options row */}
        <div className="hidden items-center justify-center gap-6 text-xs text-white/75 sm:flex">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateSettings({fitMode: settings.fitMode === 'contain' ? 'cover' : 'contain'});
              scheduleHideControls();
            }}
            className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Frame: {settings.fitMode === 'contain' ? 'Fit Full' : 'Fill Screen'}
          </button>
          <span aria-hidden="true" className="text-white/25">·</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateSettings({showClock: !settings.showClock});
              scheduleHideControls();
            }}
            className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sun className="h-3.5 w-3.5" />
            Clock: {settings.showClock ? 'On' : 'Off'}
          </button>
          <span aria-hidden="true" className="text-white/25">·</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUpdateSettings({
                globalRotation: ((settings.globalRotation + 90) % 360) as 0 | 90 | 180 | 270,
              });
              scheduleHideControls();
            }}
            className="hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            Rotate All: {settings.globalRotation}°
          </button>
        </div>
      </div>
    </div>
  );
};
