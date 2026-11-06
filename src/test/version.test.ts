// One version everywhere: the app bundle (tauri.conf.json), the Rust crate and
// the frontend package must agree, and the changelog must describe it.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const read = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8');

describe('version', () => {
  const pkg = JSON.parse(read('package.json')).version as string;

  it('is the same in package.json, Cargo.toml and tauri.conf.json', () => {
    const cargo = read('src-tauri/Cargo.toml').match(/^version = "([^"]+)"/m)?.[1];
    const tauri = JSON.parse(read('src-tauri/tauri.conf.json')).version as string;
    expect({ cargo, tauri }).toEqual({ cargo: pkg, tauri: pkg });
  });

  it('has a changelog entry as the newest release', () => {
    // The newest released version; an [Unreleased] section above it is allowed.
    const newest = read('CHANGELOG.md').match(/^## \[(\d+\.\d+\.\d+)\]/m)?.[1];
    expect(newest).toBe(pkg);
  });
});
