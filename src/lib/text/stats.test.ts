import { describe, expect, it } from 'vitest';
import { textStats } from './stats';

describe('textStats', () => {
  it('counts an ordinary passage', () => {
    const s = textStats('# Title\n\nOne sentence here. Another one!\n\nA second paragraph?');
    expect(s).toMatchObject({ words: 9, sentences: 3, paragraphs: 2, readingMinutes: 1 });
  });

  it('counts characters with and without spaces, ignoring line breaks', () => {
    const s = textStats('ab c\nd');
    expect(s.characters).toBe(5);
    expect(s.charactersNoSpaces).toBe(4);
  });

  it('a paragraph without a full stop is still a sentence; headings are not', () => {
    expect(textStats('## Heading\n\nNo full stop at the end').sentences).toBe(1);
  });

  it('list items and quotes are prose; code is not', () => {
    const s = textStats('- First item.\n- Second item.\n\n> Quoted line.\n\n```\nnot. counted. here.\n```');
    expect(s.sentences).toBe(3);
    expect(s.paragraphs).toBe(2);
  });

  it('does not split on decimals, ellipses inside words or common abbreviations', () => {
    expect(textStats('It cost 3.50 dollars, e.g. a lot. Then Mr. Smith left…').sentences).toBe(2);
  });

  it('is empty for empty or whitespace-only text', () => {
    expect(textStats('  \n\n ')).toEqual({
      words: 0, characters: 0, charactersNoSpaces: 0, sentences: 0, paragraphs: 0, readingMinutes: 0,
    });
  });

  it('counts paragraphs and sentences in any script, including CJK punctuation (review #3)', () => {
    expect(textStats('Привет, мир. Как дела?\n\nВторой абзац')).toMatchObject({ sentences: 3, paragraphs: 2 });
    expect(textStats('今日は晴れです。明日は雨ですか？')).toMatchObject({ sentences: 2, paragraphs: 1 });
  });

  it('an underlined (setext) title is a heading, not a paragraph', () => {
    expect(textStats('My Title\n========\n\nBody text.')).toMatchObject({ paragraphs: 1, sentences: 1 });
  });

  it('skips YAML frontmatter', () => {
    expect(textStats('---\ntitle: Draft\ntags: [a]\n---\n\nOnly this.')).toMatchObject({ paragraphs: 1, sentences: 1 });
  });

  it('counts an emoji as one character', () => {
    expect(textStats('Hi 👋').characters).toBe(4);
    expect(textStats('Hi 👋').charactersNoSpaces).toBe(3);
  });
});
