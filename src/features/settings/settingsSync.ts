// Keeps settings identical across Margin's windows (main and Settings). Each
// window broadcasts the settings it changed; the others apply them without
// echoing back. Remote changes are not persisted again by the receiver: the
// window that made the change already saves them.

import { DEFAULT_SETTINGS, sanitizeSettings, useSettings, type Settings } from '../../stores/settings';

export interface SettingsMessage {
  /** Label of the window that made the change. */
  from: string;
  partial: Partial<Settings>;
}

export interface SettingsTransport {
  emit(message: SettingsMessage): void;
  /** Returns a function that stops listening. */
  listen(handler: (message: SettingsMessage) => void): () => void;
}

const KEYS = Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[];

function changedSettings(next: Settings, prev: Settings): Partial<Settings> {
  const out: Partial<Settings> = {};
  for (const key of KEYS) {
    if (next[key] !== prev[key]) Object.assign(out, { [key]: next[key] });
  }
  return out;
}

/** Starts syncing this window's settings; returns a stop function. */
export function startSettingsSync(windowLabel: string, transport: SettingsTransport): () => void {
  let isApplyingRemote = false;

  const unsubscribe = useSettings.subscribe((next, prev) => {
    if (isApplyingRemote) return;
    const partial = changedSettings(next, prev);
    if (Object.keys(partial).length > 0) transport.emit({ from: windowLabel, partial });
  });

  const unlisten = transport.listen((message) => {
    if (message.from === windowLabel) return;
    // Values from another window are still checked: a message is external input.
    const partial = sanitizeSettings(message.partial);
    isApplyingRemote = true;
    try {
      useSettings.setState(partial);
    } finally {
      isApplyingRemote = false;
    }
  });

  return () => {
    unsubscribe();
    unlisten();
  };
}
