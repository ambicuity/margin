import { useEffect, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import registry from '../features/palette/commandIds.json';

const EVENT_PREFIX = 'menu:';

/** Every command id from the shared registry, in JSON order. */
export const MENU_COMMAND_IDS: readonly string[] = registry.commands.map((c) => c.id);

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const subscribe = (id: string, run: (id: string) => void): Promise<UnlistenFn> =>
  listen<string>(`${EVENT_PREFIX}${id}`, () => run(id));

/**
 * Listens for native menu activations (`menu:<id>`) and runs the matching command.
 * Subscribes once; the latest `run` is always used. No-op outside Tauri.
 */
export function useMenuEvents(run: (id: string) => void): void {
  const runRef = useRef(run);

  useEffect(() => {
    runRef.current = run;
  }, [run]);

  useEffect(() => {
    if (!isTauri()) return undefined;

    const subscriptions = Promise.all(
      MENU_COMMAND_IDS.map((id) => subscribe(id, (menuId) => runRef.current(menuId))),
    );
    subscriptions.catch((error: unknown) => {
      console.error('Failed to subscribe to native menu events', error);
    });

    return () => {
      subscriptions.then((unlisteners) => unlisteners.forEach((unlisten) => unlisten())).catch(() => undefined);
    };
  }, []);
}

/** Reflects a toggle's state in its native CheckMenuItem. No-op outside Tauri. */
export async function syncMenuChecked(id: string, checked: boolean): Promise<void> {
  if (!isTauri()) return;
  await invoke('set_menu_checked', { id, checked });
}

/** Relabels a native menu item (e.g. "Add to Favorites" / "Remove from Favorites"). No-op outside Tauri. */
export async function syncMenuLabel(id: string, label: string): Promise<void> {
  if (!isTauri()) return;
  await invoke('set_menu_label', { id, label });
}
