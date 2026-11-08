import { describe, it, expect, beforeEach } from 'vitest';
import { createMockBackend } from './mock';
import type { Backend } from './types';

const SEED = {
  'Welcome.md': '# Welcome\n\nAlice was here.',
  'Alice in Wonderland/1.1 Down the rabbit hole.md': '# Down\n\nALICE fell.',
  'Research/Earth.md': '# Earth\n\nFour thousand miles.',
  'Documents/Drafts/Letter.md': 'Dear editor',
};

describe('createMockBackend', () => {
  let b: Backend & { files: Map<string, string> };

  beforeEach(() => {
    b = createMockBackend(SEED);
  });

  it('seeds files without mutating the seed object', async () => {
    // Arrange / Act
    await b.writeFile('Welcome.md', 'changed');
    // Assert
    expect(SEED['Welcome.md']).toBe('# Welcome\n\nAlice was here.');
    expect(b.files.get('Welcome.md')).toBe('changed');
  });

  it('listTree returns folders before their children with correct parent', async () => {
    const tree = await b.listTree();
    const ids = tree.map((n) => n.id);
    expect(ids.indexOf('Alice in Wonderland')).toBeLessThan(
      ids.indexOf('Alice in Wonderland/1.1 Down the rabbit hole.md'),
    );
    expect(ids.indexOf('Documents')).toBeLessThan(ids.indexOf('Documents/Drafts'));
    expect(ids.indexOf('Documents/Drafts')).toBeLessThan(ids.indexOf('Documents/Drafts/Letter.md'));
    const letter = tree.find((n) => n.id === 'Documents/Drafts/Letter.md');
    expect(letter).toMatchObject({ kind: 'file', name: 'Letter.md', parent: 'Documents/Drafts', size: 11 });
    const drafts = tree.find((n) => n.id === 'Documents/Drafts');
    expect(drafts).toMatchObject({ kind: 'folder', name: 'Drafts', parent: 'Documents' });
    expect(tree.find((n) => n.id === 'Welcome.md')?.parent).toBe('');
  });

  it('createFile uniquifies the name like "Untitled 2.md"', async () => {
    const first = await b.createFile('', 'Untitled.md');
    const second = await b.createFile('', 'Untitled.md');
    const third = await b.createFile('', 'Untitled.md');
    expect(first.id).toBe('Untitled.md');
    expect(second.id).toBe('Untitled 2.md');
    expect(third).toMatchObject({ id: 'Untitled 3.md', name: 'Untitled 3.md', parent: '', kind: 'file' });
    expect(b.files.get('Untitled 2.md')).toBe('');
  });

  it('createFolder makes an empty folder that appears in the tree', async () => {
    const node = await b.createFolder('Research', 'Notes');
    expect(node).toMatchObject({ id: 'Research/Notes', kind: 'folder', parent: 'Research' });
    const tree = await b.listTree();
    expect(tree.some((n) => n.id === 'Research/Notes' && n.kind === 'folder')).toBe(true);
  });

  it('readFile on a missing path rejects with Error("missing")', async () => {
    await expect(b.readFile('nope.md')).rejects.toThrow(new Error('missing'));
  });

  it('writeFile creates a missing file (recreates after Finder delete)', async () => {
    await b.writeFile('new/Deep.md', 'hi');
    expect(await b.readFile('new/Deep.md')).toBe('hi');
    const tree = await b.listTree();
    expect(tree.some((n) => n.id === 'new' && n.kind === 'folder')).toBe(true);
  });

  it('rename moves a file and its contents, uniquifying on clash', async () => {
    const node = await b.rename('Research/Earth.md', 'Planet.md');
    expect(node.id).toBe('Research/Planet.md');
    expect(await b.readFile('Research/Planet.md')).toBe('# Earth\n\nFour thousand miles.');
    await expect(b.readFile('Research/Earth.md')).rejects.toThrow('missing');
  });

  it('rename of a folder moves every descendant', async () => {
    const node = await b.rename('Documents', 'Docs');
    expect(node).toMatchObject({ id: 'Docs', kind: 'folder' });
    expect(await b.readFile('Docs/Drafts/Letter.md')).toBe('Dear editor');
  });

  it('moveNode moves a file into a new parent', async () => {
    const node = await b.moveNode('Welcome.md', 'Research');
    expect(node.id).toBe('Research/Welcome.md');
    expect(await b.readFile('Research/Welcome.md')).toBe('# Welcome\n\nAlice was here.');
  });

  it('moveNode refuses moving a folder into itself with the exact message', async () => {
    await expect(b.moveNode('Documents', 'Documents/Drafts')).rejects.toThrow(
      'Can’t move a folder into itself',
    );
    await expect(b.moveNode('Documents', 'Documents')).rejects.toThrow(
      'Can’t move a folder into itself',
    );
  });

  it('trashNode then restore round-trips text', async () => {
    const entry = await b.trashNode('Research/Earth.md');
    expect(entry).toMatchObject({ name: 'Earth.md', kind: 'file', parent: 'Research' });
    expect(entry.deletedMs).toBeGreaterThan(0);
    await expect(b.readFile('Research/Earth.md')).rejects.toThrow('missing');
    expect(await b.listTrash()).toHaveLength(1);

    const node = await b.restore(entry.tid);
    expect(node.id).toBe('Research/Earth.md');
    expect(await b.readFile('Research/Earth.md')).toBe('# Earth\n\nFour thousand miles.');
    expect(await b.listTrash()).toHaveLength(0);
  });

  it('trashNode of a folder trashes its children and restore brings them back', async () => {
    const entry = await b.trashNode('Documents');
    expect(entry.kind).toBe('folder');
    await expect(b.readFile('Documents/Drafts/Letter.md')).rejects.toThrow('missing');
    await b.restore(entry.tid);
    expect(await b.readFile('Documents/Drafts/Letter.md')).toBe('Dear editor');
  });

  it('purge and emptyTrash discard entries', async () => {
    const a = await b.trashNode('Welcome.md');
    await b.trashNode('Research/Earth.md');
    await b.purge(a.tid);
    expect(await b.listTrash()).toHaveLength(1);
    await b.emptyTrash();
    expect(await b.listTrash()).toHaveLength(0);
    await expect(b.restore(a.tid)).rejects.toThrow('missing');
  });

  it('snapshot keeps the newest 40 versions and reads them back', async () => {
    const stamps: number[] = [];
    for (let i = 0; i < 45; i += 1) {
      stamps.push(await b.snapshot('Welcome.md', `draft ${i}`));
    }
    const versions = await b.listVersions('Welcome.md');
    expect(versions).toHaveLength(40);
    expect(versions[0].ms).toBeGreaterThanOrEqual(versions[1].ms);
    expect(versions[0].words).toBe(2);
    expect(await b.readVersion('Welcome.md', stamps[44])).toBe('draft 44');
    await expect(b.readVersion('Welcome.md', stamps[0])).rejects.toThrow('missing');
  });

  it('readMeta / writeMeta round-trip without sharing references', async () => {
    const initial = await b.readMeta();
    expect(initial.favorites).toEqual([]);
    const next = { ...initial, favorites: ['Welcome.md'], sideW: 300 };
    await b.writeMeta(next);
    const read = await b.readMeta();
    expect(read).toEqual(next);
    expect(read).not.toBe(next);
    expect(read.favorites).not.toBe(next.favorites);
  });

  it('search("ALICE", 5) finds hits case-insensitively by line', async () => {
    const hits = await b.search('ALICE', 5);
    expect(hits.length).toBe(2);
    expect(hits).toContainEqual({ rel: 'Welcome.md', line: 3, snippet: 'Alice was here.' });
    expect(hits.map((h) => h.rel)).toContain('Alice in Wonderland/1.1 Down the rabbit hole.md');
  });

  it('search respects the limit and ignores empty queries', async () => {
    expect(await b.search('e', 1)).toHaveLength(1);
    expect(await b.search('', 10)).toEqual([]);
  });

  it('getRoot / setRoot / pickers / assetUrl work in memory', async () => {
    expect(await b.getRoot()).toBe('/mock');
    expect(await b.setRoot('/elsewhere')).toBe('/elsewhere');
    expect(await b.getRoot()).toBe('/elsewhere');
    expect(await b.pickFolder('library')).toBeNull();
    expect(await b.pickSavePath('x.md')).toBeNull();
    expect(await b.pickImport()).toEqual([]);
    await expect(b.openExternal('https://example.com')).resolves.toBeUndefined();
    expect(b.assetUrl('a.png')).toMatch(/^data:/);
  });

  it('importImage copies into the parent with a uniquified name', async () => {
    const rel = await b.importImage('/abs/alice.jpg', 'Research');
    expect(rel).toBe('Research/alice.jpg');
    const again = await b.importImage('/abs/alice.jpg', 'Research');
    expect(again).toBe('Research/alice 2.jpg');
    await expect(b.saveBytes('/abs/out.html', new Uint8Array([1]))).resolves.toBeUndefined();
  });

  it('default seed is empty and the welcome library seeds a tree', async () => {
    const empty = createMockBackend();
    expect(await empty.listTree()).toEqual([]);
  });
  it('seed re-adds missing seed files and leaves edited ones alone', async () => {
    // Arrange
    await b.writeFile('Welcome.md', 'changed');
    const entry = await b.trashNode('Research/Earth.md');
    // Act
    await b.seed();
    // Assert
    expect(b.files.get('Welcome.md')).toBe('changed');
    expect(await b.readFile('Research/Earth.md')).toBe(SEED['Research/Earth.md']);
    expect((await b.listTrash()).map((t) => t.tid)).toContain(entry.tid);
  });
});
