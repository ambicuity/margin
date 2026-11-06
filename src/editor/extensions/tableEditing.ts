/**
 * Editing GFM pipe tables in the text. Tab / Shift-Tab realign the table and
 * select the next / previous cell (Tab in the last cell adds a row); Return
 * adds a row below, or leaves the table from an empty last row; Format ▸
 * Format Table realigns in place. Outside a table each key does its usual job.
 */
import { Prec, type EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { cellRanges, findTable, formatTable } from '../../lib/markdown/pipeTable';

interface TableAt {
  /** First and last line numbers (1-based) of the table. */
  first: number;
  last: number;
  lines: string[];
  /** Row of the caret within the table (1 is the delimiter row). */
  row: number;
  cell: number;
  /** Caret offset inside its cell's content. */
  inCell: number;
}

function cellAt(line: string, column: number): { cell: number; inCell: number } {
  const ranges = cellRanges(line);
  // The last cell whose text starts at or before the caret (just after its pipe counts).
  let cell = 0;
  ranges.forEach((r, i) => { if (column >= r.from - 1) cell = i; });
  const range = ranges[cell] ?? { from: column, to: column };
  return { cell, inCell: Math.max(0, Math.min(column - range.from, range.to - range.from)) };
}

function tableAt(state: EditorState): TableAt | null {
  const line = state.doc.lineAt(state.selection.main.head);
  if (!line.text.includes('|')) return null;
  const lines = state.doc.toString().split('\n');
  const found = findTable(lines, line.number - 1);
  if (!found) return null;
  const tableLines = lines.slice(found.from, found.to + 1);
  return { first: found.from + 1, last: found.to + 1, lines: tableLines, row: line.number - 1 - found.from, ...cellAt(line.text, state.selection.main.head - line.from) };
}

const emptyRow = (cells: number): string => `|${' |'.repeat(cells)}`;

/** Replaces the table with `rows` and puts the caret in (row, cell), optionally selecting it. */
function apply(view: EditorView, t: TableAt, rows: string[], row: number, cell: number, select: boolean, inCell = 0, trailing = ''): void {
  const doc = view.state.doc;
  const from = doc.line(t.first).from;
  const lineStart = from + rows.slice(0, row).reduce((n, l) => n + l.length + 1, 0);
  const range = cellRanges(rows[row]!)[cell] ?? { from: 0, to: 0 };
  const anchor = lineStart + range.from + (select ? 0 : Math.min(inCell, range.to - range.from));
  view.dispatch({
    changes: { from, to: doc.line(t.last).to, insert: rows.join('\n') + trailing },
    selection: select ? { anchor, head: lineStart + range.to } : { anchor },
    scrollIntoView: true,
    userEvent: 'input.table',
  });
}

/** Tab (dir 1) / Shift-Tab (dir -1). */
export const tableTab = (dir: 1 | -1) => (view: EditorView): boolean => {
  const t = tableAt(view.state);
  if (!t) return false;
  let rows = formatTable(t.lines);
  const columns = cellRanges(rows[0]!).length;
  const order = rows.flatMap((_, r) => (r === 1 ? [] : Array.from({ length: columns }, (__, c) => [r, c] as const)));
  const here = Math.max(0, order.findIndex(([r, c]) => r === Math.max(t.row, t.row === 1 ? 2 : 0) && c === t.cell));
  let next = order[here + dir];
  if (!next && dir === 1) {
    rows = formatTable([...rows, emptyRow(columns)]);
    next = [rows.length - 1, 0];
  }
  const [row, cell] = next ?? order[0]!;
  apply(view, t, rows, row, cell, true);
  return true;
};

/** Return: a new row below; from an empty last row, leave the table. */
export const tableEnter = (view: EditorView): boolean => {
  const t = tableAt(view.state);
  if (!t || t.row === 1 || !view.state.selection.main.empty) return false;
  const current = t.lines[t.row]!;
  const isEmpty = cellRanges(current).every((r) => r.from === r.to);
  if (isEmpty && t.row === t.lines.length - 1 && t.row > 1) {
    const rows = formatTable(t.lines.slice(0, -1));
    apply(view, t, rows, rows.length - 1, 0, false, 0, '\n');
    const end = view.state.doc.line(t.first).from + rows.join('\n').length + 1;
    view.dispatch({ selection: { anchor: end } });
    return true;
  }
  const at = Math.max(t.row, 1) + 1;
  const columns = cellRanges(t.lines[0]!).length;
  const rows = formatTable([...t.lines.slice(0, at), emptyRow(columns), ...t.lines.slice(at)]);
  apply(view, t, rows, at, 0, false);
  return true;
};

/** Format ▸ Format Table: realign, keeping the caret where it was in its cell. */
export const formatTableAt = (view: EditorView): boolean => {
  const t = tableAt(view.state);
  if (!t) return false;
  apply(view, t, formatTable(t.lines), t.row, t.cell, false, t.inCell);
  return true;
};

export function tableEditing(): Extension {
  return Prec.high(keymap.of([
    { key: 'Tab', run: tableTab(1), shift: tableTab(-1) },
    { key: 'Enter', run: tableEnter },
  ]));
}
