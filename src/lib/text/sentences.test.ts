import { describe, expect, test } from 'vitest';
import { sentenceWithin } from './sentences';

describe('sentenceWithin', () => {
  test('returns the sentence containing the offset', () => {
    expect(sentenceWithin('One. Two! Three?', 6)).toEqual([5, 9]);
  });

  test('returns the first sentence at offset zero', () => {
    expect(sentenceWithin('One. Two! Three?', 0)).toEqual([0, 4]);
  });

  test('returns the last sentence when the offset is at the end', () => {
    expect(sentenceWithin('One. Two! Three?', 16)).toEqual([10, 16]);
  });

  test('keeps closing quotes and ellipses with the sentence', () => {
    const text = 'He said "Go." Then left…';
    expect(sentenceWithin(text, 2)).toEqual([0, 13]);
    expect(sentenceWithin(text, 16)).toEqual([14, 24]);
  });

  test('a sentence may run over a line break', () => {
    const text = 'Short. A long one\nthat wraps. Next.';
    expect(sentenceWithin(text, 10)).toEqual([7, 29]);
  });

  test('nothing in empty text', () => {
    expect(sentenceWithin('', 0)).toBeNull();
  });
});
