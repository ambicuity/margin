// The window is titled after the open document, like any Mac document app. The
// title bar hides it, but the Window menu, Mission Control and the print panel
// (the name it gives a PDF) all use it.

import { useEffect } from 'react';
import { getBackend } from '../lib/backend';
import { stripExt } from '../lib/text/names';
import { useEditor } from '../stores/editor';
import { useLock } from '../stores/lock';
import { nameOf } from '../stores/paths';

export const APP_NAME = 'Margin';

/** The document's name, or just "Margin" with none open or while locked. */
export function windowTitleFor(activeId: string | null, locked = false): string {
  return activeId === null || locked ? APP_NAME : stripExt(nameOf(activeId));
}

export function useWindowTitle(): void {
  const activeId = useEditor((s) => s.activeId);
  const locked = useLock((s) => s.locked);
  useEffect(() => {
    getBackend().setWindowTitle(windowTitleFor(activeId, locked)).catch((error: unknown) => {
      console.warn('Could not set the window title', error);
    });
  }, [activeId, locked]);
}
