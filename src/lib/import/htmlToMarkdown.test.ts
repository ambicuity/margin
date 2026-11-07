import { describe, expect, it } from 'vitest';
import { htmlToMarkdown } from './htmlToMarkdown';

describe('Word tables become pipe tables that keep every cell', () => {
  it('cells with several paragraphs, a list or a pipe stay on one row', () => {
    const html = '<table><tr><td><p>Name</p></td><td><p>Notes</p></td></tr>'
      + '<tr><td><p>Alice</p></td><td><p>First line</p><p>Second line</p></td></tr>'
      + '<tr><td><div>Bob</div></td><td><ul><li>one</li><li>two</li></ul></td></tr>'
      + '<tr><td><p>a | b</p></td><td>plain</td></tr></table>';
    const rows = htmlToMarkdown(html).trim().split('\n');
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.startsWith('|') && r.endsWith('|'))).toBe(true);
    expect(rows[2]).toMatch(/Alice.*First line<br>Second line/);
    expect(rows[3]).toMatch(/Bob.*one<br>two/);
    expect(rows[4]).toContain('a \\| b');
  });
});
