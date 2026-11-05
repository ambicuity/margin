// Plain-text helpers for Markdown content blocks: CSV tables and task lists.

const TASK_LINE_RE = /^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s/;
const TASK_STATES = ' xX';

/** Splits CSV text into rows of trimmed cells, skipping blank lines. */
export function csvRows(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => line.split(',').map((cell) => cell.trim()));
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
