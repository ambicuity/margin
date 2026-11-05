import { describe, it, expect, afterEach } from 'vitest';
import { getBackend, setBackendForTests } from './index';
import { createMockBackend } from './mock';

describe('getBackend', () => {
  afterEach(() => setBackendForTests(null));

  it('returns a mock seeded with the welcome library outside Tauri', async () => {
    const b = getBackend();
    expect(getBackend()).toBe(b);
    const tree = await b.listTree();
    expect(tree.some((n) => n.id === 'Welcome.md')).toBe(true);
    expect(tree.some((n) => n.id === 'Alice in Wonderland' && n.kind === 'folder')).toBe(true);
    expect(await b.readFile('Desktop/Ideas.txt')).toMatch(/^Ideas\n/);
  });

  it('setBackendForTests overrides the singleton', () => {
    const custom = createMockBackend({ 'x.md': 'x' });
    setBackendForTests(custom);
    expect(getBackend()).toBe(custom);
  });
});
