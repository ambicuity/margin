import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setupWelcomeLibrary } from '../features/document/testSetup';
import { useTextIndex } from '../features/library/textIndex';
import { useEditor } from './editor';
import { useLibrary } from './library';

describe('trash, rename and move keep text safe and searchable', () => {
  let backend: Awaited<ReturnType<typeof setupWelcomeLibrary>>;
  beforeEach(async () => {
    backend = await setupWelcomeLibrary();
    await useTextIndex.getState().loadAll(useLibrary.getState().nodes);
  });
  afterEach(() => vi.restoreAllMocks());

  it('trashing stops when the pending edits could not be saved: nothing is lost', async () => {
    await useEditor.getState().open('Research/Earth.md');
    useEditor.getState().setText('Research/Earth.md', 'Unsaved new words');
    vi.spyOn(useEditor.getState(), 'flushAll').mockResolvedValue(false);
    await useLibrary.getState().trashNode('Research/Earth.md');
    expect(backend.files.has('Research/Earth.md')).toBe(true);
    expect(useEditor.getState().texts['Research/Earth.md']).toBe('Unsaved new words');
    expect(useLibrary.getState().trash).toHaveLength(0);
  });

  it('a renamed or moved document is still found by its text; a trashed one is not', async () => {
    const earthText = useTextIndex.getState().texts['Research/Earth.md'];
    expect(earthText).toBeTruthy();
    await useLibrary.getState().rename('Research/Earth.md', 'Planet');
    expect(useTextIndex.getState().texts['Research/Planet.md']).toBe(earthText);
    expect(useTextIndex.getState().texts['Research/Earth.md']).toBeUndefined();
    await useLibrary.getState().moveNode('Research/Planet.md', '');
    expect(useTextIndex.getState().texts['Planet.md']).toBe(earthText);
    await useLibrary.getState().trashNode('Planet.md');
    expect(useTextIndex.getState().texts['Planet.md']).toBeUndefined();
    await useLibrary.getState().restore(useLibrary.getState().trash[0]!.tid);
    expect(useTextIndex.getState().texts['Planet.md']).toBe(earthText);
  });
});
