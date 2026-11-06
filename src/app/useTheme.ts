// Applies the appearance setting to <html data-theme>, following the OS when 'system'.

import { useEffect } from 'react';
import { isDarkAppearance, useSettings } from '../stores/settings';

/** Sets the theme before React renders, so a Light-mode Mac never sees a dark first frame. */
export function applyInitialTheme(): void {
  document.documentElement.dataset.theme = isDarkAppearance('system') ? 'dark' : 'light';
}

export function useTheme(): void {
  const appearance = useSettings((s) => s.appearance);

  useEffect(() => {
    const apply = (): void => {
      document.documentElement.dataset.theme = isDarkAppearance(appearance) ? 'dark' : 'light';
    };
    apply();
    if (appearance !== 'system' || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [appearance]);
}
