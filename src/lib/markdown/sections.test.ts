import { describe, expect, it } from 'vitest';
import { outline } from './outline';
import { currentSectionIndex, moveSectionBefore, moveSectionStep, sectionRange } from './sections';

const DOC = '# Book\n\n## One\n\nFirst.\n\n### One A\n\nSub.\n\n## Two\n\nSecond.\n\n## Three\n\nThird.';
const entries = outline(DOC);
const titles = (text: string) => outline(text).map((e) => e.text);

describe('sections', () => {
  it('a section runs to the next heading of the same or higher level', () => {
    const one = entries.findIndex((e) => e.text === 'One');
    const { from, to } = sectionRange(entries, one, DOC);
    expect(DOC.slice(from, to)).toBe('## One\n\nFirst.\n\n### One A\n\nSub.\n\n');
  });

  it('knows which section the caret is in', () => {
    expect(currentSectionIndex(entries, 0)).toBe(0);
    expect(currentSectionIndex(entries, DOC.indexOf('Sub.'))).toBe(entries.findIndex((e) => e.text === 'One A'));
    expect(currentSectionIndex(outline('No headings'), 3)).toBe(-1);
  });

  it('moves a section with its subsections up and down among its siblings', () => {
    const one = entries.findIndex((e) => e.text === 'One');
    const down = moveSectionStep(DOC, entries, one, 1)!;
    expect(titles(down.text)).toEqual(['Book', 'Two', 'One', 'One A', 'Three']);
    const back = moveSectionStep(down.text, outline(down.text), outline(down.text).findIndex((e) => e.text === 'One'), -1)!;
    expect(back.text).toBe(DOC);
  });

  it('moving the last section (no final newline) keeps lines intact', () => {
    const three = entries.findIndex((e) => e.text === 'Three');
    const up = moveSectionStep(DOC, entries, three, -1)!;
    expect(titles(up.text)).toEqual(['Book', 'One', 'One A', 'Three', 'Two']);
    expect(up.text).toContain('Third.\n\n## Two');
    expect(up.text.endsWith('Second.')).toBe(true);
    expect(up.text.slice(up.offset).startsWith('## Three')).toBe(true);
  });

  it('cannot move past its parent or the ends', () => {
    expect(moveSectionStep(DOC, entries, entries.findIndex((e) => e.text === 'One'), -1)).toBeNull();
    expect(moveSectionStep(DOC, entries, entries.findIndex((e) => e.text === 'One A'), 1)).toBeNull();
    expect(moveSectionStep(DOC, entries, entries.findIndex((e) => e.text === 'Three'), 1)).toBeNull();
  });

  it('drag: moves a section before another heading, never into itself', () => {
    const one = entries.findIndex((e) => e.text === 'One');
    const three = entries.findIndex((e) => e.text === 'Three');
    const moved = moveSectionBefore(DOC, entries, three, entries[one]!.offset)!;
    expect(titles(moved.text)).toEqual(['Book', 'Three', 'One', 'One A', 'Two']);
    expect(moveSectionBefore(DOC, entries, one, entries[one + 1]!.offset)).toBeNull();
  });

  it('moving a section down past the last one', () => {
    const two = entries.findIndex((e) => e.text === 'Two');
    const down = moveSectionStep(DOC, entries, two, 1)!;
    expect(titles(down.text)).toEqual(['Book', 'One', 'One A', 'Three', 'Two']);
    expect(down.text).toContain('Third.\n\n## Two\n\nSecond.');
    expect(down.text.endsWith('Second.')).toBe(true);
  });

  it('down then up restores the document exactly, for every heading and ending', () => {
    for (const doc of [DOC, `${DOC}\n`]) {
      const list = outline(doc);
      list.forEach((entry, i) => {
        const down = moveSectionStep(doc, list, i, 1);
        if (!down) return;
        const after = outline(down.text);
        const j = after.findIndex((e) => e.offset === down.offset);
        expect(moveSectionStep(down.text, after, j, -1)?.text, `${entry.text} in ${JSON.stringify(doc.slice(-3))}`).toBe(doc);
      });
    }
  });

  it('an indented heading moves with its whole line (review #4)', () => {
    const doc = 'Intro.\n\n  ## B\n\nb.\n\n## C\n\nc.\n';
    const list = outline(doc);
    const b = list.findIndex((e) => e.text === 'B');
    expect(doc.slice(sectionRange(list, b, doc).from).startsWith('  ## B')).toBe(true);
    const moved = moveSectionStep(doc, list, b, 1)!;
    expect(moved.text).toBe('Intro.\n\n## C\n\nc.\n\n  ## B\n\nb.\n');
  });

  it('keeps a blank line between sections when the last one moves up (review #5)', () => {
    const doc = '# A\n\na\n\n# B\nb\n';
    const list = outline(doc);
    const moved = moveSectionStep(doc, list, 1, -1)!;
    expect(moved.text).toBe('# B\nb\n\n# A\n\na\n');
  });
});
