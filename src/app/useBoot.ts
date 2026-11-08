// Loads settings, the library and the text index once at startup.

import { useEffect, useState } from 'react';
import { bindTextIndexToEditor, useTextIndex } from '../features/library/textIndex';
import { focusEditorWhenReady } from '../features/palette/goToWhenReady';
import { layoutModeFor } from '../features/shell/stack';
import { useLibrary } from '../stores/library';
import { useSettings } from '../stores/settings';
import { useLock, whenUnlocked } from '../stores/lock';

export type BootState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string };

export async function boot(): Promise<void> {
  await useSettings.getState().hydrate();
  // Before any document is read or shown.
  await useLock.getState().start(useSettings.getState().appLock);
  // Locked at opening: the app refuses to read the library until the owner unlocks.
  await whenUnlocked();
  await useLibrary.getState().load();
  await useTextIndex.getState().loadAll(useLibrary.getState().nodes);
}

export function useBoot(): BootState {
  const [state, setState] = useState<BootState>({ status: 'loading' });

  useEffect(() => {
    const unbind = bindTextIndexToEditor();
    let isLive = true;
    boot()
      .then(() => {
        if (!isLive) return;
        setState({ status: 'ready' });
        // Open ready to type, like a document window — but not on a phone, where
        // focus means the keyboard: iOS apps open without it (Notes, iA Writer).
        if (layoutModeFor(window.innerWidth) === 'columns') focusEditorWhenReady();
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        console.error('Margin failed to start', err);
        if (isLive) setState({ status: 'error', message });
      });
    return () => {
      isLive = false;
      unbind();
    };
  }, []);

  return state;
}
