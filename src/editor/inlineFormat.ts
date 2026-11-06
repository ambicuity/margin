/**
 * Bold, italic, strikethrough and inline code as true toggles. Applying a
 * format that is already there removes it, whether the selection includes the
 * markers or sits inside them; `*` and `**` are told apart, so italic never
 * eats into bold (and `***both***` works). With no selection the word under the
 * caret is formatted; with no word an empty pair is inserted around the caret.
 */
import { EditorSelection, type EditorState, type SelectionRange, type TransactionSpec } from '@codemirror/state';

export type InlineKind = 'bold' | 'italic' | 'strike' | 'code';

interface Spec {
  /** Marker characters that count, the first is the one inserted. */
  chars: readonly string[];
  len: number;
  /** Is a run of this many marker characters this format (e.g. italic: 1, or 3 = bold+italic)? */
  isWrapped(run: number): boolean;
}

const SPECS: Record<InlineKind, Spec> = {
  bold: { chars: ['*', '_'], len: 2, isWrapped: (run) => run >= 2 },
  italic: { chars: ['*', '_'], len: 1, isWrapped: (run) => run === 1 || run === 3 },
  strike: { chars: ['~'], len: 2, isWrapped: (run) => run === 2 },
  code: { chars: ['`'], len: 1, isWrapped: (run) => run === 1 },
};

function runBack(text: string, end: number, ch: string): number {
  let n = 0;
  while (end - n - 1 >= 0 && text[end - n - 1] === ch) n += 1;
  return n;
}

function runForward(text: string, start: number, ch: string): number {
  let n = 0;
  while (start + n < text.length && text[start + n] === ch) n += 1;
  return n;
}

type Edit = { changes: { from: number; to: number; insert?: string }[]; anchor: number; head: number };

/** Markers right outside [from, to): remove them. */
function unwrapOutside(doc: string, from: number, to: number, spec: Spec): Edit | null {
  for (const ch of spec.chars) {
    if (!spec.isWrapped(runBack(doc, from, ch)) || !spec.isWrapped(runForward(doc, to, ch))) continue;
    const n = spec.len;
    return { changes: [{ from: from - n, to: from }, { from: to, to: to + n }], anchor: from - n, head: to - n };
  }
  return null;
}

/** Markers at the inner edges of the selection itself: remove them. */
function unwrapInside(doc: string, from: number, to: number, spec: Spec): Edit | null {
  const n = spec.len;
  if (to - from < 2 * n) return null;
  const sel = doc.slice(from, to);
  for (const ch of spec.chars) {
    const lead = runForward(sel, 0, ch);
    const trail = runBack(sel, sel.length, ch);
    if (lead === sel.length || !spec.isWrapped(lead) || !spec.isWrapped(trail)) continue;
    return { changes: [{ from, to: from + n }, { from: to - n, to }], anchor: from, head: to - 2 * n };
  }
  return null;
}

function wrap(from: number, to: number, spec: Spec): Edit {
  const marker = spec.chars[0]!.repeat(spec.len);
  return {
    changes: [{ from, to: from, insert: marker }, { from: to, to, insert: marker }],
    anchor: from + spec.len,
    head: to + spec.len,
  };
}

function editFor(state: EditorState, range: SelectionRange, spec: Spec): { edit: Edit; caret: number | null } {
  const doc = state.doc.toString();
  const word = range.empty ? state.wordAt(range.head) : null;
  const from = word ? word.from : range.from;
  const to = word ? word.to : range.to;
  const edit = unwrapOutside(doc, from, to, spec) ?? unwrapInside(doc, from, to, spec) ?? wrap(from, to, spec);
  // A caret stays a caret, moved along with the text it was in.
  const caret = range.empty ? range.head + (edit.anchor - from) : null;
  return { edit, caret };
}

/** The transaction that toggles `kind` on every selection range. */
export function toggleInline(state: EditorState, kind: InlineKind): TransactionSpec {
  const spec = SPECS[kind];
  return {
    ...state.changeByRange((range) => {
      const { edit, caret } = editFor(state, range, spec);
      const selection = caret === null ? EditorSelection.range(edit.anchor, edit.head) : EditorSelection.cursor(caret);
      return { changes: edit.changes, range: selection };
    }),
    userEvent: 'input.format',
  };
}
