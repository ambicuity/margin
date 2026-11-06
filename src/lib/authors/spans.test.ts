import { describe, expect, it } from 'vitest';
import { authorsFileFor, normalizeSpans, spansFor, textHash } from './spans';

describe('authorship spans', () => {
  it('round-trips spans for the text they were saved with', () => {
    const text = 'Mine. Pasted from a book. Mine again.';
    const json = authorsFileFor(text, [{ from: 6, to: 25, author: 'reference' }]);
    expect(spansFor(json, text)).toEqual([{ from: 6, to: 25, author: 'reference' }]);
  });

  it('drops every mark when the text changed outside Margin', () => {
    const json = authorsFileFor('original text', [{ from: 0, to: 8, author: 'ai' }]);
    expect(spansFor(json, 'original text, edited elsewhere')).toEqual([]);
  });

  it('ignores damaged or foreign files', () => {
    expect(spansFor('{not json', 'x')).toEqual([]);
    expect(spansFor(JSON.stringify({ version: 1, hash: textHash('x'), spans: [{ from: 0, to: 1, author: 'robot' }] }), 'x')).toEqual([]);
  });

  it('merges touching spans by the same author and clamps to the document', () => {
    expect(normalizeSpans([
      { from: 5, to: 9, author: 'ai' }, { from: 0, to: 5, author: 'ai' }, { from: 9, to: 99, author: 'reference' },
    ], 12)).toEqual([{ from: 0, to: 9, author: 'ai' }, { from: 9, to: 12, author: 'reference' }]);
  });
});
