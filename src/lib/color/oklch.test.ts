import { describe, expect, it } from 'vitest';
import { srgbToOklch } from './oklch';

describe('srgbToOklch', () => {
  it('matches reference values for primaries and white', () => {
    const blue = srgbToOklch(0, 0, 1);
    expect(blue.l).toBeCloseTo(0.452, 2);
    expect(blue.c).toBeCloseTo(0.313, 2);
    expect(blue.h).toBeCloseTo(264.05, 0);
    const red = srgbToOklch(1, 0, 0);
    expect(red.l).toBeCloseTo(0.628, 2);
    expect(red.h).toBeCloseTo(29.23, 0);
    const white = srgbToOklch(1, 1, 1);
    expect(white.l).toBeCloseTo(1, 3);
    expect(white.c).toBeLessThan(0.001);
  });

  it('gives graphite (a grey) no chroma', () => {
    expect(srgbToOklch(0.55, 0.55, 0.55).c).toBeLessThan(0.001);
  });
});
