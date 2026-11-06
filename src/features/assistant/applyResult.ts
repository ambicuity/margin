// Puts the assistant's answer into the document as one undoable change, marked
// as written by AI: the `input.ai` event goes through the same authorship path
// as pasted text (extensions/authorship.ts), so Undo takes text and mark back together.

import type { EditorView } from '@codemirror/view';

/** The text the assistant was given, and where it was. */
export interface AssistTarget {
  from: number;
  to: number;
  text: string;
}

/** Applies `answer`; false when the target text has changed since it was sent. */
export function applyResult(view: EditorView, target: AssistTarget, answer: string, mode: 'replace' | 'insert'): boolean {
  const { state } = view;
  if (target.to > state.doc.length || state.sliceDoc(target.from, target.to) !== target.text) return false;
  const insert = mode === 'replace' ? answer : `${target.text.endsWith('\n') || target.text === '' ? '' : '\n\n'}${answer}`;
  const from = mode === 'replace' ? target.from : target.to;
  const to = mode === 'replace' ? target.to : target.to;
  const start = mode === 'replace' ? from : from + (insert.length - answer.length);
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: start, head: start + answer.length },
    userEvent: 'input.ai',
    scrollIntoView: true,
  });
  return true;
}
