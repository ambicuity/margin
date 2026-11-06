// Shared Vitest setup for the sidebar and library component tests: a fresh
// mock backend seeded with the welcome library, every store reset, the tree
// loaded and every file's text indexed.

import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../../lib/backend';
import type { MockBackend } from '../../lib/backend/mock';
import { initialEditorState, useEditor } from '../../stores/editor';
import { initialLibraryState, useLibrary } from '../../stores/library';
import { DEFAULT_SETTINGS, useSettings } from '../../stores/settings';
import { initialViewState, useView } from '../../stores/view';
import { useTextIndex } from './textIndex';

export async function setupLibraryStores(): Promise<MockBackend> {
  const backend = createMockBackend(WELCOME_LIBRARY);
  setBackendForTests(backend);
  useLibrary.setState({ ...initialLibraryState });
  useEditor.setState({ ...initialEditorState });
  useView.setState({ ...initialViewState });
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useTextIndex.setState({ texts: {}, loading: false });
  await useLibrary.getState().load();
  await useTextIndex.getState().loadAll(useLibrary.getState().nodes);
  return backend;
}

export function teardownLibraryStores(): void {
  setBackendForTests(null);
}

/** A minimal DataTransfer stand-in for jsdom, which has none. */
export function fakeDataTransfer(payload = ''): DataTransfer {
  const data = new Map<string, string>([['text/plain', payload]]);
  return {
    effectAllowed: 'uninitialized',
    dropEffect: 'none',
    types: [...data.keys()],
    files: [] as unknown as FileList,
    setData: (type: string, value: string) => { data.set(type, value); },
    getData: (type: string) => data.get(type) ?? '',
  } as unknown as DataTransfer;
}
