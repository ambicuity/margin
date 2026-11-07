/**
 * Tab after a snippet's abbreviation puts the snippet in (lib/text/snippets.ts).
 * With no abbreviation before the caret, Tab does what it always did (indent a
 * list item), so this runs first and steps aside. One ⌘Z brings the
 * abbreviation back.
 */
import { EditorSelection, Prec, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { expandPlaceholders, snippetBefore, type Snippet } from '../../lib/text/snippets';

/** Replaces the abbreviation before the caret with its snippet; false when there is none. */
export function expandSnippet(view: EditorView, snippets: readonly Snippet[], locale: string): boolean {
  const range = view.state.selection.main;
  if (!range.empty || snippets.length === 0) return false;
  const line = view.state.doc.lineAt(range.head);
  const snippet = snippetBefore(line.text, range.head - line.from, snippets);
  if (!snippet) return false;
  insertSnippet(view, snippet, locale, range.head - snippet.abbr.length, range.head);
  return true;
}

/** Puts `snippet` in place of `[from, to)` (the selection by default), the caret at its {cursor}. */
export function insertSnippet(view: EditorView, snippet: Snippet, locale: string, from?: number, to?: number): void {
  const sel = view.state.selection.main;
  const start = from ?? sel.from;
  const { text, cursor } = expandPlaceholders(snippet.text, new Date(), locale);
  view.dispatch({
    changes: { from: start, to: to ?? sel.to, insert: text },
    selection: EditorSelection.cursor(start + cursor),
    scrollIntoView: true,
    userEvent: 'input.complete',
  });
}

/** The Tab binding, ahead of list indentation. */
export function snippetKeys(getSnippets: () => readonly Snippet[], getLocale: () => string): Extension {
  return Prec.highest(keymap.of([{ key: 'Tab', run: (view) => expandSnippet(view, getSnippets(), getLocale()) }]));
}
