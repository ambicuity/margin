// When Margin comes back to the front, pick up what changed in Finder or other
// apps: new, renamed or deleted files, and outside edits to the open document.

import { useEffect } from 'react';
import { useTextIndex } from '../features/library/textIndex';
import { useEditor } from '../stores/editor';
import { useLibrary } from '../stores/library';
import { useLock } from '../stores/lock';

export async function revalidateLibrary(): Promise<void> {
  // Locked: the app refuses file access; unlocking revalidates (stores/lock.ts).
  if (!useLibrary.getState().loaded || useLock.getState().locked) return;
  await useLibrary.getState().refresh();
  const { activeId } = useEditor.getState();
  if (activeId !== null) await useEditor.getState().revalidate(activeId);
  await useTextIndex.getState().loadAll(useLibrary.getState().nodes);
}

export function useRevalidateOnFocus(): void {
  useEffect(() => {
    const run = (): void => {
      revalidateLibrary().catch((error: unknown) => console.warn('Could not refresh the library', error));
    };
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') run();
    };
    window.addEventListener('focus', run);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', run);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
}
