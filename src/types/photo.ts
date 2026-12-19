export type PhotoSourceType = 'sample' | 'sdcard-folder' | 'sdcard-files';

export interface PhotoItem {
  id: string;
  name: string;
  folder: string;
  path: string;
  size: number;
  lastModified: number;
  type: string;
  source: PhotoSourceType;
  /** Static URL for bundled sample images */
  url?: string;
  /** Live File object for SD card / local photos (memory-managed via object URL window) */
  file?: File;
  /** Per-photo rotation override in degrees */
  rotation: 0 | 90 | 180 | 270;
  favorite: boolean;
  hidden: boolean;
}

export type TransitionMode = 'fade' | 'slide' | 'zoom' | 'none';
export type FitMode = 'contain' | 'cover';
export type SortMode = 'name-asc' | 'name-desc' | 'date-desc' | 'date-asc' | 'size-desc' | 'random';

export interface SlideshowSettings {
  durationSec: number;
  transition: TransitionMode;
  kenBurns: boolean;
  fitMode: FitMode;
  ambientBackdrop: boolean;
  shuffle: boolean;
  repeat: boolean;
  showCaption: boolean;
  showClock: boolean;
  showCounter: boolean;
  keepScreenAwake: boolean;
  autoFullscreen: boolean;
  globalRotation: 0 | 90 | 180 | 270;
  sortMode: SortMode;
  theme: 'dark' | 'light';
}

export interface ScanResult {
  photos: PhotoItem[];
  skippedUnsupported: string[];
  folderLabel: string;
}

export interface AndroidCapabilities {
  hasDirectoryPicker: boolean;
  hasWebkitDirectory: boolean;
  hasWakeLock: boolean;
  hasFullscreen: boolean;
  hasTouch: boolean;
  androidVersion: string | null;
  isAndroid: boolean;
  isLegacyAndroid: boolean;
}
