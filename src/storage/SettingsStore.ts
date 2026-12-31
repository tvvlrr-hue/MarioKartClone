import { DEFAULT_LOADOUT, Loadout } from '../data/roster';
import { logger } from '../debug/Logger';
import { loadVerifiedJson, saveVerifiedJson } from './SafeStorage';

export type GraphicsQuality = 'ultra_fps' | 'low' | 'medium' | 'high';
export type MultiplayerMode = 'p2p' | 'ws';
export type ColorblindMode = 'none' | 'deuteranopia' | 'protanopia' | 'tritanopia';

export interface ControlBindings {
  accelerate: string;
  brake: string;
  left: string;
  right: string;
  drift: string;
  item: string;
  lookBack: string;
  pause: string;
}

export interface GameSettings {
  playerName: string;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  graphicsQuality: GraphicsQuality;
  shadows: boolean;
  particles: boolean;
  weatherEffects: boolean;
  showHints: boolean;
  dynamicCamera: boolean;
  cameraShakeScale: number;
  haptics: boolean;
  showMinimap: boolean;
  showSpeedometer: boolean;
  // Accessibility & Comfort (GameStarterPack v2.5 · 08_03)
  autoAccelerate: boolean;
  gamepadDeadzone: number;
  reduceFlashes: boolean;
  hudScale: number;
  highContrastHud: boolean;
  colorblindMode: ColorblindMode;
  controls: ControlBindings;
  multiplayerMode: MultiplayerMode;
  wsServerUrl: string;
  lastLoadout: Loadout;
}

const STORAGE_KEY = 'shellshock_settings_v1';
const SETTINGS_SCHEMA = 2;

export const DEFAULT_CONTROLS: ControlBindings = {
  accelerate: 'KeyW',
  brake: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  drift: 'Space',
  item: 'KeyE',
  lookBack: 'KeyC',
  pause: 'Escape',
};

export const DEFAULT_SETTINGS: GameSettings = {
  playerName: 'Racer',
  masterVolume: 0.8,
  musicVolume: 0.65,
  sfxVolume: 0.85,
  muted: false,
  graphicsQuality: 'high',
  shadows: true,
  particles: true,
  weatherEffects: true,
  showHints: true,
  dynamicCamera: true,
  cameraShakeScale: 1.0,
  haptics: true,
  showMinimap: true,
  showSpeedometer: true,
  autoAccelerate: false,
  gamepadDeadzone: 0.12,
  reduceFlashes: true,
  hudScale: 1.0,
  highContrastHud: false,
  colorblindMode: 'none',
  controls: { ...DEFAULT_CONTROLS },
  multiplayerMode: 'p2p',
  wsServerUrl: 'ws://localhost:8787',
  lastLoadout: { ...DEFAULT_LOADOUT },
};

export class SettingsStore {
  private data: GameSettings;
  private listeners: Array<(s: GameSettings) => void> = [];

  constructor() {
    this.data = this.load();
  }

  private cloneDefaults(): GameSettings {
    return JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as GameSettings;
  }

  private load(): GameSettings {
    try {
      const { data: parsed } = loadVerifiedJson<Partial<GameSettings>>(STORAGE_KEY, SETTINGS_SCHEMA);
      if (!parsed) return this.cloneDefaults();
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        controls: { ...DEFAULT_CONTROLS, ...(parsed.controls ?? {}) },
        lastLoadout: { ...DEFAULT_LOADOUT, ...(parsed.lastLoadout ?? {}) },
      };
    } catch (err) {
      logger.warn('STORAGE', 'Could not load settings from localStorage; using defaults', err);
      return this.cloneDefaults();
    }
  }

  public reload(): void {
    this.data = this.load();
    this.emit();
  }

  public get(): GameSettings {
    return this.data;
  }

  public update(patch: Partial<GameSettings>): void {
    this.data = { ...this.data, ...patch };
    this.save();
    this.emit();
  }

  public updateControls(patch: Partial<ControlBindings>): void {
    this.data = {
      ...this.data,
      controls: { ...this.data.controls, ...patch },
    };
    this.save();
    this.emit();
  }

  public resetControls(): void {
    this.data = { ...this.data, controls: { ...DEFAULT_CONTROLS } };
    this.save();
    this.emit();
  }

  public setLoadout(loadout: Loadout): void {
    this.data = { ...this.data, lastLoadout: { ...loadout } };
    this.save();
    this.emit();
  }

  private save(): void {
    saveVerifiedJson(STORAGE_KEY, SETTINGS_SCHEMA, this.data);
  }

  public subscribe(fn: (s: GameSettings) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.data);
  }
}

export function formatKeyCode(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return 'SPACE';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'SHIFT';
  if (code === 'Escape') return 'ESC';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  return code.toUpperCase();
}
