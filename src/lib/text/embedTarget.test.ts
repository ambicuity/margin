import { describe, expect, it } from 'vitest';
import { embedTarget } from './embedTarget';

describe('embedTarget', () => {
  const text = 'First line.\nSecond line.\nThird.';
  it('inside a line, the start of the next line', () => {
    expect(embedTarget(text, 15)).toBe(25);
  });
  it('at the start of a line, right there', () => {
    expect(embedTarget(text, 12)).toBe(12);
  });
  it('on the last line or past the end, the end of the text', () => {
    expect(embedTarget(text, 28)).toBe(text.length);
    expect(embedTarget(text, 999)).toBe(text.length);
    expect(embedTarget('', 0)).toBe(0);
  });
});
