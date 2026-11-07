/**
 * App shortcuts win over the editor's built-in key bindings. CodeMirror's
 * defaults bind ⌘I (select parent syntax) and ⌘[ / ⌘] (indent), which would
 * swallow Italic and Back/Forward; bindings whose keys an app command uses are
 * dropped from the editor's keymap.
 */
import type { KeyBinding } from '@codemirror/view';
import registry from '../features/palette/commandIds.json';

/** Canonical chord, e.g. "meta+shift+k", for both "Shift-Mod-k" and "CmdOrCtrl+Shift+K". */
export function chordKey(spec: string, separator: '-' | '+'): string {
  const parts = spec.split(separator);
  // CodeMirror writes "ArrowLeft", accelerators "Left".
  const key = (parts.pop() || separator).toLowerCase().replace(/^arrow/, '');
  const mods = new Set(parts.map((p) => p.toLowerCase()).map((p) =>
    p === 'mod' || p === 'cmd' || p === 'cmdorctrl' || p === 'command' || p === 'meta' ? 'meta'
      : p === 'alt' || p === 'option' ? 'alt'
        : p === 'ctrl' || p === 'control' ? 'ctrl' : p));
  return [...['ctrl', 'alt', 'shift', 'meta'].filter((m) => mods.has(m)), key].join('+');
}

export const APP_CHORDS: ReadonlySet<string> = new Set(
  (registry.commands as { accelerator?: string }[])
    .filter((c) => c.accelerator)
    .map((c) => chordKey(c.accelerator!, '+')),
);

const bindingChords = (b: KeyBinding): string[] => [b.key, b.mac].filter((k): k is string => !!k).map((k) => chordKey(k, '-'));

/** The bindings minus any whose keys belong to an app command. */
export function withoutAppShortcuts(bindings: readonly KeyBinding[]): KeyBinding[] {
  return bindings.filter((b) => !bindingChords(b).some((c) => APP_CHORDS.has(c)));
}
