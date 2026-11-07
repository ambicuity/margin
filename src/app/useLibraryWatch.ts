// Live library watching (roadmap #4): src-tauri/src/watch.rs reports files that
// other apps changed; this applies them while Margin is in front. The open
// document is reloaded only if it has no unsaved edits (see revalidate in
// stores/editorSave.ts); otherwise the next save keeps both versions.

import { listen } from '@tauri-apps/api/event';
import { useEffect } from 'react';
import { getBackend } from '../lib/backend';
import { useTextIndex } from '../features/library/textIndex';
import { useLibrary } from '../stores/library';
import { whenUnlocked } from '../stores/lock';
import { revalidateLibrary } from './useRevalidateOnFocus';

const EVENT = 'library:changed';

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** Runs `task` one at a time; calls during a run fold into a single extra run. */
export function createCoalescer(task: () => Promise<void>): () => void {
  let isRunning = false;
  let isPending = false;
  const run = (): void => {
    if (isRunning) {
      isPending = true;
      return;
    }
    isRunning = true;
    task()
      .catch((error: unknown) => console.warn('Could not apply outside changes', error))
      .finally(() => {
        isRunning = false;
        if (isPending) {
          isPending = false;
          run();
        }
      });
  };
  return run;
}

/** Refreshes the list and open document, then re-reads changed files into the search index. */
export async function applyOutsideChanges(paths: readonly string[]): Promise<void> {
  // Changes made while locked wait for the unlock (file access is refused meanwhile).
  await whenUnlocked();
  await revalidateLibrary();
  const files = new Set(useLibrary.getState().nodes.filter((n) => n.kind === 'file').map((n) => n.id));
  const backend = getBackend();
  await Promise.all(paths.filter((p) => files.has(p)).map(async (id) => {
    useTextIndex.getState().setText(id, await backend.readFile(id));
  }));
}

export function useLibraryWatch(): void {
  useEffect(() => {
    if (!isTauri()) return undefined;
    const changed = new Set<string>();
    const run = createCoalescer(async () => {
      const paths = [...changed];
      changed.clear();
      await applyOutsideChanges(paths);
    });
    const pending = listen<string[]>(EVENT, (event) => {
      if (!Array.isArray(event.payload)) return;
      event.payload.filter((p) => typeof p === 'string').forEach((p) => changed.add(p));
      run();
    });
    return () => void pending.then((unlisten) => unlisten());
  }, []);
}
