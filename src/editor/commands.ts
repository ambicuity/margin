/** Editing commands ported from the prototype `wrap/heading/toggleLines/insertBlock/link/goTo/smartKey`. */
import { EditorSelection, type EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

export type ListKind = 'ul' | 'ol' | 'task' | 'quote';
export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type LineDirection = -1 | 1;

const INDENT = '  ';
const DEDENT_RE = /^( {1,2}|\t)/;
const HEADING_RE = /^(#{1,6})\s+/;
const ANY_MARKER_RE = /^(\s*)([-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+|>\s?)/;
const LINK_PLACEHOLDER = 'https://';

const LINE_KIND_RE: Record<ListKind, RegExp> = {
  ul: /^(\s*)[-*+]\s+(?!\[[ xX]\])/,
  ol: /^(\s*)\d+[.)]\s+/,
  task: /^(\s*)[-*+]\s+\[[ xX]\]\s+/,
  quote: /^()>\s?/,
};

function markerFor(kind: ListKind, index: number): string {
  if (kind === 'ul') return '- ';
  if (kind === 'ol') return `${index + 1}. `;
  if (kind === 'task') return '- [ ] ';
  return '> ';
}

/** The full lines covered by the main selection, as `[from, to]` offsets and the split text. */
function selectedLines(state: EditorState): { from: number; to: number; lines: string[] } {
  const { from, to } = state.selection.main;
  const first = state.doc.lineAt(from);
  const last = state.doc.lineAt(to);
  return { from: first.from, to: last.to, lines: state.sliceDoc(first.from, last.to).split('\n') };
}

/** Wrap the selection in `l … r`, or unwrap it when it already carries both. */
export function wrapSelection(view: EditorView, l: string, r: string): boolean {
  const { from, to } = view.state.selection.main;
  const sel = view.state.sliceDoc(from, to);
  const isWrapped = sel.length >= l.length + r.length && sel.startsWith(l) && sel.endsWith(r);
  if (isWrapped) {
    const inner = sel.slice(l.length, sel.length - r.length);
    view.dispatch({
      changes: { from, to, insert: inner },
      selection: EditorSelection.range(from, from + inner.length),
      userEvent: 'input',
    });
    return true;
  }
  view.dispatch({
    changes: { from, to, insert: l + sel + r },
    selection: EditorSelection.range(from + l.length, to + l.length),
    userEvent: 'input',
  });
  return true;
}

/** Set the current line's heading level; applying the same level again removes it. */
export function setHeading(view: EditorView, level: HeadingLevel): boolean {
  const line = view.state.doc.lineAt(view.state.selection.main.head);
  const match = HEADING_RE.exec(line.text);
  const body = match ? line.text.slice(match[0].length) : line.text;
  const prefix = match && match[1]!.length === level ? '' : `${'#'.repeat(level)} `;
  const text = prefix + body;
  view.dispatch({
    changes: { from: line.from, to: line.to, insert: text },
    selection: { anchor: line.from + text.length },
    userEvent: 'input',
  });
  return true;
}

/** Toggle list/quote markers over every selected line (prototype semantics). */
export function toggleLines(view: EditorView, kind: ListKind): boolean {
  const { from, to, lines } = selectedLines(view.state);
  const re = LINE_KIND_RE[kind];
  const allMarked = lines.every((line) => re.test(line));
  const out = lines.map((line, index) =>
    allMarked ? line.replace(re, '$1') : markerFor(kind, index) + line.replace(ANY_MARKER_RE, ''),
  );
  const text = out.join('\n');
  view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: 'input' });
  return true;
}

/** Insert `str` after the current line, separated by a blank line when there is prior text. */
export function insertBlock(view: EditorView, str: string): boolean {
  const lineEnd = view.state.doc.lineAt(view.state.selection.main.head).to;
  const pre = lineEnd > 0 ? '\n\n' : '';
  const insert = pre + str;
  view.dispatch({
    changes: { from: lineEnd, insert },
    selection: { anchor: lineEnd + insert.length },
    userEvent: 'input',
  });
  return true;
}

/** Turn the selection into `[sel](https://)` with the placeholder url selected. */
export function insertLink(view: EditorView): boolean {
  const { from, to } = view.state.selection.main;
  const sel = view.state.sliceDoc(from, to) || 'link';
  const urlStart = from + sel.length + 3;
  view.dispatch({
    changes: { from, to, insert: `[${sel}](${LINK_PLACEHOLDER})` },
    selection: EditorSelection.range(urlStart, urlStart + LINK_PLACEHOLDER.length),
    userEvent: 'input',
  });
  return true;
}

/** Select `[from, from + length)` and scroll it to the centre. */
export function goTo(view: EditorView, from: number, length: number): void {
  const max = view.state.doc.length;
  const start = Math.max(0, Math.min(from, max));
  const end = Math.max(start, Math.min(start + length, max));
  view.dispatch({
    selection: EditorSelection.range(start, end),
    effects: EditorView.scrollIntoView(start, { y: 'center' }),
  });
  view.focus();
}

/** Move the selected lines up or down by one line. Returns true even at the edges (key consumed). */
export function moveLine(view: EditorView, dir: LineDirection): boolean {
  const { doc, selection } = view.state;
  const first = doc.lineAt(selection.main.from);
  const last = doc.lineAt(selection.main.to);
  const block = view.state.sliceDoc(first.from, last.to);
  if (dir < 0 && first.number === 1) return true;
  if (dir > 0 && last.number === doc.lines) return true;
  const neighbour = doc.line(dir < 0 ? first.number - 1 : last.number + 1);
  const delta = dir < 0 ? -(neighbour.length + 1) : neighbour.length + 1;
  const changes =
    dir < 0
      ? { from: neighbour.from, to: last.to, insert: `${block}\n${neighbour.text}` }
      : { from: first.from, to: neighbour.to, insert: `${neighbour.text}\n${block}` };
  view.dispatch({
    changes,
    selection: EditorSelection.range(selection.main.anchor + delta, selection.main.head + delta),
    userEvent: 'move.line',
  });
  return true;
}

/** Indent (`dir = 1`) or dedent (`dir = -1`) every selected line by two spaces. */
export function indentLines(view: EditorView, dir: LineDirection): boolean {
  const { from, to, lines } = selectedLines(view.state);
  const out = lines.map((line) => (dir > 0 ? INDENT + line : line.replace(DEDENT_RE, '')));
  const text = out.join('\n');
  const firstDelta = out[0]!.length - lines[0]!.length;
  const totalDelta = text.length - (to - from);
  const main = view.state.selection.main;
  view.dispatch({
    changes: { from, to, insert: text },
    selection: EditorSelection.range(Math.max(from, main.from + firstDelta), Math.max(from, main.to + totalDelta)),
    userEvent: dir > 0 ? 'input.indent' : 'delete.dedent',
  });
  return true;
}

/** Select the whole document. */
export function selectAll(view: EditorView): boolean {
  view.dispatch({ selection: EditorSelection.range(0, view.state.doc.length), userEvent: 'select' });
  return true;
}
