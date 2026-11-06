import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../lib/backend';
import type { MockBackend } from '../lib/backend/mock';
import { authorsFileFor } from '../lib/authors/spans';
import { resetAuthors, useAuthors } from './authors';
import { initialEditorState, useEditor } from './editor';

const ID = 'Welcome.md';
let backend: MockBackend;

describe('useAuthors', () => {
  beforeEach(async () => {
    backend = createMockBackend(WELCOME_LIBRARY);
    setBackendForTests(backend);
    resetAuthors();
    useEditor.setState({ ...initialEditorState });
    await useEditor.getState().open(ID);
  });
  afterEach(() => setBackendForTests(null));

  it('saves changed marks with a hash of the text, and loads them back', async () => {
    useAuthors.getState().changed(ID, [{ from: 0, to: 9, author: 'ai' }]);
    await useAuthors.getState().flush();
    resetAuthors();
    await useAuthors.getState().load(ID);
    expect(useAuthors.getState().loaded[ID]?.spans).toEqual([{ from: 0, to: 9, author: 'ai' }]);
  });

  it('loads no marks when the document changed outside Margin', async () => {
    await backend.writeAuthors(ID, authorsFileFor('some older text', [{ from: 0, to: 4, author: 'reference' }]));
    await useAuthors.getState().load(ID);
    expect(useAuthors.getState().loaded[ID]?.spans).toEqual([]);
  });
});
