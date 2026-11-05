import { describe, expect, test } from 'vitest';
import { normalizeText, outline } from './outline';

describe('normalizeText', () => {
  test('strips a leading BOM and converts CRLF and CR to LF', () => {
    expect(normalizeText('﻿a\r\nb\rc')).toBe('a\nb\nc');
  });

  test('leaves clean text alone', () => {
    expect(normalizeText('a\nb')).toBe('a\nb');
  });
});

describe('outline', () => {
  test('returns headings with levels and offsets', () => {
    expect(outline('# A\n\ntext\n\n### C')).toEqual([
      { level: 1, text: 'A', offset: 0, length: 3 },
      { level: 3, text: 'C', offset: 11, length: 5 },
    ]);
  });

  test('works on CRLF input with offsets into the normalised text', () => {
    const result = outline('# A\r\n\r\n## B');
    expect(result.map((h) => h.level)).toEqual([1, 2]);
    expect(result).toEqual([
      { level: 1, text: 'A', offset: 0, length: 3 },
      { level: 2, text: 'B', offset: 5, length: 4 },
    ]);
  });

  test('ignores frontmatter and headings inside code fences', () => {
    const text = '---\ntitle: x\n---\n\n```\n# not a heading\n```\n\n## Real';
    expect(outline(text)).toEqual([{ level: 2, text: 'Real', offset: 43, length: 7 }]);
  });

  test('uses plain text for headings with inline markup', () => {
    expect(outline('## *Em* and `code`')[0]?.text).toBe('Em and code');
  });

  test('returns an empty array when there are no headings', () => {
    expect(outline('just a paragraph')).toEqual([]);
    expect(outline('')).toEqual([]);
  });
});
