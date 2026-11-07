/** Accelerator strings from the registry ("CmdOrCtrl+Shift+N") as chords and macOS glyphs. */

export interface Chord {
  meta: boolean;
  shift: boolean;
  alt: boolean;
  ctrl: boolean;
  /** Lower-case key name: a letter, digit, punctuation, 'tab', or an arrow ('left'). */
  key: string;
}

const GLYPHS: Record<string, string> = { tab: '⇥', enter: '↩', left: '←', right: '→', up: '↑', down: '↓' };

/** `KeyboardEvent.code` for keys whose `key` changes under ⌥ or ⇧ on macOS. */
const CODES: Record<string, string> = {
  '=': 'Equal', '-': 'Minus', '[': 'BracketLeft', ']': 'BracketRight', ',': 'Comma', '.': 'Period',
  '/': 'Slash', '\\': 'Backslash', ';': 'Semicolon', "'": 'Quote', '`': 'Backquote', tab: 'Tab', enter: 'Enter',
  left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
};

export function parseAccelerator(accelerator: string): Chord {
  const parts = accelerator.split('+');
  const key = (parts[parts.length - 1] ?? '').toLowerCase();
  const mods = new Set(parts.slice(0, -1).map((p) => p.toLowerCase()));
  return {
    meta: mods.has('cmdorctrl') || mods.has('cmd') || mods.has('command') || mods.has('super'),
    shift: mods.has('shift'),
    alt: mods.has('alt') || mods.has('option'),
    ctrl: mods.has('ctrl') || mods.has('control'),
    key,
  };
}

/** Prototype order: ⌃ ⌥ ⇧ ⌘ then the key, e.g. "⇧⌘N", "⌥⌘1", "⌃⇧⇥". */
export function kbdGlyphs(accelerator: string | undefined): string {
  if (!accelerator) return '';
  const c = parseAccelerator(accelerator);
  const key = GLYPHS[c.key] ?? c.key.toUpperCase();
  return `${c.ctrl ? '⌃' : ''}${c.alt ? '⌥' : ''}${c.shift ? '⇧' : ''}${c.meta ? '⌘' : ''}${key}`;
}

/** Expected `KeyboardEvent.code` for a chord key, when one is well known. */
export function codeFor(key: string): string | null {
  if (/^[a-z]$/.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[0-9]$/.test(key)) return `Digit${key}`;
  return CODES[key] ?? null;
}

/**
 * True when the event carries exactly this chord. "CmdOrCtrl" accepts ⌘ or
 * Ctrl; a plain "Ctrl" chord needs Ctrl without ⌘.
 */
export function matchesChord(e: KeyboardEvent, chord: Chord): boolean {
  const mods = chord.ctrl
    ? e.ctrlKey && e.metaKey === chord.meta
    : (e.metaKey || e.ctrlKey) === chord.meta && !(e.metaKey && e.ctrlKey);
  if (!mods || e.shiftKey !== chord.shift || e.altKey !== chord.alt) return false;
  const code = codeFor(chord.key);
  if (code && e.code) return e.code === code;
  return e.key.toLowerCase() === chord.key;
}
