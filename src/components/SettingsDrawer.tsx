import React from 'react';
import {RotateCw, X} from 'lucide-react';
import {FitMode, SlideshowSettings, TransitionMode} from '../types/photo';

interface SettingsDrawerProps {
  open: boolean;
  settings: SlideshowSettings;
  onUpdate: (patch: Partial<SlideshowSettings>) => void;
  onClose: () => void;
}

const DURATION_PRESETS = [2, 4, 6, 10, 15, 30];

const TRANSITIONS: {value: TransitionMode; label: string}[] = [
  {value: 'fade', label: 'Fade'},
  {value: 'slide', label: 'Slide'},
  {value: 'zoom', label: 'Zoom'},
  {value: 'none', label: 'Cut'},
];

const FIT_MODES: {value: FitMode; label: string; hint: string}[] = [
  {value: 'contain', label: 'Fit full photo', hint: 'No cropping'},
  {value: 'cover', label: 'Fill screen', hint: 'Edge to edge'},
];

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  settings,
  onUpdate,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-end bg-black/55 backdrop-blur-sm sm:items-stretch"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Slideshow settings"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full flex-col rounded-t-3xl bg-[#FFFFFF] text-[#141416] shadow-2xl dark:bg-[#111114] dark:text-[#F4F4F5] sm:max-h-full sm:w-[400px] sm:rounded-none sm:border-l sm:border-black/[0.08] sm:dark:border-white/[0.08]"
      >
        {/* Mobile grab handle */}
        <div className="mx-auto mt-3 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />

        <div className="flex items-center justify-between border-b border-black/[0.08] px-6 py-4 dark:border-white/[0.08]">
          <h2 className="font-display text-lg font-semibold tracking-tight">Slideshow Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#52525B] hover:bg-black/5 dark:text-[#A1A1AA] dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-7 pb-safe">
          {/* Duration */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <label
                htmlFor="duration-slider"
                className="text-sm font-medium text-[#141416] dark:text-[#F4F4F5]"
              >
                Time per photo
              </label>
              <span className="font-mono-tabular text-sm text-[#B45309] dark:text-[#D99B26]">
                {settings.durationSec}s
              </span>
            </div>
            <input
              id="duration-slider"
              type="range"
              min={2}
              max={60}
              step={1}
              value={settings.durationSec}
              onChange={(e) => onUpdate({durationSec: Number(e.target.value)})}
              className="w-full accent-[#D99B26] cursor-pointer"
            />
            <div className="grid grid-cols-6 gap-1.5">
              {DURATION_PRESETS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onUpdate({durationSec: sec})}
                  className={`h-10 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    settings.durationSec === sec
                      ? 'bg-[#D99B26] text-[#0A0A0B]'
                      : 'bg-black/[0.04] text-[#3F3F46] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-[#D4D4D8] dark:hover:bg-white/[0.12]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </section>

          {/* Transition */}
          <section className="space-y-3 border-t border-black/[0.06] pt-6 dark:border-white/[0.06]">
            <p className="text-sm font-medium">Transition style</p>
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]">
              {TRANSITIONS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => onUpdate({transition: item.value})}
                  className={`h-10 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    settings.transition === item.value
                      ? 'bg-white text-[#141416] shadow-sm dark:bg-[#232329] dark:text-white'
                      : 'text-[#52525B] hover:text-[#141416] dark:text-[#A1A1AA] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-[#6B6B73] dark:text-[#8E8E98]">
              Use Cut on older low-RAM Android devices for the fastest playback.
            </p>
          </section>

          {/* Framing */}
          <section className="space-y-3 border-t border-black/[0.06] pt-6 dark:border-white/[0.06]">
            <p className="text-sm font-medium">Photo framing</p>
            <div className="grid grid-cols-2 gap-2">
              {FIT_MODES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => onUpdate({fitMode: item.value})}
                  className={`flex flex-col items-start rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                    settings.fitMode === item.value
                      ? 'border-[#D99B26] bg-[#D99B26]/10'
                      : 'border-black/[0.08] hover:border-black/20 dark:border-white/[0.08] dark:hover:border-white/20'
                  }`}
                >
                  <span className="text-sm font-medium">{item.label}</span>
                  <span className="text-xs text-[#6B6B73] dark:text-[#8E8E98]">{item.hint}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Rotation */}
          <section className="flex items-center justify-between border-t border-black/[0.06] pt-6 dark:border-white/[0.06]">
            <div>
              <p className="text-sm font-medium">Display rotation</p>
              <p className="text-xs text-[#6B6B73] dark:text-[#8E8E98]">
                Useful for wall-mounted Android tablets
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdate({
                  globalRotation: ((settings.globalRotation + 90) % 360) as 0 | 90 | 180 | 270,
                })
              }
              className="flex h-11 items-center gap-2 rounded-lg border border-black/[0.1] px-3.5 text-sm font-medium hover:bg-black/[0.04] dark:border-white/[0.12] dark:hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
            >
              <RotateCw className="h-4 w-4" />
              <span className="font-mono-tabular">{settings.globalRotation}°</span>
            </button>
          </section>

          {/* Toggles */}
          <section className="space-y-1 border-t border-black/[0.06] pt-5 dark:border-white/[0.06]">
            <SettingSwitch
              label="Gentle zoom motion"
              description="Slow Ken Burns pan and zoom during each slide"
              checked={settings.kenBurns}
              onChange={(checked) => onUpdate({kenBurns: checked})}
            />
            <SettingSwitch
              label="Ambient blurred backdrop"
              description="Fill black bars behind portrait photos softly"
              checked={settings.ambientBackdrop}
              onChange={(checked) => onUpdate({ambientBackdrop: checked})}
            />
            <SettingSwitch
              label="Shuffle order"
              description="Randomize slide order when playing"
              checked={settings.shuffle}
              onChange={(checked) => onUpdate({shuffle: checked})}
            />
            <SettingSwitch
              label="Loop slideshow"
              description="Restart automatically after the last photo"
              checked={settings.repeat}
              onChange={(checked) => onUpdate({repeat: checked})}
            />
            <SettingSwitch
              label="Show photo caption"
              description="Display file name, folder, and date"
              checked={settings.showCaption}
              onChange={(checked) => onUpdate({showCaption: checked})}
            />
            <SettingSwitch
              label="Show slide counter"
              description="Display current position (e.g. 04 / 28)"
              checked={settings.showCounter}
              onChange={(checked) => onUpdate({showCounter: checked})}
            />
            <SettingSwitch
              label="Clock overlay"
              description="Show time and date while controls are hidden"
              checked={settings.showClock}
              onChange={(checked) => onUpdate({showClock: checked})}
            />
            <SettingSwitch
              label="Keep Android screen awake"
              description="Prevents display sleep during playback"
              checked={settings.keepScreenAwake}
              onChange={(checked) => onUpdate({keepScreenAwake: checked})}
            />
            <SettingSwitch
              label="Auto fullscreen on play"
              description="Hide Android browser chrome immediately"
              checked={settings.autoFullscreen}
              onChange={(checked) => onUpdate({autoFullscreen: checked})}
            />
          </section>
        </div>

        <div className="border-t border-black/[0.08] px-6 py-4 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={onClose}
            className="h-11 w-full rounded-xl bg-[#D99B26] text-sm font-semibold text-[#0A0A0B] hover:bg-[#E5AA38] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

interface SettingSwitchProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

const SettingSwitch: React.FC<SettingSwitchProps> = ({label, description, checked, onChange}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between gap-4 py-3 text-left transition-colors cursor-pointer"
  >
    <div className="min-w-0">
      <p className="text-sm font-medium text-[#141416] dark:text-[#F4F4F5]">{label}</p>
      <p className="text-xs text-[#6B6B73] dark:text-[#8E8E98]">{description}</p>
    </div>
    <span
      className={`relative flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-[#D99B26]' : 'bg-black/15 dark:bg-white/20'
      }`}
    >
      <span
        className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
        }`}
      />
    </span>
  </button>
);
