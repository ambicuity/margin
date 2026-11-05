import { describe, expect, it } from 'vitest';
import { exportFileName } from './filename';

describe('exportFileName', () => {
  it('replaces a known document extension', () => {
    expect(exportFileName('Notes.md', 'html')).toBe('Notes.html');
    expect(exportFileName('Notes.txt', 'docx')).toBe('Notes.docx');
    expect(exportFileName('Data.csv', 'pdf')).toBe('Data.pdf');
  });

  it('appends when there is no extension', () => {
    expect(exportFileName('Welcome', 'md')).toBe('Welcome.md');
  });

  it('keeps dots that are not a document extension', () => {
    expect(exportFileName('v1.2 plan', 'html')).toBe('v1.2 plan.html');
  });

  it('falls back to a default name for empty input', () => {
    expect(exportFileName('   ', 'html')).toBe('Untitled.html');
  });
});
