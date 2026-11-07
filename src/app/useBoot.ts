// Loads settings, the library and the text index once at startup.

import { useEffect, useState } from 'react';
import { bindTextIndexToEditor, useTextIndex } from '../features/library/textIndex';
import { focusEditorWhenReady } from '../features/palette/goToWhenReady';
import { useLibrary } from '../stores/library';
import { useSettings } from '../stores/settings';
import { useLock } from '../stores/lock';

export type BootState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string };

export async function boot(): Promise<void> {
  await useSettings.getState().hydrate();
  // Before any document is read or shown.
  await useLock.getState().start(useSettings.getState().appLock);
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
        // Open ready to type, like a document window.
        focusEditorWhenReady();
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
