import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, isDarkAppearance, sanitizeSettings, useSettings } from './settings';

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

describe('useSettings', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', memoryStorage());
    useSettings.setState({ ...DEFAULT_SETTINGS });
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.unstubAllGlobals();
  });

  it('has the prototype defaults', () => {
    const s = useSettings.getState();
    expect(s.appearance).toBe('system');
    expect(s.editorFont).toBe('IBM Plex Mono');
    expect(s.fontSize).toBe(17);
    expect(s.lineChars).toBe(66);
    expect(s.template).toBe('modern');
    expect(s.sort).toBe('modified');
    expect(s.typewriter).toBe(false);
    expect(s.smartQuotes).toBe(true);
    // Spelling and grammar are on from the start (macOS's checker, textCheck.ts), as in Mac writing apps.
    expect(s.spell).toBe(true);
    expect(s.grammar).toBe(true);
    expect(s.styleCheck).toBe(false);
    expect(s.syntaxOn).toBe(false);
    expect(s.focusOn).toBe(false);
    expect(s.hiddenAuthors).toEqual(['ai', 'reference']);
  });

  it('migrates the old single-choice syntax setting', async () => {
    localStorage.setItem(KEY, JSON.stringify({ syntax: 'noun' }));
    await useSettings.getState().hydrate();
    expect(useSettings.getState().syntaxOn).toBe(true);
    expect(useSettings.getState().syntaxKinds).toEqual(['noun']);
  });

  it('bump clamps the font size at 28 and 12', () => {
    const s = useSettings.getState();
    s.bump(20);
    expect(useSettings.getState().fontSize).toBe(28);
    s.bump(1);
    expect(useSettings.getState().fontSize).toBe(28);
    s.bump(-30);
    expect(useSettings.getState().fontSize).toBe(12);
    s.bump(-1);
    expect(useSettings.getState().fontSize).toBe(12);
  });

  it('resetFontSize returns to 17', () => {
    useSettings.getState().bump(3);
    useSettings.getState().resetFontSize();
    expect(useSettings.getState().fontSize).toBe(17);
  });

  it('set persists to localStorage after a 300 ms debounce', async () => {
    useSettings.getState().set({ typewriter: true });
    useSettings.getState().set({ lineChars: 80 });
    expect(localStorage.getItem(KEY)).toBeNull();
    await vi.advanceTimersByTimeAsync(300);
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    expect(stored.typewriter).toBe(true);
    expect(stored.lineChars).toBe(80);
  });

  it('hydrate applies persisted values and ignores invalid ones', async () => {
    localStorage.setItem(KEY, JSON.stringify({ fontSize: 21, appearance: 'purple', lineChars: 56, bogus: 1 }));
    await useSettings.getState().hydrate();
    const s = useSettings.getState();
    expect(s.fontSize).toBe(21);
    expect(s.lineChars).toBe(56);
    expect(s.appearance).toBe('system');
    expect('bogus' in s).toBe(false);
  });
});

describe('isDarkAppearance', () => {
  const original = window.matchMedia;

  afterEach(() => {
    window.matchMedia = original;
  });

  it('returns true for dark and false for light', () => {
    expect(isDarkAppearance('dark')).toBe(true);
    expect(isDarkAppearance('light')).toBe(false);
  });

  it('honours matchMedia for system', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    expect(isDarkAppearance('system')).toBe(true);
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    expect(isDarkAppearance('system')).toBe(false);
  });

  it('falls back to false when matchMedia is undefined', () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
    expect(isDarkAppearance('system')).toBe(false);
  });

  it('accepts a custom template by name, but nothing that could leave the templates folder', () => {
    expect(sanitizeSettings({ template: 'custom:My Look' } as never)).toEqual({ template: 'custom:My Look' });
    expect(sanitizeSettings({ template: 'classic' })).toEqual({ template: 'classic' });
    for (const bad of ['custom:', 'custom:../etc', 'custom:a/b', 'custom:.hidden', 'fancy']) {
      expect(sanitizeSettings({ template: bad } as never)).toEqual({});
    }
  });

  it('Language defaults to Automatic and accepts the supported languages only', () => {
    expect(DEFAULT_SETTINGS.language).toBe('auto');
    expect(sanitizeSettings({ language: 'de' } as never)).toEqual({ language: 'de' });
    expect(sanitizeSettings({ language: 'ru' } as never)).toEqual({});
  });
});

describe('AI settings', () => {
  beforeEach(() => useSettings.setState({ ...DEFAULT_SETTINGS }));

  it('accepts known services, https or local URLs and model names; rejects the rest', () => {
    const set = useSettings.getState().set;
    set({ aiProvider: 'anthropic', aiModel: 'claude-opus-5-5', aiBaseUrl: 'https://llm.example.com/v1' });
    expect(useSettings.getState()).toMatchObject({ aiProvider: 'anthropic', aiModel: 'claude-opus-5-5', aiBaseUrl: 'https://llm.example.com/v1' });
    set({ aiBaseUrl: 'http://localhost:11434/v1' });
    expect(useSettings.getState().aiBaseUrl).toBe('http://localhost:11434/v1');
    set({ aiProvider: 'skynet' as never, aiBaseUrl: 'http://evil.example/v1', aiModel: 'two words' });
    expect(useSettings.getState()).toMatchObject({ aiProvider: 'anthropic', aiBaseUrl: 'http://localhost:11434/v1', aiModel: 'claude-opus-5-5' });
    set({ aiBaseUrl: 'https://user@evil.example' });
    expect(useSettings.getState().aiBaseUrl).toBe('http://localhost:11434/v1');
  });
});
