/** Smart quotes and ellipsis input handler, from the prototype `smartKey`. Off inside code. */
import { Prec, type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { isInCode } from './syntax';

type Quote = '"' | "'";

const OPENING_CONTEXT_RE = /[\s(\[{“‘]/;
const ELLIPSIS = '…';

/** The curly quote to insert for `quote` after `prevChar` ('' at the start of the document). */
export function smartQuoteFor(prevChar: string, quote: Quote): string {
  const isOpening = prevChar === '' || OPENING_CONTEXT_RE.test(prevChar);
  if (quote === '"') return isOpening ? '“' : '”';
  return isOpening ? '‘' : '’';
}

function insertEllipsis(view: EditorView, pos: number): boolean {
  if (pos < 2 || view.state.sliceDoc(pos - 2, pos) !== '..') return false;
  view.dispatch({
    changes: { from: pos - 2, to: pos, insert: ELLIPSIS },
    selection: { anchor: pos - 1 },
    userEvent: 'input.type',
    scrollIntoView: true,
  });
  return true;
}

function insertQuote(view: EditorView, pos: number, quote: Quote): boolean {
  const prevChar = pos > 0 ? view.state.sliceDoc(pos - 1, pos) : '';
  const curly = smartQuoteFor(prevChar, quote);
  view.dispatch({
    changes: { from: pos, insert: curly },
    selection: { anchor: pos + curly.length },
    userEvent: 'input.type',
    scrollIntoView: true,
  });
  return true;
}

/** `"` → “ ”, `'` → ‘ ’, `...` → …, except inside code or when text is selected. */
export function smartQuotes(enabled: () => boolean): Extension {
  return Prec.high(
    EditorView.inputHandler.of((view, from, to, text) => {
      if (!enabled() || from !== to) return false;
      if (text !== '"' && text !== "'" && text !== '.') return false;
      if (isInCode(view.state, from)) return false;
      if (text === '.') return insertEllipsis(view, from);
      return insertQuote(view, from, text);
    }),
  );
}
