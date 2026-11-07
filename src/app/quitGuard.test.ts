import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../lib/backend';
import type { MockBackend } from '../lib/backend/mock';
import { initialEditorState, useEditor } from '../stores/editor';
import { initialLibraryState, useLibrary } from '../stores/library';
import { confirmQuit } from './quitGuard';
import { useAuthors } from '../stores/authors';

const WELCOME = 'Welcome.md';
let backend: MockBackend;

describe('confirmQuit', () => {
  beforeEach(async () => {
    backend = createMockBackend(WELCOME_LIBRARY);
    setBackendForTests(backend);
    useLibrary.setState({ ...initialLibraryState });
    useEditor.setState({ ...initialEditorState });
    await useLibrary.getState().load();
  });

  afterEach(() => setBackendForTests(null));

  it('writes an edit typed just before quitting, without asking', async () => {
    useEditor.getState().setText(WELCOME, 'last words');
    const ask = vi.fn();
    await expect(confirmQuit(ask)).resolves.toBe(true);
    expect(backend.files.get(WELCOME)).toBe('last words');
    expect(ask).not.toHaveBeenCalled();
  });

  it('asks before quitting when a save fails, and respects the answer', async () => {
    useEditor.getState().setText(WELCOME, 'unsaved');
    backend.writeFile = () => Promise.reject(new Error('disk full'));
    const ask = vi.fn().mockResolvedValue(false);
    await expect(confirmQuit(ask)).resolves.toBe(false);
    expect(ask).toHaveBeenCalledOnce();
  });

  it('asks too when the authorship marks couldn’t be saved', async () => {
    useAuthors.getState().changed(WELCOME, [{ from: 0, to: 4, author: 'ai' }]);
    backend.writeAuthors = () => Promise.reject(new Error('disk full'));
    const ask = vi.fn().mockResolvedValue(false);
    await expect(confirmQuit(ask)).resolves.toBe(false);
    expect(ask).toHaveBeenCalledOnce();
  });
});

