/** Mirrors toggle state and the favourite label into the native menu. */
import { useEffect } from 'react';
import { t } from '../../i18n';
import { syncMenuChecked, syncMenuLabel } from '../../hooks/useMenuEvents';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { buildCommands, findCommand } from './commands';

/** Every command that reports a checked state is a native CheckMenuItem (menu.rs CHECK_IDS). */
export function checkIds(): string[] {
  return buildCommands().filter((c) => c.checked).map((c) => c.id);
}

const warn = (error: unknown) => console.warn('Could not sync the native menu', error);

function makeSync(): () => void {
  const sent = new Map<string, boolean | string>();
  return () => {
    for (const id of checkIds()) {
      const checked = !!findCommand(id)?.checked?.();
      if (sent.get(id) === checked) continue;
      sent.set(id, checked);
      syncMenuChecked(id, checked).catch(warn);
    }
    const label = findCommand('toggleFavorite')?.dynamicLabel?.() ?? t('Add to Favorites');
    if (sent.get('label:toggleFavorite') === label) return;
    sent.set('label:toggleFavorite', label);
    syncMenuLabel('toggleFavorite', label).catch(warn);
  };
}

export function useCommandSync(): void {
  useEffect(() => {
    const sync = makeSync();
    sync();
    const unsubs = [useView, useSettings, useLibrary, useEditor].map((store) =>
      (store.subscribe as (cb: () => void) => () => void)(sync),
    );
    return () => unsubs.forEach((u) => u());
  }, []);
}
