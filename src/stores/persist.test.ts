import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSettings, saveSettings } from './persist';
import { DEFAULT_SETTINGS } from './settings';

const KEY = 'margin.settings';

/** Minimal in-memory Storage; Node 22+ shadows jsdom's localStorage with an unusable stub. */
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (k: string) => data.get(k) ?? null,
    key: (i: number) => [...data.keys()][i] ?? null,
    removeItem: (k: string) => { data.delete(k); },
    setItem: (k: string, v: string) => { data.set(k, String(v)); },
  };
}
const tauriStore = { get: vi.fn(), set: vi.fn(), save: vi.fn() };

vi.mock('@tauri-apps/plugin-store', () => ({ load: vi.fn(async () => tauriStore) }));

describe('persist (browser)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('round-trips settings through localStorage', async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, fontSize: 19 });
    const loaded = await loadSettings();
    expect(loaded.fontSize).toBe(19);
  });

  it('returns an empty object when nothing is stored or the JSON is corrupt', async () => {
    expect(await loadSettings()).toEqual({});
    localStorage.setItem(KEY, '{not json');
    expect(await loadSettings()).toEqual({});
  });
});

describe('persist (tauri)', () => {
  beforeEach(() => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    tauriStore.get.mockReset();
    tauriStore.set.mockReset();
    tauriStore.save.mockReset();
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  it('writes through the plugin store and saves', async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, spell: true });
    expect(tauriStore.set).toHaveBeenCalledWith('settings', expect.objectContaining({ spell: true }));
    expect(tauriStore.save).toHaveBeenCalled();
  });

  it('reads from the plugin store and never throws', async () => {
    tauriStore.get.mockResolvedValueOnce({ fontSize: 14 });
    expect(await loadSettings()).toEqual({ fontSize: 14 });
    tauriStore.get.mockRejectedValueOnce(new Error('boom'));
    expect(await loadSettings()).toEqual({});
  });
});
