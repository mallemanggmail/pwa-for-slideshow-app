import {SlideshowSettings} from '../types/photo';

const SETTINGS_KEY = 'cardframe_settings_v1';

export const DEFAULT_SETTINGS: SlideshowSettings = {
  durationSec: 6,
  transition: 'fade',
  kenBurns: true,
  fitMode: 'contain',
  ambientBackdrop: true,
  shuffle: false,
  repeat: true,
  showCaption: true,
  showClock: true,
  showCounter: true,
  keepScreenAwake: true,
  autoFullscreen: false,
  globalRotation: 0,
  sortMode: 'name-asc',
  theme: 'dark',
};

export function loadSettings(): SlideshowSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<SlideshowSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: SlideshowSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage quota or private mode
  }
}
