// Settings persistence: the Tauri store plugin inside the app, localStorage in
// a plain browser or under Vitest. Every call swallows failures and logs them
// because a lost preference must never break the editor.

import type { Settings } from './settings';

const STORAGE_KEY = 'margin.settings';
const STORE_FILE = 'settings.json';
const STORE_KEY = 'settings';

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `localStorage` when the runtime provides a usable one (Node exposes a stub without it). */
function getLocalStorage(): Storage | null {
  const candidate = (globalThis as { localStorage?: unknown }).localStorage;
  return isRecord(candidate) && typeof candidate.getItem === 'function' ? (candidate as Storage) : null;
}

async function loadFromTauri(): Promise<Partial<Settings>> {
  const { load } = await import('@tauri-apps/plugin-store');
  const store = await load(STORE_FILE);
  const value = await store.get<unknown>(STORE_KEY);
  return isRecord(value) ? (value as Partial<Settings>) : {};
}

async function saveToTauri(settings: Settings): Promise<void> {
  const { load } = await import('@tauri-apps/plugin-store');
  const store = await load(STORE_FILE);
  await store.set(STORE_KEY, settings);
  await store.save();
}

function loadFromLocalStorage(): Partial<Settings> {
  const raw = getLocalStorage()?.getItem(STORAGE_KEY);
  if (!raw) return {};
  const parsed: unknown = JSON.parse(raw);
  return isRecord(parsed) ? (parsed as Partial<Settings>) : {};
}

function saveToLocalStorage(settings: Settings): void {
  const storage = getLocalStorage();
  if (!storage) throw new Error('localStorage is unavailable');
  storage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

/** Reads persisted settings; returns `{}` when nothing is stored or the read fails. */
export async function loadSettings(): Promise<Partial<Settings>> {
  try {
    return isTauri() ? await loadFromTauri() : loadFromLocalStorage();
  } catch (error) {
    console.warn('Could not load settings', error);
    return {};
  }
}

/** Persists settings; failures are logged, never thrown. */
export async function saveSettings(settings: Settings): Promise<void> {
  try {
    if (isTauri()) await saveToTauri(settings);
    else saveToLocalStorage(settings);
  } catch (error) {
    console.warn('Could not save settings', error);
  }
}
