import { describe, expect, it } from 'vitest';
import { evaluateFormula } from './tableFormulas';
import { renderMarkdown } from './render';

const opts = { files: [], imageUrl: () => null, embed: () => null };
const cells = (html: string) => [...html.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m) => m[1]);

describe('table formulas', () => {
  it('SUM, AVERAGE, COUNT, MIN and MAX over the cells above', () => {
    const column = ['2,183', '2,091', '1,654'];
    expect(evaluateFormula('=SUM(above)', column)).toBe('5,928');
    expect(evaluateFormula('=average(above)', column)).toBe('1,976');
    expect(evaluateFormula('=COUNT(above)', [...column, 'n/a'])).toBe('3');
    expect(evaluateFormula('=MIN(above)', column)).toBe('1,654');
    expect(evaluateFormula('= MAX( above )', column)).toBe('2,183');
  });

  it('keeps the style of the inputs: currency, percent, decimals', () => {
    expect(evaluateFormula('=SUM(above)', ['$1,200.50', '$99.5'])).toBe('$1,300.00');
    expect(evaluateFormula('=AVERAGE(above)', ['10%', '15%'])).toBe('12.5%');
    expect(evaluateFormula('=SUM(above)', ['0.1', '0.2'])).toBe('0.3');
    expect(evaluateFormula('=SUM(above)', ['-5', '3'])).toBe('-2');
  });

  it('an empty range shows a dash; anything else is left as written', () => {
    expect(evaluateFormula('=AVERAGE(above)', ['x'])).toBe('–');
    expect(evaluateFormula('=SUM(above)', [])).toBe('0');
    expect(evaluateFormula('=MEDIAN(above)', ['1'])).toBeNull();
    expect(evaluateFormula('plain', ['1'])).toBeNull();
  });

  it('works in the rendered table, down columns and along rows, top to bottom', () => {
    const md = '| Item | Q1 | Q2 | Year |\n|---|--:|--:|--:|\n| A | 10 | 20 | =SUM(left) |\n| B | 5 | 7 | =SUM(left) |\n| Total | =SUM(above) | =SUM(above) | =SUM(above) |';
    expect(cells(renderMarkdown(md, opts))).toEqual(['A', '10', '20', '30', 'B', '5', '7', '12', 'Total', '15', '27', '42']);
  });
});

describe('formula signs', () => {
  it('a sum that is zero but for float noise shows no minus', () => {
    expect(evaluateFormula('=SUM(above)', ['-0.1', '-0.2', '0.3'])).toBe('0.0');
    expect(evaluateFormula('=SUM(above)', ['-0.1', '-0.2'])).toBe('-0.3');
  });
});
