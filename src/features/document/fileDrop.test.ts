import { beforeEach, describe, expect, it } from 'vitest';
import { useEditor } from '../../stores/editor';
import { useView } from '../../stores/view';
import { importDroppedFiles } from './fileDrop';
import { setupWelcomeLibrary } from './testSetup';

/** What the import reads from a dropped file (jsdom's File has no text()). */
const file = (name: string, text: string) => ({
  name,
  size: text.length,
  type: '',
  text: async () => text,
  arrayBuffer: async () => new TextEncoder().encode(text).buffer,
});

describe('dropping several files', () => {
  let backend: Awaited<ReturnType<typeof setupWelcomeLibrary>>;
  beforeEach(async () => {
    backend = await setupWelcomeLibrary();
    await useEditor.getState().open('Welcome.md');
  });

  it('one bad file doesn’t stop the others; it is named in the message', async () => {
    const files = [file('First.md', '# First'), file('Broken.docx', 'not really a word file'), file('Second.md', '# Second')] as unknown as FileList;
    await importDroppedFiles(files);
    expect(backend.files.has('First.md')).toBe(true);
    expect(backend.files.has('Second.md')).toBe(true);
    expect(useView.getState().toast).toContain('Broken.docx');
  });
});
