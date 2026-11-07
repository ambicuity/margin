import { afterEach, describe, expect, it } from 'vitest';
import { setBackendForTests } from '../lib/backend';
import { useTextIndex } from '../features/library/textIndex';
import { useEditor } from '../stores/editor';
import { useLibrary } from '../stores/library';
import { useLock } from '../stores/lock';
import { loadLibrary, resetStores } from '../test/stores';
import { applyOutsideChanges, createCoalescer } from './useLibraryWatch';

describe('createCoalescer', () => {
  it('runs one task at a time and folds a burst into one more run', async () => {
    let runs = 0;
    let release: () => void = () => undefined;
    const run = createCoalescer(() => {
      runs += 1;
      return new Promise<void>((resolve) => { release = resolve; });
    });
    run(); run(); run();
    expect(runs).toBe(1);
    release();
    await Promise.resolve(); await Promise.resolve();
    expect(runs).toBe(2);
    release();
    await Promise.resolve(); await Promise.resolve();
    expect(runs).toBe(2);
  });
});

describe('applyOutsideChanges', () => {
  afterEach(() => setBackendForTests(null));

  it('adds new files, reloads the clean open document and refreshes changed text', async () => {
    const backend = resetStores();
    await loadLibrary('Welcome.md');
    await useTextIndex.getState().loadAll(useLibrary.getState().nodes);
    await backend.writeFile('From git.md', 'pulled in', null);
    backend.files.set('Welcome.md', 'edited in another app');
    backend.files.set('Research/Earth.md', 'new findings');

    await applyOutsideChanges(['From git.md', 'Welcome.md', 'Research/Earth.md']);

    expect(useLibrary.getState().nodes.some((n) => n.id === 'From git.md')).toBe(true);
    expect(useEditor.getState().texts['Welcome.md']).toBe('edited in another app');
    expect(useTextIndex.getState().texts['Research/Earth.md']).toBe('new findings');
    expect(useTextIndex.getState().texts['From git.md']).toBe('pulled in');
  });

  it('waits while Margin is locked and applies the changes after unlocking', async () => {
    const backend = resetStores();
    await loadLibrary('Welcome.md');
    await backend.writeFile('While locked.md', 'x', null);
    useLock.setState({ locked: true });
    let done = false;
    const applying = applyOutsideChanges(['While locked.md']).then(() => { done = true; });
    await new Promise((r) => setTimeout(r, 10));
    expect(done).toBe(false);
    useLock.setState({ locked: false });
    await applying;
    expect(useLibrary.getState().nodes.some((n) => n.id === 'While locked.md')).toBe(true);
  });
});
