// Loads settings, the library and the text index once at startup.

import { useEffect, useState } from 'react';
import { bindTextIndexToEditor, useTextIndex } from '../features/library/textIndex';
import { useLibrary } from '../stores/library';
import { useSettings } from '../stores/settings';

export type BootState = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string };

export async function boot(): Promise<void> {
  await useSettings.getState().hydrate();
  await useLibrary.getState().load();
  await useTextIndex.getState().loadAll(useLibrary.getState().nodes);
}

export function useBoot(): BootState {
  const [state, setState] = useState<BootState>({ status: 'loading' });

  useEffect(() => {
    const unbind = bindTextIndexToEditor();
    let isLive = true;
    boot()
      .then(() => isLive && setState({ status: 'ready' }))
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
