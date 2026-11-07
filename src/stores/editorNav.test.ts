import { beforeEach, describe, expect, it } from 'vitest';
import { setupWelcomeLibrary } from '../features/document/testSetup';
import { useEditor } from './editor';

describe('opening documents quickly one after another', () => {
  let backend: Awaited<ReturnType<typeof setupWelcomeLibrary>>;
  beforeEach(async () => {
    backend = await setupWelcomeLibrary();
  });

  it('the last one asked for is the one shown, even when an earlier one reads slower', async () => {
    const read = backend.readStamped.bind(backend);
    backend.readStamped = async (id: string) => {
      if (id === 'Research/Earth.md') await new Promise((r) => setTimeout(r, 30));
      return read(id);
    };
    const slow = useEditor.getState().open('Research/Earth.md');
    const fast = useEditor.getState().open('Content blocks.md');
    await Promise.all([slow, fast]);
    expect(useEditor.getState().activeId).toBe('Content blocks.md');
  });
});
