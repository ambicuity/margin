import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain ESM script without types
import { DOC_PATH, REGISTRY_PATH, render } from '../../scripts/shortcuts-doc.mjs';

// docs/ is local-only (git-ignored), so a fresh clone or CI skips these checks.
const GUIDE_DIR = resolve(__dirname, '../../docs/user-guide');

describe.skipIf(!existsSync(GUIDE_DIR))('user guide', () => {
  it('the shortcut reference matches the menus (run: node scripts/shortcuts-doc.mjs)', () => {
    const registry = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8'));
    expect(readFileSync(DOC_PATH, 'utf8')).toBe(render(registry));
  });

  it('every link between guide pages points to a page that exists', () => {
    const dir = GUIDE_DIR;
    const broken = readdirSync(dir).filter((f) => f.endsWith('.md')).flatMap((page) =>
      [...readFileSync(resolve(dir, page), 'utf8').matchAll(/\]\(((?:\.\.\/)?[\w/-]+\.md)(#[^)]*)?\)/g)]
        .map((m) => m[1]!)
        .filter((target) => !existsSync(resolve(dir, target)))
        .map((target) => `${page} → ${target}`));
    expect(broken).toEqual([]);
  });
});
