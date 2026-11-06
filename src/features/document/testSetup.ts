// Shared fixture for document and preview component tests: a mock backend
// seeded with the welcome library, every store reset, "Welcome.md" open.

import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../../lib/backend';
import type { MockBackend } from '../../lib/backend/mock';
import { initialEditorState, useEditor } from '../../stores/editor';
import { initialLibraryState, useLibrary } from '../../stores/library';
import { DEFAULT_SETTINGS, useSettings } from '../../stores/settings';
import { initialViewState, useView } from '../../stores/view';
import { useTextIndex } from '../library/textIndex';

export const WELCOME_ID = 'Welcome.md';

export async function setupWelcomeLibrary(): Promise<MockBackend> {
  const backend = createMockBackend(WELCOME_LIBRARY);
  setBackendForTests(backend);
  useView.setState({ ...initialViewState });
  useEditor.setState({ ...initialEditorState });
  useLibrary.setState({ ...initialLibraryState });
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useTextIndex.setState({ texts: {}, loading: false });
  await useLibrary.getState().load();
  await useTextIndex.getState().loadAll(useLibrary.getState().nodes);
  await useEditor.getState().open(WELCOME_ID, { push: false });
  return backend;
}
