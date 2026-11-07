import { describe, expect, it } from 'vitest';
import { normalizeTitle } from './titleCommit';

describe('normalizeTitle', () => {
  it('keeps a name that already ends in a document extension', () => {
    expect(normalizeTitle('Earth.md', 'Earth.md')).toBe('Earth.md');
    expect(normalizeTitle(' Notes.txt ', 'Earth.md')).toBe('Notes.txt');
  });

  it('adds the document’s own extension when the name has none', () => {
    expect(normalizeTitle('Mars', 'Earth.md')).toBe('Mars.md');
    expect(normalizeTitle('Data', 'Table.csv')).toBe('Data.csv');
  });

  it('a dot in the title is not an extension: the document stays Markdown', () => {
    expect(normalizeTitle('Chapter 1.2', 'Earth.md')).toBe('Chapter 1.2.md');
    expect(normalizeTitle('v2.final', 'Earth.md')).toBe('v2.final.md');
  });

  it('never makes a hidden file, and replaces path characters', () => {
    expect(normalizeTitle('.secret', 'Earth.md')).toBe('secret.md');
    expect(normalizeTitle('a/b:c', 'Earth.md')).toBe('a-b-c.md');
  });

  it('blank (or only dots) means keep the current name', () => {
    expect(normalizeTitle('   ', 'Earth.md')).toBe('');
    expect(normalizeTitle('..', 'Earth.md')).toBe('');
  });
});
