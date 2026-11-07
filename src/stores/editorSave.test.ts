import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setupWelcomeLibrary } from '../features/document/testSetup';
import { useEditor } from './editor';

describe('saving one document twice at once', () => {
  let backend: Awaited<ReturnType<typeof setupWelcomeLibrary>>;
  beforeEach(async () => {
    backend = await setupWelcomeLibrary();
    await useEditor.getState().open('Welcome.md');
  });
  afterEach(() => undefined);

  it('an autosave and ⌘S on a slow disk never make a “(conflict)” copy of the writer’s own text', async () => {
    const write = backend.writeFile.bind(backend);
    backend.writeFile = async (...args: Parameters<typeof write>) => {
      await new Promise((r) => setTimeout(r, 20));
      return write(...args);
    };
    useEditor.getState().setText('Welcome.md', 'First edit');
    const autosave = useEditor.getState().save('Welcome.md');
    useEditor.getState().setText('Welcome.md', 'Second edit');
    const commandS = useEditor.getState().saveNow('Welcome.md');
    expect(await Promise.all([autosave, commandS])).toEqual([true, true]);
    expect([...backend.files.keys()].some((k) => k.includes('conflict'))).toBe(false);
    expect(backend.files.get('Welcome.md')).toBe('Second edit');
    expect(useEditor.getState().dirty).not.toContain('Welcome.md');
  });

  it('a save with nothing new to write after the one before it is skipped', async () => {
    let writes = 0;
    const write = backend.writeFile.bind(backend);
    backend.writeFile = async (...args: Parameters<typeof write>) => { writes++; return write(...args); };
    useEditor.getState().setText('Welcome.md', 'Once');
    await Promise.all([useEditor.getState().save('Welcome.md'), useEditor.getState().save('Welcome.md'), useEditor.getState().flushAll()]);
    expect(writes).toBe(1);
  });
});
