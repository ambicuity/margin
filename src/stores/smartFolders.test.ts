import { describe, expect, it } from 'vitest';
import type { Node } from '../lib/backend';
import { filesIn, isSmartCwd } from './librarySelectors';
import { addSmartFolder, cleanSmartFolders, removeSmartFolder, SMART_PREFIX } from './smartFolders';

const file = (id: string, modifiedMs = 0): Node => ({ id, kind: 'file', name: id.split('/').pop()!, parent: id.includes('/') ? id.split('/')[0]! : '', modifiedMs, createdMs: 0, size: 0 });

describe('smart folder list', () => {
  it('cleans what comes from meta.json: drops bad entries, duplicates and over-long text', () => {
    const raw = [
      { name: 'Open tasks', query: '[ ]' },
      { name: 'Open tasks', query: 'dup' },
      { name: '', query: 'x' },
      { name: 'No query', query: '  ' },
      { name: 5, query: 'x' },
      'nonsense',
      { name: 'x'.repeat(200), query: 'q'.repeat(2000) },
    ];
    const clean = cleanSmartFolders(raw);
    expect(clean.map((f) => f.name)).toEqual(['Open tasks', 'x'.repeat(60)]);
    expect(clean[1]!.query).toHaveLength(500);
    expect(cleanSmartFolders(null)).toEqual([]);
  });

  it('adds with a unique name and removes by name, without changing the old list', () => {
    const one = addSmartFolder([], 'Drafts', '#draft');
    expect(one).toEqual({ list: [{ name: 'Drafts', query: '#draft' }], name: 'Drafts' });
    const two = addSmartFolder(one.list, 'Drafts', '#draft -#done');
    expect(two.name).toBe('Drafts 2');
    expect(one.list).toHaveLength(1);
    expect(removeSmartFolder(two.list, 'Drafts')).toEqual([{ name: 'Drafts 2', query: '#draft -#done' }]);
  });
});

describe('smart folder view', () => {
  const nodes = [file('a.md', 3), file('Notes/b.md', 2), file('c.md', 1), file('pic.png', 4)];
  const texts = { 'a.md': '- [ ] call Sam', 'Notes/b.md': 'nothing open #work', 'c.md': '- [ ] write #work' };
  const state = { root: '/r', nodes, trash: [], tagsMeta: {}, smartFolders: [{ name: 'Work tasks', query: '[ ] #work' }, { name: 'Open', query: '[ ]' }] };

  it('lists every document in the library matching the saved query, sorted', () => {
    expect(isSmartCwd(`${SMART_PREFIX}Open`)).toBe(true);
    expect(filesIn(state, `${SMART_PREFIX}Open`, 'modified', '', texts).map((n) => n.id)).toEqual(['a.md', 'c.md']);
    expect(filesIn(state, `${SMART_PREFIX}Work tasks`, 'name', '', texts).map((n) => n.id)).toEqual(['c.md']);
  });

  it('the filter narrows a smart folder further', () => {
    expect(filesIn(state, `${SMART_PREFIX}Open`, 'modified', 'sam', texts).map((n) => n.id)).toEqual(['a.md']);
  });

  it('an unknown smart folder is empty', () => {
    expect(filesIn(state, `${SMART_PREFIX}Gone`, 'modified', '', texts)).toEqual([]);
  });
});

describe('smart folder names at the length limit', () => {
  it('a long name gets a distinct number that still fits', () => {
    const long = 'x'.repeat(80);
    const first = addSmartFolder([], long, 'a');
    const second = addSmartFolder(first.list, long, 'b');
    expect(second.name).not.toBe(first.name);
    expect(second.name.length).toBeLessThanOrEqual(60);
    expect(cleanSmartFolders(second.list)).toHaveLength(2);
  });
});
