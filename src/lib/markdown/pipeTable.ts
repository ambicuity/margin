// GFM pipe tables in the editor: finding the table around the caret, aligning
// its columns, and the cell positions Tab / Shift-Tab move between
// (editor/extensions/tableEditing.ts). Escaped pipes (\|) stay inside cells.

type Align = 'none' | 'left' | 'right' | 'center';

const DELIMITER_RE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const MIN_WIDTH = 3;

/** Positions of the unescaped pipes on a line. */
function pipes(line: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === '\\') i += 1;
    else if (line[i] === '|') out.push(i);
  }
  return out;
}

const isRow = (line: string | undefined): boolean => line !== undefined && line.trim() !== '' && pipes(line).length > 0;

/** The table (header, delimiter and body rows) containing line `index`, or null. */
export function findTable(lines: readonly string[], index: number): { from: number; to: number } | null {
  if (!isRow(lines[index])) return null;
  let from = index;
  let to = index;
  while (isRow(lines[from - 1])) from -= 1;
  while (isRow(lines[to + 1])) to += 1;
  return to > from && DELIMITER_RE.test(lines[from + 1]!) ? { from, to } : null;
}

/** Content spans between pipes (trimmed); an empty cell sits just after its pipe. */
export function cellRanges(line: string): { from: number; to: number }[] {
  const bars = pipes(line);
  const edges = [line.trimStart().startsWith('|') ? bars[0]! : -1, ...bars.filter((_, i) => i > 0 || !line.trimStart().startsWith('|'))];
  // Closed only by an unescaped pipe: `b \|` at the end is cell text.
  const closed = bars.length > 0 && bars[bars.length - 1] === line.trimEnd().length - 1;
  if (!closed) edges.push(line.length);
  const out: { from: number; to: number }[] = [];
  for (let i = 0; i + 1 < edges.length; i += 1) {
    const start = edges[i]! + 1;
    const end = edges[i + 1]!;
    const text = line.slice(start, end);
    const lead = text.length - text.trimStart().length;
    const content = text.trim();
    out.push(content ? { from: start + lead, to: start + lead + content.length } : { from: Math.min(start + 1, end), to: Math.min(start + 1, end) });
  }
  return out;
}

const cellsOf = (line: string): string[] => cellRanges(line).map((r) => line.slice(r.from, r.to));

function alignOf(cell: string): Align {
  const c = cell.trim();
  if (c.startsWith(':') && c.endsWith(':')) return 'center';
  if (c.endsWith(':')) return 'right';
  return c.startsWith(':') ? 'left' : 'none';
}

function pad(text: string, width: number, align: Align): string {
  const gap = width - text.length;
  if (align === 'right') return ' '.repeat(gap) + text;
  if (align === 'center') return ' '.repeat(Math.floor(gap / 2)) + text + ' '.repeat(Math.ceil(gap / 2));
  return text + ' '.repeat(gap);
}

function divider(width: number, align: Align): string {
  if (align === 'center') return `:${'-'.repeat(width - 2)}:`;
  if (align === 'left') return `:${'-'.repeat(width - 1)}`;
  if (align === 'right') return `${'-'.repeat(width - 1)}:`;
  return '-'.repeat(width);
}

/** Pads every column to its widest cell; the delimiter row keeps each column's alignment. */
export function formatTable(lines: readonly string[]): string[] {
  const rows = lines.map(cellsOf);
  const aligns = rows[1]!.map(alignOf);
  const columns = Math.max(...rows.map((r) => r.length));
  const widths = Array.from({ length: columns }, (_, c) =>
    Math.max(MIN_WIDTH, ...rows.filter((_, i) => i !== 1).map((r) => (r[c] ?? '').length)));
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return rows.map((r, i) => line(widths.map((w, c) => {
    const align = aligns[c] ?? 'none';
    return i === 1 ? divider(w, align) : pad(r[c] ?? '', w, align);
  })));
}
