// Text on Liquid Glass stays legible (WCAG AA), in light and dark, with and without
// Reduce Transparency. Glass is translucent, so each fill is composited over what it
// floats on: the app's grounds, and a ground with blurred text under it (the blur
// averages text into its background; 20% ink is a generous worst case).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');

type RGBA = [number, number, number, number];

/** The declarations of the first block whose selector is exactly `selector`. */
function block(selector: string): Record<string, string> {
  const start = CSS.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no ${selector} block`);
  const body = CSS.slice(CSS.indexOf('{', start) + 1, CSS.indexOf('}', start));
  const vars: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) vars[m[1]!] = m[2]!.trim();
  return vars;
}

function oklchToRgb(l: number, c: number, hDeg: number): [number, number, number] {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  const enc = (x: number): number => {
    const v = Math.min(1, Math.max(0, x));
    return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  };
  return [enc(lin[0]!), enc(lin[1]!), enc(lin[2]!)];
}

function parse(color: string): RGBA {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1];
  }
  const rgba = /^rgba?\(([^)]+)\)$/.exec(color);
  if (rgba) {
    const [r, g, b, a = '1'] = rgba[1]!.split(',').map((x) => x.trim());
    return [Number(r), Number(g), Number(b), Number(a)];
  }
  const ok = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(color);
  if (ok) return [...oklchToRgb(Number(ok[1]), Number(ok[2]), Number(ok[3])), 1];
  throw new Error(`can't read colour ${color}`);
}

const over = (top: RGBA, under: RGBA): RGBA => {
  const a = top[3];
  return [top[0] * a + under[0] * (1 - a), top[1] * a + under[1] * (1 - a), top[2] * a + under[2] * (1 - a), 1];
};

const mix = (x: RGBA, y: RGBA, t: number): RGBA => [x[0] * (1 - t) + y[0] * t, x[1] * (1 - t) + y[1] * t, x[2] * (1 - t) + y[2] * t, 1];

function luminance([r, g, b]: RGBA): number {
  const lin = (v: number): number => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(x: RGBA, y: RGBA): number {
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (hi! + 0.05) / (lo! + 0.05);
}

const THEMES = ['dark', 'light'] as const;

function tokens(theme: (typeof THEMES)[number], reduceTransparency: boolean): Record<string, string> {
  const base = block(`:root[data-theme="${theme}"]`);
  return reduceTransparency ? { ...base, ...block(`:root[data-reduce-transparency][data-theme="${theme}"]`) } : base;
}

describe('text on Liquid Glass is legible (WCAG AA)', () => {
  for (const theme of THEMES) {
    for (const reduce of [false, true]) {
      const name = `${theme}${reduce ? ', Reduce Transparency' : ''}`;
      const v = tokens(theme, reduce);
      const ink = parse(v.ink!);
      const muted = parse(v.muted!);
      const grounds = [parse(v.bg!), parse(v.list!)];
      const withText = grounds.map((g) => mix(g, ink, 0.2));

      it(`${name}: menus, palette and assistant (panel glass) — text 4.5:1, secondary text 4.5:1`, () => {
        for (const ground of [...grounds, ...withText]) {
          const panel = over(parse(v['lg-panel-fill']!), ground);
          expect(contrast(ink, panel)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(muted, panel)).toBeGreaterThanOrEqual(4.5);
        }
      });

      it(`${name}: glass buttons — symbols 3:1 (WCAG non-text)`, () => {
        for (const ground of [...grounds, ...withText]) {
          const control = over(parse(v['lg-fill']!), ground);
          expect(contrast(ink, control)).toBeGreaterThanOrEqual(3);
        }
      });

      it(`${name}: the tinted action (Preview, Done) — its label 4.5:1 on the accent`, () => {
        const accent = parse(v.accent!);
        expect(contrast(parse(v['on-accent']!), accent)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
