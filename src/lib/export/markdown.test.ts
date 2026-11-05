import { describe, expect, it } from 'vitest';
import { exportMarkdown } from './markdown';

describe('exportMarkdown', () => {
  it('keeps names that already carry a text extension', () => {
    expect(exportMarkdown({ name: 'Notes.md', text: '# a' })).toEqual({ name: 'Notes.md', text: '# a' });
    expect(exportMarkdown({ name: 'log.txt', text: 'x' }).name).toBe('log.txt');
    expect(exportMarkdown({ name: 'data.CSV', text: 'x' }).name).toBe('data.CSV');
  });

  it('appends .md to names without one', () => {
    expect(exportMarkdown({ name: 'Welcome', text: 'x' }).name).toBe('Welcome.md');
    expect(exportMarkdown({ name: 'draft.final', text: 'x' }).name).toBe('draft.final.md');
  });

  it('passes the text through unchanged', () => {
    const text = 'line one\r\nline two';
    expect(exportMarkdown({ name: 'a', text }).text).toBe(text);
  });
});
