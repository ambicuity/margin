/** Drives CodeMirror's search state (highlights + replace) without its built-in panel. */
import { StateEffect } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { replaceAll, replaceNext, search, SearchQuery, setSearchQuery } from '@codemirror/search';
import { findMatches } from './searchItems';

const installed = new WeakSet<EditorView>();

function ensureSearchState(view: EditorView): void {
  if (installed.has(view)) return;
  installed.add(view);
  view.dispatch({ effects: StateEffect.appendConfig.of(search()) });
}

export interface QuerySpec {
  search: string;
  caseSensitive: boolean;
  replace: string;
}

/** Sets the live query so matches get `cm-searchMatch` highlights. */
export function applyQuery(view: EditorView, spec: QuerySpec): void {
  ensureSearchState(view);
  view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ ...spec, literal: true })) });
}

/** Replaces the match at or after the caret (wrapping), like the prototype. Returns false when none. */
export function replaceNextMatch(view: EditorView, spec: QuerySpec): boolean {
  applyQuery(view, spec);
  const matches = findMatches(view.state.doc.toString(), spec.search, spec.caseSensitive);
  const { from, to } = view.state.selection.main;
  const target = matches.find(([a]) => a >= from) ?? matches[0];
  if (!target) return false;
  if (target[0] !== from || target[1] !== to) view.dispatch({ selection: { anchor: target[0], head: target[1] } });
  return replaceNext(view);
}

/** Replaces every match; returns how many were replaced. */
export function replaceAllMatches(view: EditorView, spec: QuerySpec): number {
  applyQuery(view, spec);
  const count = findMatches(view.state.doc.toString(), spec.search, spec.caseSensitive).length;
  if (!count) return 0;
  replaceAll(view);
  return count;
}
