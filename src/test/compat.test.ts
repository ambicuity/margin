// Margin supports macOS 13, whose original web engine is Safari 16.0.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = resolve(__dirname, '..');
const sources = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return sources(p);
  return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
});

describe('macOS 13 compatibility', () => {
  it('no regular expression lookbehind (needs Safari 16.4)', () => {
    const found = sources(SRC).flatMap((p) => readFileSync(p, 'utf8').split('\n')
      .flatMap((line, i) => (/\(\?<[!=]/.test(line) ? [`${relative(SRC, p)}:${i + 1}`] : [])));
    expect(found).toEqual([]);
  });
});
