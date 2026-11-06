/** Code fences and links that respect the selection. */
import { EditorSelection, type EditorState, type TransactionSpec } from '@codemirror/state';

const FENCE = '```';
const URL_RE = /^(https?:\/\/|mailto:)\S+$/i;
const LINK_PLACEHOLDER = 'https://';

/**
 * Wraps the selected lines in a code fence, or removes the fence when they are
 * already fenced. With no selection, inserts an empty fence and puts the caret inside.
 */
export function toggleCodeBlock(state: EditorState): TransactionSpec {
  const { from, to, empty } = state.selection.main;
  const first = state.doc.lineAt(from);
  const last = state.doc.lineAt(to);
  const before = first.number > 1 ? state.doc.line(first.number - 1) : null;
  const after = last.number < state.doc.lines ? state.doc.line(last.number + 1) : null;
  if (before?.text.startsWith(FENCE) && after?.text.trim() === FENCE) {
    return {
      changes: [{ from: before.from, to: first.from }, { from: last.to, to: after.to }],
      userEvent: 'input.format',
    };
  }
  if (empty && first.text.trim() === '') {
    const insert = `${FENCE}\n\n${FENCE}`;
    return { changes: { from: first.from, to: first.to, insert }, selection: { anchor: first.from + FENCE.length + 1 }, userEvent: 'input.format' };
  }
  const body = state.sliceDoc(first.from, last.to);
  const insert = `${FENCE}\n${body}\n${FENCE}`;
  return {
    changes: { from: first.from, to: last.to, insert },
    selection: EditorSelection.range(first.from + FENCE.length + 1, first.from + FENCE.length + 1 + body.length),
    userEvent: 'input.format',
  };
}

/**
 * Selected text becomes `[text](https://)` with the URL selected for typing.
 * A selected URL becomes `[](url)` with the caret in the label.
 */
export function makeLink(state: EditorState): TransactionSpec {
  const { from, to } = state.selection.main;
  const sel = state.sliceDoc(from, to).trim();
  if (URL_RE.test(sel)) {
    return { changes: { from, to, insert: `[](${sel})` }, selection: { anchor: from + 1 }, userEvent: 'input.format' };
  }
  const label = sel || 'link';
  const urlStart = from + label.length + 3;
  return {
    changes: { from, to, insert: `[${label}](${LINK_PLACEHOLDER})` },
    selection: EditorSelection.range(urlStart, urlStart + LINK_PLACEHOLDER.length),
    userEvent: 'input.format',
  };
}
