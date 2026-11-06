import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../lib/backend';
import type { MockBackend } from '../lib/backend/mock';
import { initialEditorState, useEditor } from '../stores/editor';
import { initialLibraryState, useLibrary } from '../stores/library';
import { revalidateLibrary } from './useRevalidateOnFocus';

let backend: MockBackend;

describe('revalidateLibrary', () => {
  beforeEach(async () => {
    backend = createMockBackend(WELCOME_LIBRARY);
    setBackendForTests(backend);
    useLibrary.setState({ ...initialLibraryState });
    useEditor.setState({ ...initialEditorState });
    await useLibrary.getState().load();
  });

  afterEach(() => setBackendForTests(null));

  it('shows files added outside Margin and reloads the open document', async () => {
    const active = useEditor.getState().activeId!;
    backend.files.set('From Finder.md', 'dropped in');
    backend.files.set(active, 'changed by another app');
    await revalidateLibrary();
    expect(useLibrary.getState().nodes.some((n) => n.id === 'From Finder.md')).toBe(true);
    expect(useEditor.getState().texts[active]).toBe('changed by another app');
  });
});
