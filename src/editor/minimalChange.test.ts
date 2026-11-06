import { describe, expect, it } from 'vitest';
import { minimalChange } from './useEditorView';

const apply = (text: string, c: { from: number; to: number; insert: string }): string =>
  text.slice(0, c.from) + c.insert + text.slice(c.to);

describe('minimalChange', () => {
  it('covers only the changed part', () => {
    expect(minimalChange('abc', 'aXbc')).toEqual({ from: 1, to: 1, insert: 'X' });
    expect(minimalChange('abcdef', 'abef')).toEqual({ from: 2, to: 4, insert: '' });
    expect(minimalChange('same', 'same')).toEqual({ from: 4, to: 4, insert: '' });
  });

  it('handles empty text, total replacement and repeated characters', () => {
    expect(minimalChange('', 'new')).toEqual({ from: 0, to: 0, insert: 'new' });
    expect(minimalChange('old', '')).toEqual({ from: 0, to: 3, insert: '' });
    expect(minimalChange('abc', 'xyz')).toEqual({ from: 0, to: 3, insert: 'xyz' });
    // Prefix and suffix must not overlap: 'aa' → 'aaa' is one inserted 'a'.
    const c = minimalChange('aa', 'aaa');
    expect(c.to - c.from).toBe(0);
    expect(apply('aa', c)).toBe('aaa');
  });

  it('always turns the old text into the new text', () => {
    let seed = 7;
    const rand = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2 ** 31; return seed % n; };
    const word = (): string => Array.from({ length: rand(6) }, () => 'ab\n'[rand(3)]).join('');
    for (let i = 0; i < 2000; i++) {
      const before = word() + word() + word();
      const after = word() + word() + word();
      expect(apply(before, minimalChange(before, after))).toBe(after);
    }
  });
});
