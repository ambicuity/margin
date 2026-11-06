// macOS display options the web view cannot see on its own: Reduce
// Transparency, and the accent colour (see systemAccent.ts).
//
// Reduce Transparency: WebKit may not implement `prefers-reduced-transparency`,
// so inside the app the setting is read from AppKit (src-tauri/src/display.rs)
// and mirrored to <html data-reduce-transparency>, which tokens.css keys off.
// It is re-read whenever Margin comes to the front: that is when the setting can
// have changed, since it is changed in System Settings. In a plain browser the
// media query is used instead.

import { invoke } from '@tauri-apps/api/core';
import { useEffect } from 'react';
import { applySystemAccent, readSystemAccent } from './systemAccent';

const QUERY = '(prefers-reduced-transparency: reduce)';

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export async function readReduceTransparency(): Promise<boolean> {
  if (isTauri()) return invoke<boolean>('reduce_transparency');
  return typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches;
}

export function applyReduceTransparency(on: boolean): void {
  const root = document.documentElement;
  if (on) root.dataset.reduceTransparency = 'true';
  else delete root.dataset.reduceTransparency;
}

export function useDisplayOptions(): void {
  useEffect(() => {
    const sync = (): void => {
      readReduceTransparency()
        .then(applyReduceTransparency)
        .catch((error: unknown) => console.warn('Could not read the Reduce Transparency setting', error));
      readSystemAccent()
        .then(applySystemAccent)
        .catch((error: unknown) => console.warn('Could not read the system accent colour', error));
    };
    sync();
    window.addEventListener('focus', sync);
    const query = typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : null;
    query?.addEventListener('change', sync);
    return () => {
      window.removeEventListener('focus', sync);
      query?.removeEventListener('change', sync);
    };
  }, []);
}
