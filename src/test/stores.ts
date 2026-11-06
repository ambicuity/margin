/** Resets every store and installs a fresh mock backend seeded with the welcome library. */
import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../lib/backend';
import type { MockBackend } from '../lib/backend/mock';
import { initialEditorState, useEditor } from '../stores/editor';
import { initialLibraryState, useLibrary } from '../stores/library';
import { DEFAULT_SETTINGS, useSettings } from '../stores/settings';
import { initialViewState, useView } from '../stores/view';
import { useTextIndex } from '../features/library/textIndex';
import { setEditorHandle } from '../features/document/editorRef';

export function resetStores(): MockBackend {
  const backend = createMockBackend(WELCOME_LIBRARY);
  setBackendForTests(backend);
  useEditor.setState({ ...initialEditorState });
  useLibrary.setState({ ...initialLibraryState });
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useView.setState({ ...initialViewState });
  useTextIndex.setState({ texts: {}, loading: false });
  setEditorHandle(null);
  return backend;
}

/** Loads the library tree, the text index and opens `id` (default Welcome.md). */
export async function loadLibrary(id = 'Welcome.md'): Promise<void> {
  await useLibrary.getState().load();
  await useTextIndex.getState().loadAll(useLibrary.getState().nodes);
  await useEditor.getState().open(id, { push: false });
}
