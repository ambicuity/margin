/**
 * Window-level keyboard shortcuts. Inside Tauri the native menu owns most
 * accelerators; ⌃⇥, ⌃⇧⇥ and ⇧⌘P are also bound here because WKWebView can
 * swallow them. useAppCommands drops the duplicate if both fire. In a plain
 * browser (`vite dev`) every registry accelerator is bound.
 * Escape closes the open popover or context menu.
 */
import { useEffect, useRef } from 'react';
import registry from '../features/palette/commandIds.json';
import { matchesChord, parseAccelerator, type Chord } from '../features/palette/accelerators';
import { useView } from '../stores/view';

interface Binding {
  id: string;
  chord: Chord;
}

/** Editor popups that Esc should close before anything else. */
const EDITOR_POPUP = '.cm-tooltip-autocomplete, .cm-panels';

const TAURI_ONLY_IDS = new Set(['nextTab', 'previousTab', 'commandPalette']);
/**
 * Inside Tauri the web view has built-in ⌘B / ⌘I for rich text, which would
 * swallow these keys before the menu sees them, so Format shortcuts are handled
 * here as well (useAppCommands drops the duplicate if the menu also fires).
 */
const IN_PAGE_GROUPS = new Set(['format']);

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const ALL_BINDINGS: (Binding & { group: string })[] = (registry.commands as { id: string; group: string; accelerator?: string }[])
  .filter((c) => c.accelerator)
  .map((c) => ({ id: c.id, group: c.group, chord: parseAccelerator(c.accelerator!) }));

/** Most specific chords first so ⇧⌘N is tried before ⌘N. */
const byModifierCount = (a: Binding, b: Binding): number => {
  const count = (c: Chord) => Number(c.shift) + Number(c.alt) + Number(c.ctrl);
  return count(b.chord) - count(a.chord);
};

export function shortcutBindings(inTauri: boolean): Binding[] {
  const list = inTauri ? ALL_BINDINGS.filter((b) => TAURI_ONLY_IDS.has(b.id) || IN_PAGE_GROUPS.has(b.group)) : ALL_BINDINGS;
  return [...list].sort(byModifierCount);
}

function closeOverlays(): boolean {
  const view = useView.getState();
  if (view.ctx) {
    view.closeCtx();
    return true;
  }
  if (view.pop) {
    view.closePop();
    return true;
  }
  return false;
}

export function useShortcuts(run: (id: string) => void): void {
  const runRef = useRef(run);
  runRef.current = run;

  useEffect(() => {
    const bindings = shortcutBindings(isTauri());
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        // The editor also claims Esc for a pending autocomplete that shows nothing;
        // only a visible popup (e.g. [[link suggestions) gets to keep it.
        if (e.defaultPrevented && document.querySelector(EDITOR_POPUP)) return;
        if (!closeOverlays() && useView.getState().zen) runRef.current('toggleDistractionFree');
        return;
      }
      if (e.defaultPrevented) return;
      if (!(e.metaKey || e.ctrlKey)) return;
      const hit = bindings.find((b) => matchesChord(e, b.chord));
      if (!hit) return;
      e.preventDefault();
      runRef.current(hit.id);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
