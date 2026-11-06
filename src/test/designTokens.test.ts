// Guards the design system (docs/design/foundations.md): feature CSS uses
// tokens, never literal colours, radii, pixel font sizes or durations.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(__dirname, '..');
// tokens.css defines the values; fonts.css declares faces; print.css is a separate medium.
const EXEMPT = new Set(['styles/tokens.css', 'assets/fonts/fonts.css', 'features/export/print.css']);

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

const RULES: ReadonlyArray<readonly [string, RegExp]> = [
  ['colour literal', /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/],
  ['pixel font size', /font-size:\s*[\d.]+px/],
  ['radius literal', /border-radius:[^;]*\b[1-9][\d.]*px/],
  ['material literal', /backdrop-filter:\s*blur\(/],
  ['duration literal', /\b(?:transition|animation)[^;]*\b\d*\.?\d+m?s\b/],
];

function violations(): string[] {
  return cssFiles(SRC)
    .map((path) => [relative(SRC, path), readFileSync(path, 'utf8')] as const)
    .filter(([name]) => !EXEMPT.has(name))
    .flatMap(([name, text]) =>
      text.split('\n').flatMap((line, i) =>
        RULES.filter(([, re]) => re.test(line)).map(([rule]) => `${name}:${i + 1} ${rule}: ${line.trim()}`),
      ),
    );
}

describe('design tokens', () => {
  it('feature CSS uses tokens for colour, type size, radius and motion', () => {
    expect(violations()).toEqual([]);
  });

  it('tokens.css honours Increase Contrast and Reduce Transparency', () => {
    const tokens = readFileSync(resolve(SRC, 'styles/tokens.css'), 'utf8');
    expect(tokens).toMatch(/@media \(prefers-contrast: more\)/);
    expect(tokens).toMatch(/@media \(prefers-reduced-transparency: reduce\)/);
  });

  it('global.css applies Reduce Motion once for the whole app', () => {
    const global = readFileSync(resolve(SRC, 'styles/global.css'), 'utf8');
    expect(global).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });
});
