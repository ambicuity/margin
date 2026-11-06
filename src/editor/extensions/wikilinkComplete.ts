/** `[[` autocompletion ranked by `rankSuggestions`; applies `[[Name]]` like the prototype `pick`. */
import {
  acceptCompletion,
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from '@codemirror/autocomplete';
import { Prec, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { stripExt } from '../../lib/text/names';
import { rankSuggestions, type FileRef } from '../../lib/text/wikilinks';

export type GetFiles = () => FileRef[];
export type GetActiveId = () => string | null;

const TRIGGER_RE = /\[\[([^[\]\n]*)$/;
const CLOSING_RE = /^[^\]\n]*\]\]/;

function folderOf(id: string): string | undefined {
  const slash = id.lastIndexOf('/');
  return slash < 0 ? undefined : id.slice(0, slash);
}

function applyWikilink(name: string) {
  return (view: EditorView, _completion: Completion, from: number, to: number): void => {
    const line = view.state.doc.lineAt(to);
    const closing = CLOSING_RE.exec(view.state.sliceDoc(to, line.to));
    const end = to + (closing ? closing[0].length : 0);
    const insert = `${name}]]`;
    view.dispatch({
      changes: { from, to: end, insert },
      selection: { anchor: from + insert.length },
      userEvent: 'input.complete',
    });
  };
}

function toOption(file: FileRef): Completion {
  const label = stripExt(file.name);
  return { label, detail: folderOf(file.id), apply: applyWikilink(label) };
}

/** Completion source active only right after `[[` on the current line. */
export function wikilinkSource(getFiles: GetFiles, getActiveId: GetActiveId): CompletionSource {
  return (context: CompletionContext): CompletionResult | null => {
    const line = context.state.doc.lineAt(context.pos);
    const match = TRIGGER_RE.exec(context.state.sliceDoc(line.from, context.pos));
    if (!match) return null;
    const query = match[1] ?? '';
    const options = rankSuggestions(query, getFiles(), getActiveId() ?? undefined).map(toOption);
    if (options.length === 0) return null;
    return { from: context.pos - query.length, options, filter: false };
  };
}

/** Autocompletion for wikilinks; Tab and Enter both accept the highlighted name. */
export function wikilinkComplete(getFiles: GetFiles, getActiveId: GetActiveId): Extension {
  return [
    autocompletion({ override: [wikilinkSource(getFiles, getActiveId)], activateOnTyping: true, icons: false }),
    Prec.highest(keymap.of([{ key: 'Tab', run: acceptCompletion }])),
  ];
}
