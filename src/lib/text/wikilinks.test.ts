import { describe, expect, test } from 'vitest';
import { backlinksFor, extractWikilinks, rankSuggestions, resolveWikilink } from './wikilinks';

describe('extractWikilinks', () => {
  test('returns the inner names of every wikilink in order', () => {
    expect(extractWikilinks('See [[Earth]] and [[Pool of tears]] and [[Earth]]')).toEqual([
      'Earth',
      'Pool of tears',
      'Earth',
    ]);
  });

  test('ignores unclosed or multi-line brackets', () => {
    expect(extractWikilinks('[[open\nline]] and [[ok]]')).toEqual(['ok']);
  });
});

describe('resolveWikilink', () => {
  test('resolves ignoring case and extension', () => {
    // Arrange
    const files = [{ id: 'r/Earth.md', name: 'Earth.md' }];

    // Act
    const id = resolveWikilink('earth', files);

    // Assert
    expect(id).toBe('r/Earth.md');
  });

  test('resolves when the link itself carries an extension', () => {
    expect(resolveWikilink('Earth.MD', [{ id: 'x', name: 'earth.txt' }])).toBe('x');
  });

  test('returns null when no file matches', () => {
    expect(resolveWikilink('Mars', [{ id: 'x', name: 'Earth.md' }])).toBeNull();
  });
});

describe('rankSuggestions', () => {
  test('ranks a name-prefix match above a substring match', () => {
    // Arrange
    const files = [
      { id: 'a', name: '2.1 Pool of tears.md' },
      { id: 'b', name: 'Earth.md' },
    ];

    // Act
    const result = rankSuggestions('Ear', files);

    // Assert
    expect(result[0]?.name).toBe('Earth.md');
    expect(result.map((f) => f.id)).toEqual(['b', 'a']);
  });

  test('ranks word-start matches between prefix and substring matches', () => {
    // Arrange
    const files = [
      { id: 'sub', name: 'Bearing.md' },
      { id: 'word', name: 'Planet Earth.md' },
      { id: 'prefix', name: 'Earth.md' },
    ];

    // Act
    const ids = rankSuggestions('ear', files).map((f) => f.id);

    // Assert
    expect(ids).toEqual(['prefix', 'word', 'sub']);
  });

  test('keeps input order for ties and excludes the given id', () => {
    // Arrange
    const files = [
      { id: '1', name: 'Earth one.md' },
      { id: '2', name: 'Earth two.md' },
      { id: '3', name: 'Earth three.md' },
    ];

    // Act
    const ids = rankSuggestions('earth', files, '2').map((f) => f.id);

    // Assert
    expect(ids).toEqual(['1', '3']);
  });

  test('returns at most six results', () => {
    // Arrange
    const files = Array.from({ length: 10 }, (_, i) => ({ id: String(i), name: `Earth ${i}.md` }));

    // Act
    const result = rankSuggestions('earth', files);

    // Assert
    expect(result).toHaveLength(6);
  });

  test('returns every file except the excluded one when the query is empty', () => {
    const files = [
      { id: 'a', name: 'A.md' },
      { id: 'b', name: 'B.md' },
    ];
    expect(rankSuggestions('', files, 'a').map((f) => f.id)).toEqual(['b']);
  });
});

describe('backlinksFor', () => {
  test('finds files linking by wikilink case-insensitively or embedding by /name', () => {
    // Arrange
    const doc = { id: 'earth', name: 'Earth.md' };
    const files = [
      { id: 'earth', name: 'Earth.md', text: '[[Earth]] self link' },
      { id: 'a', name: 'A.md', text: 'see [[earth]]' },
      { id: 'b', name: 'B.md', text: 'intro\n/Earth.md\nend' },
      { id: 'c', name: 'C.md', text: 'path /Earth.md inline' },
      { id: 'd', name: 'D.md', text: 'nothing here' },
    ];

    // Act
    const ids = backlinksFor(doc, files);

    // Assert
    expect(ids).toEqual(['a', 'b']);
  });

  test('matches an embed line with surrounding whitespace or CRLF', () => {
    const doc = { id: 'e', name: 'Earth.md' };
    const files = [{ id: 'x', name: 'X.md', text: 'a\r\n  /earth.md  \r\nb' }];
    expect(backlinksFor(doc, files)).toEqual(['x']);
  });
});
