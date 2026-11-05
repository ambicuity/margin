import { describe, expect, test } from 'vitest';
import { sanitizeName, splitExt, stripExt, uniqueName } from './names';

describe('splitExt', () => {
  test('splits base and dotted extension', () => {
    expect(splitExt('Earth.md')).toEqual(['Earth', '.md']);
  });

  test('returns an empty extension when there is no dot', () => {
    expect(splitExt('New Folder')).toEqual(['New Folder', '']);
  });

  test('uses the last dot for multi-dot names', () => {
    expect(splitExt('2.1 Pool of tears.md')).toEqual(['2.1 Pool of tears', '.md']);
  });

  test('treats a leading dot as part of the base', () => {
    expect(splitExt('.margin')).toEqual(['.margin', '']);
  });
});

describe('stripExt', () => {
  test('removes .md and .txt case-insensitively', () => {
    expect(stripExt('Earth.md')).toBe('Earth');
    expect(stripExt('Notes.TXT')).toBe('Notes');
  });

  test('leaves other extensions untouched', () => {
    expect(stripExt('data.csv')).toBe('data.csv');
    expect(stripExt('Folder')).toBe('Folder');
  });
});

describe('uniqueName', () => {
  test('returns base plus ext when unused', () => {
    expect(uniqueName([], 'Untitled', '.md')).toBe('Untitled.md');
  });

  test('appends an incrementing number with case-insensitive comparison', () => {
    // Arrange
    const existing = ['Untitled.md', 'untitled 2.md'];

    // Act
    const name = uniqueName(existing, 'Untitled', '.md');

    // Assert
    expect(name).toBe('Untitled 3.md');
  });

  test('does not mutate the existing list', () => {
    // Arrange
    const existing = ['New Folder'];
    const snapshot = [...existing];

    // Act
    uniqueName(existing, 'New Folder', '');

    // Assert
    expect(existing).toEqual(snapshot);
  });
});

describe('sanitizeName', () => {
  test('replaces slashes and colons with dashes and trims', () => {
    expect(sanitizeName('  a/b:c  ')).toBe('a-b-c');
  });
});
