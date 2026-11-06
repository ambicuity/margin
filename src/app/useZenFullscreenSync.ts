// If the user leaves full screen another way (green button, ⌃⌘F) while in
// distraction free, leave distraction free too, so the panels come back.

import { useEffect } from 'react';
import { setDistractionFree } from '../features/palette/viewCommands';
import { useView } from '../stores/view';

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export function useZenFullscreenSync(): void {
  useEffect(() => {
    if (!isTauri()) return undefined;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void import('@tauri-apps/api/window').then(async ({ getCurrentWindow }) => {
      const win = getCurrentWindow();
      const stop = await win.onResized(async () => {
        if (!useView.getState().zen) return;
        if (!(await win.isFullscreen())) void setDistractionFree(false);
      });
      if (disposed) stop();
      else unlisten = stop;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);
}
