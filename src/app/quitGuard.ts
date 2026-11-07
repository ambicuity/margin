// Saves pending edits before the app quits or its window closes. The native
// Quit item (⌘Q) emits `menu:quit`; we save, then ask Rust to exit.

import { useEffect } from 'react';
import { t } from '../i18n';
import { useEditor } from '../stores/editor';
import { useLibrary } from '../stores/library';
import { useAuthors } from '../stores/authors';

export const QUIT_EVENT = 'menu:quit';
const UNSAVED_PROMPT = t('Some changes couldn’t be saved. Quit anyway?');

/** Saves every document and the library metadata; false if a document failed to save. */
export async function saveEverything(): Promise<boolean> {
  const isSaved = await useEditor.getState().flushAll();
  const marksSaved = await useAuthors.getState().flush();
  if (useLibrary.getState().loaded) {
    await useLibrary.getState().saveMeta().catch((error: unknown) => {
      console.warn('Could not save library metadata on quit', error);
    });
  }
  return isSaved && marksSaved;
}

/** True when it is safe to quit: everything saved, or the user accepted the loss. */
export async function confirmQuit(ask: (message: string) => Promise<boolean>): Promise<boolean> {
  if (await saveEverything()) return true;
  return ask(UNSAVED_PROMPT);
}

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

async function installQuitGuard(): Promise<() => void> {
  const [{ invoke }, { listen }, { getCurrentWindow }, dialog] = await Promise.all([
    import('@tauri-apps/api/core'),
    import('@tauri-apps/api/event'),
    import('@tauri-apps/api/window'),
    import('@tauri-apps/plugin-dialog'),
  ]);
  const ask = (message: string) => dialog.ask(message, { title: 'Margin', kind: 'warning' });
  const unlistenQuit = await listen(QUIT_EVENT, async () => {
    if (await confirmQuit(ask)) await invoke('quit_app');
  });
  const unlistenClose = await getCurrentWindow().onCloseRequested(async (event) => {
    if (!(await confirmQuit(ask))) event.preventDefault();
  });
  return () => {
    unlistenQuit();
    unlistenClose();
  };
}

export function useQuitGuard(): void {
  useEffect(() => {
    if (!isTauri()) return undefined;
    const pending = installQuitGuard();
    pending.catch((error: unknown) => console.error('Could not install the quit guard', error));
    return () => {
      pending.then((dispose) => dispose()).catch(() => undefined);
    };
  }, []);
}
