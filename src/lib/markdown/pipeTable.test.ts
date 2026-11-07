import { describe, expect, it } from 'vitest';
import { cellRanges, findTable, formatTable } from './pipeTable';

const DOC = 'Intro.\n\n| Name | Words |\n|:--|--:|\n| Alice | 2,183 |\n| Bob | 9 |\n\nAfter.';
const lines = DOC.split('\n');

describe('pipe tables', () => {
  it('finds the table around a line, header to last row', () => {
    expect(findTable(lines, 4)).toEqual({ from: 2, to: 5 });
    expect(findTable(lines, 0)).toBeNull();
    expect(findTable(['a | b', 'not a table'], 0)).toBeNull();
  });

  it('formats columns to a common width, keeping alignment', () => {
    expect(formatTable(lines.slice(2, 6))).toEqual([
      '| Name  | Words |',
      '| :---- | ----: |',
      '| Alice | 2,183 |',
      '| Bob   |     9 |',
    ]);
  });

  it('pads short rows and keeps escaped pipes inside cells', () => {
    expect(formatTable(['| a | b |', '|---|---|', '| x \\| y |'])).toEqual([
      '| a      | b   |',
      '| ------ | --- |',
      '| x \\| y |     |',
    ]);
  });

  it('centred columns stay centred', () => {
    expect(formatTable(['|a|', '|:-:|', '|long text|'])).toEqual(['|     a     |', '| :-------: |', '| long text |']);
  });

  it('knows where each cell is on a line, for Tab and Shift-Tab', () => {
    expect(cellRanges('| Alice | 2,183 |')).toEqual([{ from: 2, to: 7 }, { from: 10, to: 15 }]);
    expect(cellRanges('|  |  |')).toEqual([{ from: 2, to: 2 }, { from: 5, to: 5 }]);
  });

  it('rows without the outer pipes are tables too', () => {
    expect(cellRanges('a | bb')).toEqual([{ from: 0, to: 1 }, { from: 4, to: 6 }]);
    expect(findTable(['a | b', '--|--', '1 | 2'], 2)).toEqual({ from: 0, to: 2 });
    expect(formatTable(['a | b', '--|--', '1 | 2'])).toEqual(['| a   | b   |', '| --- | --- |', '| 1   | 2   |']);
  });
});

describe('escaped pipes at the end of a row', () => {
  it('a row ending in an escaped pipe keeps its last cell', () => {
    const line = '| a | b \\|';
    expect(cellRanges(line).map((r) => line.slice(r.from, r.to))).toEqual(['a', 'b \\|']);
    expect(formatTable(['| A | B |', '|---|---|', line])[2]).toContain('b \\|');
  });
});
