import { describe, expect, it } from 'vitest';
import { cleanSnippets, expandPlaceholders, snippetBefore, SNIPPETS_MAX } from './snippets';

describe('snippets', () => {
  it('cleaning keeps one-word abbreviations with text, unique, capped', () => {
    expect(cleanSnippets([
      { abbr: ' sig ', text: 'Best, Ritesh' },
      { abbr: 'sig', text: 'duplicate loses' },
      { abbr: 'two words', text: 'x' },
      { abbr: 'empty', text: '' },
      { abbr: 'a'.repeat(33), text: 'too long' },
      { abbr: ';addr', text: 'Main Street 1' },
      'not an object',
      { abbr: 'n', text: 5 },
    ])).toEqual([{ abbr: 'sig', text: 'Best, Ritesh' }, { abbr: ';addr', text: 'Main Street 1' }]);
    expect(cleanSnippets(Array.from({ length: 300 }, (_, i) => ({ abbr: `s${i}`, text: 'x' })))).toHaveLength(SNIPPETS_MAX);
    expect(cleanSnippets('nope' as never)).toEqual([]);
  });

  it('placeholders: {date}, {time}, and {cursor} where the caret goes', () => {
    const now = new Date(2026, 10, 7, 9, 5);
    expect(expandPlaceholders('Dated {date}.', now, 'en')).toEqual({ text: 'Dated November 7, 2026.', cursor: 23 });
    expect(expandPlaceholders('At {time}', now, 'en').text).toBe('At 9:05 AM');
    expect(expandPlaceholders('Dear {cursor},\n\nBest', now, 'en')).toEqual({ text: 'Dear ,\n\nBest', cursor: 5 });
    expect(expandPlaceholders('{date}', now, 'de').text).toBe('7. November 2026');
  });

  it('a snippet expands only where its abbreviation starts a word', () => {
    const list = [{ abbr: 'sig', text: 'S' }, { abbr: ';d', text: 'D' }, { abbr: 'brb', text: 'B' }];
    expect(snippetBefore('Thanks sig', 10, list)?.abbr).toBe('sig');
    expect(snippetBefore('sig', 3, list)?.abbr).toBe('sig');
    expect(snippetBefore('design', 6, list)).toBeNull();
    expect(snippetBefore('(;d', 3, list)?.abbr).toBe(';d');
    expect(snippetBefore('sig more', 3, list)?.abbr).toBe('sig');
    expect(snippetBefore('nothing', 7, list)).toBeNull();
  });
});
