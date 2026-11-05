// User preferences from the prototype's `prefs`, persisted 300 ms after each change.

import { create } from 'zustand';
import { loadSettings, saveSettings } from './persist';

export type Appearance = 'light' | 'dark' | 'system';
export type EditorFont = 'IBM Plex Mono' | 'JetBrains Mono' | 'Courier Prime';
export type LineChars = 56 | 66 | 80;
export type Template = 'modern' | 'classic' | 'manuscript';
export type SortKey = 'modified' | 'created' | 'name';
export type SyntaxMode = 'off' | 'all' | 'adj' | 'noun' | 'adv' | 'verb' | 'conj';

export interface Settings {
  appearance: Appearance;
  editorFont: EditorFont;
  fontSize: number;
  lineChars: LineChars;
  template: Template;
  sort: SortKey;
  typewriter: boolean;
  smartQuotes: boolean;
  spell: boolean;
  styleCheck: boolean;
  syntax: SyntaxMode;
}

export interface SettingsActions {
  set(partial: Partial<Settings>): void;
  bump(delta: number): void;
  resetFontSize(): void;
  hydrate(): Promise<void>;
}

export const FONT_SIZE_MIN = 12;
export const FONT_SIZE_MAX = 28;
export const FONT_SIZE_DEFAULT = 17;
const PERSIST_DELAY_MS = 300;

export const DEFAULT_SETTINGS: Settings = {
  appearance: 'dark',
  editorFont: 'IBM Plex Mono',
  fontSize: FONT_SIZE_DEFAULT,
  lineChars: 66,
  template: 'modern',
  sort: 'modified',
  typewriter: false,
  smartQuotes: true,
  spell: false,
  styleCheck: false,
  syntax: 'off',
};

const ALLOWED: { [K in keyof Settings]: readonly Settings[K][] | 'number' | 'boolean' } = {
  appearance: ['light', 'dark', 'system'],
  editorFont: ['IBM Plex Mono', 'JetBrains Mono', 'Courier Prime'],
  fontSize: 'number',
  lineChars: [56, 66, 80],
  template: ['modern', 'classic', 'manuscript'],
  sort: ['modified', 'created', 'name'],
  typewriter: 'boolean',
  smartQuotes: 'boolean',
  spell: 'boolean',
  styleCheck: 'boolean',
  syntax: ['off', 'all', 'adj', 'noun', 'adv', 'verb', 'conj'],
};

const clampFontSize = (size: number): number =>
  Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, Math.round(size)));

function isValid<K extends keyof Settings>(key: K, value: unknown): value is Settings[K] {
  const rule = ALLOWED[key];
  if (rule === 'number') return typeof value === 'number' && Number.isFinite(value);
  if (rule === 'boolean') return typeof value === 'boolean';
  return (rule as readonly unknown[]).includes(value);
}

/** Keeps only known keys with valid values; clamps the font size. */
export function sanitizeSettings(input: Partial<Settings>): Partial<Settings> {
  const out: Partial<Settings> = {};
  for (const key of Object.keys(ALLOWED) as (keyof Settings)[]) {
    const value = (input as Record<string, unknown>)[key];
    if (!isValid(key, value)) continue;
    Object.assign(out, { [key]: key === 'fontSize' ? clampFontSize(value as number) : value });
  }
  return out;
}

export const pickSettings = (state: Settings): Settings => ({
  appearance: state.appearance,
  editorFont: state.editorFont,
  fontSize: state.fontSize,
  lineChars: state.lineChars,
  template: state.template,
  sort: state.sort,
  typewriter: state.typewriter,
  smartQuotes: state.smartQuotes,
  spell: state.spell,
  styleCheck: state.styleCheck,
  syntax: state.syntax,
});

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
