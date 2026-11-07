import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../../lib/backend';
import type { MockBackend } from '../../lib/backend/mock';
import { initialEditorState, useEditor } from '../../stores/editor';
import { initialLibraryState, useLibrary } from '../../stores/library';
import { changeLibraryRoot } from './libraryRoot';
import { useAuthors } from '../../stores/authors';

const WELCOME = 'Welcome.md';
let backend: MockBackend;

describe('changeLibraryRoot', () => {
  beforeEach(async () => {
    backend = createMockBackend(WELCOME_LIBRARY);
    setBackendForTests(backend);
    useLibrary.setState({ ...initialLibraryState });
    useEditor.setState({ ...initialEditorState });
    await useLibrary.getState().load();
    backend.pickFolder = async () => '/elsewhere';
    backend.setRoot = vi.fn(async (p: string) => p);
  });

  afterEach(() => setBackendForTests(null));

  it('saves unsaved edits before switching', async () => {
    useEditor.getState().setText(WELCOME, 'saved before switch');
    await changeLibraryRoot();
    expect(backend.files.get(WELCOME)).toBe('saved before switch');
    expect(backend.setRoot).toHaveBeenCalledWith('/elsewhere');
  });

  it('keeps the current library and the unsaved text when saving fails', async () => {
    useEditor.getState().setText(WELCOME, 'must not be lost');
    backend.writeFile = () => Promise.reject(new Error('disk full'));
    await changeLibraryRoot();
    expect(backend.setRoot).not.toHaveBeenCalled();
    expect(useEditor.getState().texts[WELCOME]).toBe('must not be lost');
    expect(useEditor.getState().dirty).toContain(WELCOME);
  });

  it('saves the authorship marks before switching, and stays when they can’t be saved', async () => {
    const written: string[] = [];
    backend.writeAuthors = async (id: string) => { written.push(id); };
    useAuthors.getState().changed(WELCOME, [{ from: 0, to: 4, author: 'ai' }]);
    await changeLibraryRoot();
    expect(written).toEqual([WELCOME]);

    (backend.setRoot as ReturnType<typeof vi.fn>).mockClear();
    useAuthors.getState().changed(WELCOME, [{ from: 0, to: 4, author: 'ai' }]);
    backend.writeAuthors = () => Promise.reject(new Error('disk full'));
    await changeLibraryRoot();
    expect(backend.setRoot).not.toHaveBeenCalled();
  });
});

