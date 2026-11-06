import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyReduceTransparency, readReduceTransparency } from './useDisplayOptions';

function stubMatchMedia(matches: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-transparency: reduce)' && matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

describe('display options', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete document.documentElement.dataset.reduceTransparency;
  });

  it('sets and clears data-reduce-transparency on <html>', () => {
    applyReduceTransparency(true);
    expect(document.documentElement.dataset.reduceTransparency).toBe('true');
    applyReduceTransparency(false);
    expect(document.documentElement.dataset.reduceTransparency).toBeUndefined();
  });

  it('outside the app, reads the browser media query', async () => {
    stubMatchMedia(true);
    expect(await readReduceTransparency()).toBe(true);
    stubMatchMedia(false);
    expect(await readReduceTransparency()).toBe(false);
  });
});
