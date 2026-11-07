// Messages between the main window and the Settings window (Tauri events).
//
// - `settings:changed` carries setting changes both ways (settingsSync.ts).
// - `settings:library` asks the main window, which owns the library, to switch
//   the root folder or restore the samples.
// In a plain browser there is no Settings window: ⌘, opens the in-window sheet.

import { invoke } from '@tauri-apps/api/core';
import { emit, emitTo, listen } from '@tauri-apps/api/event';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { useEffect } from 'react';
import { can } from '../../platform';
import { useView } from '../../stores/view';
import { restoreSampleDocuments, switchLibraryRoot } from './libraryRoot';
import { startSettingsSync, type SettingsMessage, type SettingsTransport } from './settingsSync';

const SETTINGS_EVENT = 'settings:changed';
const LIBRARY_EVENT = 'settings:library';
const MAIN_WINDOW = 'main';

export type LibraryAction = { action: 'restore-samples' } | { action: 'switch-root'; path: string };

export const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** An absolute path: `/…` on macOS, `C:\…` or `\\server\…` elsewhere (the app checks it again). */
const ABSOLUTE_PATH_RE = /^(?:\/|[A-Za-z]:[\\/]|\\\\)/;

/** Validates a library request from another window (it is external input). */
export function parseLibraryAction(payload: unknown): LibraryAction | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const { action, path } = payload as { action?: unknown; path?: unknown };
  if (action === 'restore-samples') return { action };
  if (action === 'switch-root' && typeof path === 'string' && ABSOLUTE_PATH_RE.test(path)) return { action, path };
  return null;
}

/** ⌘,: the Settings window on the Mac, the sheet on iPhone, iPad and in a browser. */
export function openSettings(): void {
  if (!can('settingsWindow')) {
    useView.getState().openPop('prefs');
    return;
  }
  invoke('open_settings').catch((error: unknown) => {
    console.error('Could not open the Settings window', error);
    useView.getState().openPop('prefs');
  });
}

/** From the Settings window: ask the main window to act on the library. */
export function requestLibraryAction(request: LibraryAction): void {
  emitTo(MAIN_WINDOW, LIBRARY_EVENT, request).catch((error: unknown) =>
    console.error('Could not reach the main window', error));
}

function tauriTransport(): SettingsTransport {
  return {
    emit: (message) => {
      emit(SETTINGS_EVENT, message).catch((error: unknown) => console.warn('Could not share a settings change', error));
    },
    listen: (handler) => {
      const pending = listen<SettingsMessage>(SETTINGS_EVENT, (event) => handler(event.payload));
      return () => void pending.then((unlisten) => unlisten());
    },
  };
}

/** Keeps this window's settings in step with Margin's other windows. */
export function useSettingsSync(): void {
  useEffect(() => {
    if (!isTauri()) return undefined;
    return startSettingsSync(getCurrentWebviewWindow().label, tauriTransport());
  }, []);
}

/** Main window: carries out library requests from the Settings window. */
export function useLibraryRequests(): void {
  useEffect(() => {
    if (!isTauri()) return undefined;
    const pending = listen<unknown>(LIBRARY_EVENT, (event) => {
      const request = parseLibraryAction(event.payload);
      if (!request) {
        console.warn('Ignored an invalid library request', event.payload);
        return;
      }
      if (request.action === 'restore-samples') void restoreSampleDocuments();
      else void switchLibraryRoot(request.path);
    });
    return () => void pending.then((unlisten) => unlisten());
  }, []);
}
