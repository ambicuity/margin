// Table formulas: a cell like =SUM(above) shows its result in the preview and
// in exports; the Markdown keeps the formula. Functions: SUM, AVERAGE, COUNT,
// MIN, MAX over `above` (the column, below the header) or `left` (the row).
// Rows are evaluated top to bottom, so totals can build on subtotals. Results
// keep the inputs' style: thousands separators, currency or %, decimals.

import type { Root, Table, TableCell } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';

const FORMULA_RE = /^=\s*(SUM|AVERAGE|AVG|COUNT|MIN|MAX)\s*\(\s*(ABOVE|LEFT)\s*\)$/i;
const NUMBER_RE = /^(-)?([$€£¥])?\s*(-)?(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(%)?$/;
const EMPTY = '–';

interface Parsed {
  value: number;
  decimals: number;
  grouped: boolean;
  currency: string;
  percent: boolean;
}

function parseNumber(text: string): Parsed | null {
  const m = NUMBER_RE.exec(text.trim());
  if (!m) return null;
  const digits = m[4]!;
  const value = Number(digits.replace(/,/g, '')) * (m[1] || m[3] ? -1 : 1);
  if (!Number.isFinite(value)) return null;
  return { value, decimals: digits.split('.')[1]?.length ?? 0, grouped: digits.includes(','), currency: m[2] ?? '', percent: m[5] === '%' };
}

const AGGREGATES: Record<string, (v: number[]) => number> = {
  SUM: (v) => v.reduce((a, b) => a + b, 0),
  AVERAGE: (v) => v.reduce((a, b) => a + b, 0) / v.length,
  COUNT: (v) => v.length,
  MIN: (v) => Math.min(...v),
  MAX: (v) => Math.max(...v),
};

function decimalsFor(fn: string, value: number, inputs: Parsed[]): number {
  if (fn === 'COUNT') return 0;
  const given = Math.max(0, ...inputs.map((p) => p.decimals));
  if (fn !== 'AVERAGE') return given;
  const needed = (Number(value.toFixed(2)).toString().split('.')[1] ?? '').length;
  return Math.max(given, needed);
}

/** The text a formula cell shows, or null when `formula` isn't one. */
export function evaluateFormula(formula: string, range: readonly string[]): string | null {
  const m = FORMULA_RE.exec(formula.trim());
  if (!m) return null;
  const fn = m[1]!.toUpperCase() === 'AVG' ? 'AVERAGE' : m[1]!.toUpperCase();
  const inputs = range.map(parseNumber).filter((p): p is Parsed => p !== null);
  if (inputs.length === 0 && fn !== 'SUM' && fn !== 'COUNT') return EMPTY;
  const value = AGGREGATES[fn]!(inputs.map((p) => p.value));
  const decimals = decimalsFor(fn, value, inputs);
  const grouped = fn !== 'COUNT' && inputs.some((p) => p.grouped);
  const abs = Math.abs(value);
  const number = grouped
    ? abs.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : abs.toFixed(decimals);
  const same = (key: 'currency' | 'percent') => fn !== 'COUNT' && inputs.length > 0 && inputs.every((p) => p[key] === inputs[0]![key]);
  const currency = same('currency') ? inputs[0]!.currency : '';
  const percent = same('percent') && inputs[0]!.percent ? '%' : '';
  // Float noise (-0.1 - 0.2 + 0.3) rounds to zero: no minus on a shown zero.
  const negative = value < 0 && /[1-9]/.test(number);
  return `${negative ? '-' : ''}${currency}${number}${percent}`;
}

function evaluateTable(table: Table): void {
  const grid = table.children.map((row) => row.children.map((cell) => toString(cell)));
  table.children.forEach((row, r) => {
    row.children.forEach((cell: TableCell, c) => {
      const m = FORMULA_RE.exec(grid[r]![c]!.trim());
      if (!m) return;
      const range = m[2]!.toUpperCase() === 'ABOVE'
        ? grid.slice(1, r).map((cells) => cells[c] ?? '')
        : grid[r]!.slice(0, c);
      const result = evaluateFormula(grid[r]![c]!, range);
      if (result === null) return;
      grid[r]![c] = result;
      cell.children = [{ type: 'text', value: result }];
    });
  });
}

/** Evaluates every formula cell in `tree`'s tables (rendering and Word export). */
export function evaluateTableFormulas(tree: Root): void {
  visit(tree, 'table', (node: Table) => evaluateTable(node));
}

/** The same, as a remark plugin for the render pipeline. */
export function remarkTableFormulas() {
  return (tree: Root): void => evaluateTableFormulas(tree);
}
