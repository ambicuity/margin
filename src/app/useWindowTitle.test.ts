import { describe, expect, it } from 'vitest';
import { windowTitleFor } from './useWindowTitle';

describe('windowTitleFor', () => {
  it('uses the document name without its extension', () => {
    expect(windowTitleFor('Alice in Wonderland/1.2 The white rabbit.md')).toBe('1.2 The white rabbit');
  });

  it('falls back to the app name when nothing is open', () => {
    expect(windowTitleFor(null)).toBe('Margin');
  });
});

describe('while locked', () => {
  it('the window is just “Margin”: no document name in the Window menu or Mission Control', () => {
    expect(windowTitleFor('Diary/Secret plans.md', true)).toBe('Margin');
  });
});

