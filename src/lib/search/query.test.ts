import { describe, expect, it } from 'vitest';
import { compileQuery, type SearchDoc } from './query';

const doc = (name: string, text: string, tags: string[] = []): SearchDoc => ({ name, text, tags });
const DOCS = [
  doc('Trip to Rome.md', 'We flew to Rome in May. The pasta was great.\n- [ ] book hotel\n- [x] pack', ['travel']),
  doc('Novel draft.md', 'Chapter one. The detective walked into the rain, thinking about the case.', ['draft', 'fiction']),
  doc('Groceries.md', 'Milk, eggs, pasta.\n- [x] milk', []),
  doc('Meeting notes.md', 'Discussed the budget and the hiring plan with Rome office.', ['work']),
];
const names = (query: string): string[] => DOCS.filter(compileQuery(query).matches).map((d) => d.name);

describe('search query language', () => {
  it('an empty query matches everything', () => {
    expect(names('  ')).toHaveLength(4);
  });

  it('words must all appear, in the name or the text, ignoring case', () => {
    expect(names('pasta rome')).toEqual(['Trip to Rome.md']);
    expect(names('NOVEL')).toEqual(['Novel draft.md']);
  });

  it('"exact phrase"', () => {
    expect(names('"the pasta was"')).toEqual(['Trip to Rome.md']);
    expect(names('"pasta was the"')).toEqual([]);
  });

  it('-exclude a word, a phrase or a tag', () => {
    expect(names('pasta -rome')).toEqual(['Groceries.md']);
    expect(names('rome -"rome office"')).toEqual(['Trip to Rome.md']);
    expect(names('rome -#travel')).toEqual(['Meeting notes.md']);
  });

  it('OR between words', () => {
    expect(names('detective OR budget')).toEqual(['Novel draft.md', 'Meeting notes.md']);
    expect(names('pasta milk OR hotel')).toEqual(['Trip to Rome.md', 'Groceries.md']);
  });

  it('name: looks only at the file name', () => {
    expect(names('name:rome')).toEqual(['Trip to Rome.md']);
    expect(names('name:"meeting notes"')).toEqual(['Meeting notes.md']);
  });

  it('#tag matches whole tags', () => {
    expect(names('#draft')).toEqual(['Novel draft.md']);
    expect(names('#dra')).toEqual([]);
  });

  it('NEAR(a, b, n): both words within n words of each other (10 by default)', () => {
    expect(names('NEAR(detective, rain)')).toEqual(['Novel draft.md']);
    expect(names('NEAR(detective, case, 3)')).toEqual([]);
    expect(names('NEAR(detective, case, 8)')).toEqual(['Novel draft.md']);
    expect(names('near(budget, hiring)')).toEqual(['Meeting notes.md']);
  });

  it('[ ] finds open tasks and [x] done ones', () => {
    expect(names('[ ]')).toEqual(['Trip to Rome.md']);
    expect(names('[x]')).toEqual(['Trip to Rome.md', 'Groceries.md']);
    expect(names('[x] -[ ]')).toEqual(['Groceries.md']);
  });

  it('broken syntax degrades to plain words instead of failing', () => {
    expect(names('"pasta')).toEqual(['Trip to Rome.md', 'Groceries.md']);
    expect(names('NEAR(detective')).toEqual(['Novel draft.md']);
    expect(names('OR')).toHaveLength(4);
    expect(names('-')).toHaveLength(4);
  });

  it('describes the query for empty states', () => {
    expect(compileQuery('pasta -rome').isEmpty).toBe(false);
    expect(compileQuery('').isEmpty).toBe(true);
  });
});

describe('search edge cases', () => {
  it('NEAR(a, a) needs the word twice', () => {
    expect(compileQuery('NEAR(rome, rome)').matches(doc('a.md', 'Rome only once'))).toBe(false);
    expect(compileQuery('NEAR(rome, rome, 3)').matches(doc('a.md', 'Rome and Rome'))).toBe(true);
  });

  it('an empty phrase is ignored, not searched for as a quote', () => {
    expect(compileQuery('""').isEmpty).toBe(true);
    expect(names('"" pasta')).toEqual(['Trip to Rome.md', 'Groceries.md']);
  });

  it('the same document matched again gives the same answer (prepared once)', () => {
    const q = compileQuery('pasta');
    const d = DOCS[0]!;
    expect([q.matches(d), q.matches(d), compileQuery('rome').matches(d)]).toEqual([true, true, true]);
  });
});
