import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkIds } from './useCommandSync';

/** The native menu (Rust) and the commands (TypeScript) must agree on which items carry a ✓. */
function rustCheckIds(): string[] {
  const source = readFileSync(resolve(__dirname, '../../../src-tauri/src/menu.rs'), 'utf8');
  const block = /const CHECK_IDS: &\[&str\] = &\[([\s\S]*?)\];/.exec(source)?.[1] ?? '';
  return [...block.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
}

describe('menu check items', () => {
  it('every command with a checked state is a check item in the native menu, and vice versa', () => {
    expect([...checkIds()].sort()).toEqual(rustCheckIds().sort());
  });
});
