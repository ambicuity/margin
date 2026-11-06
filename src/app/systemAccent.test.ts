import { afterEach, describe, expect, it } from 'vitest';
import { accentFromSrgb, applySystemAccent, MAX_ACCENT_CHROMA } from './systemAccent';

describe('system accent', () => {
  afterEach(() => applySystemAccent(null));

  it('keeps the hue of the system colour and caps its chroma', () => {
    const blue = accentFromSrgb([0, 0.48, 1]);
    expect(blue.h).toBeGreaterThan(240);
    expect(blue.h).toBeLessThan(270);
    expect(blue.c).toBe(MAX_ACCENT_CHROMA);
  });

  it('graphite stays grey', () => {
    expect(accentFromSrgb([0.55, 0.55, 0.56]).c).toBeLessThan(0.02);
  });

  it('applies hue and chroma as variables, and clears them for Multicolor', () => {
    const root = document.documentElement;
    applySystemAccent({ h: 250.5, c: 0.12 });
    expect(root.dataset.systemAccent).toBe('true');
    expect(root.style.getPropertyValue('--sys-accent-h')).toBe('250.5');
    expect(root.style.getPropertyValue('--sys-accent-c')).toBe('0.12');
    applySystemAccent(null);
    expect(root.dataset.systemAccent).toBeUndefined();
    expect(root.style.getPropertyValue('--sys-accent-h')).toBe('');
  });
});
