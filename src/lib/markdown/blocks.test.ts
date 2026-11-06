import { describe, expect, test } from 'vitest';
import { csvRows, findTaskPositions, toggleTaskAt } from './blocks';

describe('csvRows', () => {
  test('splits rows and trims cells', () => {
    expect(csvRows('Element, Symbol\nHydrogen ,H\n')).toEqual([
      ['Element', 'Symbol'],
      ['Hydrogen', 'H'],
    ]);
  });

  test('skips blank lines and handles CRLF', () => {
    expect(csvRows('a,b\r\n\r\n1,2\r\n   \r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  test('returns empty array for empty text', () => {
    expect(csvRows('')).toEqual([]);
    expect(csvRows('  \n ')).toEqual([]);
  });
});

describe('toggleTaskAt', () => {
  test('flips a space to x', () => {
    expect(toggleTaskAt('- [ ] task', 3)).toBe('- [x] task');
  });

  test('flips x and X to a space', () => {
    expect(toggleTaskAt('- [x] task', 3)).toBe('- [ ] task');
    expect(toggleTaskAt('- [X] task', 3)).toBe('- [ ] task');
  });

  test('returns text unchanged when char is not a task state', () => {
    const text = '- [ ] task';
    expect(toggleTaskAt(text, 0)).toBe(text);
    expect(toggleTaskAt(text, 99)).toBe(text);
    expect(toggleTaskAt(text, -1)).toBe(text);
  });

  test('does not mutate the input', () => {
    const text = '- [ ] task';
    toggleTaskAt(text, 3);
    expect(text).toBe('- [ ] task');
  });
});

describe('findTaskPositions', () => {
  test('returns the offset of the inner char for each task line', () => {
    const text = '# T\n\n- [ ] one\n- [x] two\n  * [X] nested\n1. [ ] ordered\n- plain';
    expect(findTaskPositions(text)).toEqual([8, 18, 30, 44]);
    for (const pos of findTaskPositions(text)) expect(' xX').toContain(text[pos]);
  });

  test('works with CRLF line endings', () => {
    const text = '- [ ] a\r\n- [x] b';
    expect(findTaskPositions(text)).toEqual([3, 12]);
  });

  test('returns an empty array when there are no tasks', () => {
    expect(findTaskPositions('hello\n- item')).toEqual([]);
  });
});

describe('csvRows (RFC 4180)', () => {
  it('keeps commas, quotes and line breaks inside quoted fields', () => {
    expect(csvRows('name,note\n"Smith, Jane","She said ""hi"""\n"Two\nlines",x')).toEqual([
      ['name', 'note'],
      ['Smith, Jane', 'She said "hi"'],
      ['Two\nlines', 'x'],
    ]);
  });

  it('detects semicolon and tab separated files', () => {
    expect(csvRows('a;b;c\n1;2,5;3')).toEqual([['a', 'b', 'c'], ['1', '2,5', '3']]);
    expect(csvRows('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('handles CRLF, a BOM, blank lines and ragged rows', () => {
    expect(csvRows('\uFEFFa,b\r\n\r\n1\r\n2,3,4\r\n')).toEqual([['a', 'b', ''], ['1', '', ''], ['2', '3', '4']]);
  });

  it('an empty file has no rows', () => {
    expect(csvRows('')).toEqual([]);
    expect(csvRows('\n\n')).toEqual([]);
  });
});

