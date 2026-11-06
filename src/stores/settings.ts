// User preferences from the prototype's `prefs`, persisted 300 ms after each change.

import { create } from 'zustand';
import { loadSettings, saveSettings } from './persist';

export * from './settingsSchema';
import {
  clampFontSize, DEFAULT_SETTINGS, FONT_SIZE_DEFAULT, pickSettings, sanitizeSettings,
  type Appearance, type Settings,
} from './settingsSchema';

export interface SettingsActions {
  set(partial: Partial<Settings>): void;
  bump(delta: number): void;
  resetFontSize(): void;
  hydrate(): Promise<void>;
}

const PERSIST_DELAY_MS = 300;

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(read: () => Settings): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void saveSettings(pickSettings(read()));
  }, PERSIST_DELAY_MS);
}

export const useSettings = create<Settings & SettingsActions>()((update, get) => ({
  ...DEFAULT_SETTINGS,
  set: (partial) => {
    update(sanitizeSettings(partial));
    schedulePersist(get);
  },
  bump: (delta) => get().set({ fontSize: clampFontSize(get().fontSize + delta) }),
  resetFontSize: () => get().set({ fontSize: FONT_SIZE_DEFAULT }),
  hydrate: async () => {
    update(sanitizeSettings(await loadSettings()));
  },
}));

/** Resolves `'system'` through `matchMedia`; false when it is unavailable. */
export function isDarkAppearance(appearance: Appearance): boolean {
  if (appearance !== 'system') return appearance === 'dark';
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}
