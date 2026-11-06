// Plain-text helpers for Markdown content blocks: CSV tables and task lists.

const TASK_LINE_RE = /^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s/;
const TASK_STATES = ' xX';

const DELIMITERS = [',', ';', '\t'] as const;

/** The delimiter used most on the first line, outside quotes (comma by default). */
function detectDelimiter(text: string): string {
  const counts = new Map<string, number>(DELIMITERS.map((d) => [d, 0]));
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === '\n') break;
    else if (!quoted && counts.has(ch)) counts.set(ch, counts.get(ch)! + 1);
  }
  return [...counts].reduce((best, next) => (next[1] > best[1] ? next : best))[0];
}

/** One pass over the text: quoted fields may hold delimiters, quotes ("") and newlines. */
function parseCsv(text: string, delimiter: string): { cells: string[]; quoted: boolean[] }[] {
  const rows: { cells: string[]; quoted: boolean[] }[] = [];
  let row = { cells: [] as string[], quoted: [] as boolean[] };
  let cell = '';
  let inQuotes = false;
  let wasQuoted = false;
  const endCell = (): void => { row.cells.push(cell); row.quoted.push(wasQuoted); cell = ''; wasQuoted = false; };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') inQuotes = false; else cell += ch;
    } else if (ch === '"' && cell.trim() === '') { inQuotes = true; wasQuoted = true; cell = ''; }
    else if (ch === delimiter) endCell();
    else if (ch === '\n') { endCell(); rows.push(row); row = { cells: [], quoted: [] }; }
    else cell += ch;
  }
  if (cell !== '' || row.cells.length > 0) { endCell(); rows.push(row); }
  return rows;
}

/**
 * CSV (RFC 4180) into rows of cells, for `/file.csv` content blocks. Quoted
 * fields keep delimiters, doubled quotes and line breaks; the delimiter (comma,
 * semicolon or tab) is detected; unquoted cells are trimmed; blank lines are
 * skipped; short rows are padded to the widest.
 */
export function csvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rows = parseCsv(clean, detectDelimiter(clean))
    .filter((r) => !(r.cells.length === 1 && !r.quoted[0] && r.cells[0]!.trim() === ''))
    .map((r) => r.cells.map((c, i) => (r.quoted[i] ? c : c.trim())));
  const width = Math.max(0, ...rows.map((r) => r.length));
  return rows.map((r) => [...r, ...Array<string>(width - r.length).fill('')]);
}

/**
 * Returns a copy of `text` with the task state at `pos` flipped between
 * ' ' and 'x'. Unchanged when the char at `pos` is not a task state.
 */
export function toggleTaskAt(text: string, pos: number): string {
  if (pos < 0 || pos >= text.length) return text;
  const ch = text[pos] as string;
  if (!TASK_STATES.includes(ch)) return text;
  const next = ch === ' ' ? 'x' : ' ';
  return text.slice(0, pos) + next + text.slice(pos + 1);
}

/** Offsets of the inner `[ ]` / `[x]` char for every task-list line. */
export function findTaskPositions(text: string): number[] {
  const lines = text.split('\n');
  const positions: number[] = [];
  let offset = 0;
  for (const line of lines) {
    const m = TASK_LINE_RE.exec(line);
    if (m) positions.push(offset + m[0].indexOf('[') + 1);
    offset += line.length + 1;
  }
  return positions;
}
