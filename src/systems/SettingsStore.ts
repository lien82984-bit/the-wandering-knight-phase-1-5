import type { Quality, SettingsData, TouchMode } from '../types';
import { getLanguage, setLanguage, type Language } from '../localization';
import { bus } from './EventBus';

const SETTINGS_KEY = 'twk.settings.v1';

const DEFAULTS: Required<SettingsData> = {
  quality: 'MEDIUM',
  touchControls: 'AUTO',
  showFps: false,
  language: 'vi',
  screenShake: true,
  ambientEffects: true,
  lighting: true,
  particles: true,
  weatherEffects: true,
  touchOpacity: 0.85,
};

function isQuality(v: unknown): v is Quality {
  return v === 'LOW' || v === 'MEDIUM' || v === 'HIGH';
}

function isTouchMode(v: unknown): v is TouchMode {
  return v === 'AUTO' || v === 'ON' || v === 'OFF';
}

function isLanguage(v: unknown): v is Language {
  return v === 'vi' || v === 'en';
}

class SettingsStore {
  private current: Required<SettingsData> = { ...DEFAULTS, language: getLanguage() };

  load(): Required<SettingsData> {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SettingsData>;
        const lang = isLanguage(parsed.language) ? parsed.language : getLanguage();
        this.current = {
          quality: isQuality(parsed.quality) ? parsed.quality : DEFAULTS.quality,
          touchControls: isTouchMode(parsed.touchControls) ? parsed.touchControls : DEFAULTS.touchControls,
          showFps: typeof parsed.showFps === 'boolean' ? parsed.showFps : DEFAULTS.showFps,
          language: lang,
          screenShake: typeof parsed.screenShake === 'boolean' ? parsed.screenShake : DEFAULTS.screenShake,
          ambientEffects: typeof parsed.ambientEffects === 'boolean' ? parsed.ambientEffects : DEFAULTS.ambientEffects,
          lighting: typeof parsed.lighting === 'boolean' ? parsed.lighting : DEFAULTS.lighting,
          particles: typeof parsed.particles === 'boolean' ? parsed.particles : DEFAULTS.particles,
          weatherEffects: typeof parsed.weatherEffects === 'boolean' ? parsed.weatherEffects : DEFAULTS.weatherEffects,
          touchOpacity:
            typeof parsed.touchOpacity === 'number' && parsed.touchOpacity >= 0.3 && parsed.touchOpacity <= 1
              ? parsed.touchOpacity
              : DEFAULTS.touchOpacity,
        };
        setLanguage(lang);
      }
    } catch {
      this.current = { ...DEFAULTS, language: getLanguage() };
    }
    return this.get();
  }

  get(): Required<SettingsData> {
    return { ...this.current };
  }

  update(patch: Partial<SettingsData>): Required<SettingsData> {
    this.current = { ...this.current, ...patch };
    if (patch.language && isLanguage(patch.language)) {
      setLanguage(patch.language);
    }
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.current));
    } catch {
      // Storage can be unavailable in private mode. Settings still apply for this session.
    }
    const snapshot = this.get();
    bus.emit('settings:changed', snapshot);
    return snapshot;
  }

  cycleQuality(direction = 1): Required<SettingsData> {
    const order: Quality[] = ['LOW', 'MEDIUM', 'HIGH'];
    const idx = order.indexOf(this.current.quality);
    return this.update({ quality: order[(idx + direction + order.length) % order.length] });
  }

  cycleTouch(direction = 1): Required<SettingsData> {
    const order: TouchMode[] = ['AUTO', 'ON', 'OFF'];
    const idx = order.indexOf(this.current.touchControls);
    return this.update({ touchControls: order[(idx + direction + order.length) % order.length] });
  }

  cycleLanguage(): Required<SettingsData> {
    return this.update({ language: this.current.language === 'vi' ? 'en' : 'vi' });
  }

  isFullscreen(): boolean {
    if (typeof document === 'undefined') return false;
    return Boolean(document.fullscreenElement);
  }

  async toggleFullscreen(): Promise<boolean> {
    if (typeof document === 'undefined') return false;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return false;
      }
      await document.documentElement.requestFullscreen();
      return true;
    } catch {
      return this.isFullscreen();
    }
  }

  isTouchDevice(): boolean {
    if (typeof window === 'undefined') return false;
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const touchPoints = (navigator.maxTouchPoints ?? 0) > 0;
    const touchEvent = 'ontouchstart' in window;
    return coarse || (touchPoints && touchEvent);
  }

  shouldShowTouchControls(): boolean {
    if (this.current.touchControls === 'ON') return true;
    if (this.current.touchControls === 'OFF') return false;
    return this.isTouchDevice();
  }
}

export const settings = new SettingsStore();
