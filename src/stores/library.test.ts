import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../lib/backend';
import type { Backend, Node } from '../lib/backend';
import type { MockBackend } from '../lib/backend/mock';
import { initialEditorState, useEditor } from './editor';
import {
  backlinks, filesIn, foldersIn, initialLibraryState, pathOf, tagCounts, useLibrary,
} from './library';
import { initialViewState, useView } from './view';

const WELCOME = 'Welcome.md';
const EARTH = 'Research/Earth.md';
const ALICE_DIR = 'Alice in Wonderland';
const RABBIT = 'Alice in Wonderland/1.2 The white rabbit.md';

let backend: MockBackend;

const names = (nodes: Node[]): string[] => nodes.map((n) => n.name);

function withStamps(b: Backend, stamps: Record<string, number>): Backend {
  return {
    ...b,
    listTree: async () => (await b.listTree()).map((n) => ({ ...n, modifiedMs: stamps[n.id] ?? 0 })),
  };
}

describe('useLibrary', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    backend = createMockBackend(WELCOME_LIBRARY);
    setBackendForTests(backend);
    useLibrary.setState({ ...initialLibraryState });
    useEditor.setState({ ...initialEditorState });
    useView.setState({ ...initialViewState });
  });

  afterEach(() => {
    vi.clearAllTimers();
    setBackendForTests(null);
  });

  it('load reads the tree, meta and trash, and restores cwd when it still exists', async () => {
    backend.meta.cwd = 'Research';
    backend.meta.favorites = [WELCOME];
    await useLibrary.getState().load();
    const s = useLibrary.getState();
    expect(s.loaded).toBe(true);
    expect(s.root).toBe('/mock');
    expect(s.cwd).toBe('Research');
    expect(s.favorites).toEqual([WELCOME]);
    expect(s.nodes.some((n) => n.id === WELCOME)).toBe(true);
  });

  it('load falls back to the root when the saved cwd is gone', async () => {
    backend.meta.cwd = 'Vanished';
    await useLibrary.getState().load();
    expect(useLibrary.getState().cwd).toBe('');
  });

  it('load opens Welcome.md on first launch when no document was active', async () => {
    backend.meta.active = null;
    setBackendForTests(withStamps(backend, { [EARTH]: 9e12 }));
    await useLibrary.getState().load();
    expect(useEditor.getState().activeId).toBe(WELCOME);
  });

  it('load opens the newest file when there is no saved document and no Welcome.md', async () => {
    backend.meta.active = null;
    backend.files.delete(WELCOME);
    setBackendForTests(withStamps(backend, { [EARTH]: 9e12 }));
    await useLibrary.getState().load();
    expect(useEditor.getState().activeId).toBe(EARTH);
  });

  it('trash keeps an edit that was still waiting for autosave', async () => {
    await useLibrary.getState().load();
    useEditor.getState().setText(WELCOME, 'typed a moment ago');
    await useLibrary.getState().trashNode(WELCOME);
    const entry = (await backend.listTrash()).find((t) => t.name === WELCOME);
    await backend.restore(entry!.tid);
    expect(backend.files.get(WELCOME)).toBe('typed a moment ago');
  });

  it('rename saves a pending edit under the new name and leaves no copy behind', async () => {
    await useLibrary.getState().load();
    useEditor.getState().setText(WELCOME, 'fresh text');
    await useLibrary.getState().rename(WELCOME, 'Hello');
    await vi.runAllTimersAsync();
    expect(backend.files.get('Hello.md')).toBe('fresh text');
    expect(backend.files.has(WELCOME)).toBe(false);
  });

  it('rename is refused when the pending edit cannot be saved', async () => {
    await useLibrary.getState().load();
    useEditor.getState().setText(WELCOME, 'unsaved');
    backend.writeFile = () => Promise.reject(new Error('read-only volume'));
    await useLibrary.getState().rename(WELCOME, 'Hello');
    expect(backend.files.has(WELCOME)).toBe(true);
    expect(backend.files.has('Hello.md')).toBe(false);
  });

  it('newDoc creates Untitled.md then Untitled 2.md in the target folder and opens it', async () => {
    await useLibrary.getState().load();
    useLibrary.getState().setCwd('Research');
    const first = await useLibrary.getState().newDoc();
    const second = await useLibrary.getState().newDoc();
    expect(first).toBe('Research/Untitled.md');
    expect(second).toBe('Research/Untitled 2.md');
    expect(useEditor.getState().activeId).toBe(second);
    expect(useLibrary.getState().nodes.some((n) => n.id === second)).toBe(true);
  });

  it('newDoc in a smart folder uses the active document’s parent', async () => {
    await useLibrary.getState().load();
    await useEditor.getState().open(RABBIT);
    useLibrary.getState().setCwd('recents');
    const id = await useLibrary.getState().newDoc();
    expect(id).toBe(`${ALICE_DIR}/Untitled.md`);
    expect(useLibrary.getState().cwd).toBe('recents');
  });

  it('newFolder creates New Folder and uniquifies', async () => {
    await useLibrary.getState().load();
    expect(await useLibrary.getState().newFolder()).toBe('New Folder');
    expect(await useLibrary.getState().newFolder()).toBe('New Folder 2');
  });

  it('rename of the active doc remaps activeId and keeps the extension', async () => {
    await useLibrary.getState().load();
    await useEditor.getState().open(EARTH);
    await useLibrary.getState().rename(EARTH, 'Planet');
    expect(useEditor.getState().activeId).toBe('Research/Planet.md');
    expect(useEditor.getState().tabs).toEqual(['Research/Planet.md']);
    expect(backend.files.has('Research/Planet.md')).toBe(true);
  });

  it('rename sanitizes and remaps favorites and goals', async () => {
    await useLibrary.getState().load();
    useLibrary.getState().toggleFav(EARTH);
    useLibrary.getState().setGoal(EARTH, 500);
    await useLibrary.getState().rename(EARTH, 'a/b:c.md');
    expect(useLibrary.getState().favorites).toEqual(['Research/a-b-c.md']);
    expect(useLibrary.getState().goals['Research/a-b-c.md']).toBe(500);
  });

  it('moveNode refuses cycles and surfaces the backend message', async () => {
    await useLibrary.getState().load();
    await useLibrary.getState().moveNode('Research', 'Research');
    expect(useView.getState().toast).toBe('Can’t move a folder into itself');
    await useLibrary.getState().moveNode(EARTH, 'Documents');
    expect(backend.files.has('Documents/Earth.md')).toBe(true);
  });

  it('trashNode on the active doc switches to the most recently modified remaining file', async () => {
    setBackendForTests(withStamps(backend, { [WELCOME]: 10, [RABBIT]: 50, [EARTH]: 30 }));
    await useLibrary.getState().load();
    await useEditor.getState().open(WELCOME);
    useLibrary.getState().toggleFav(WELCOME);
    await useLibrary.getState().trashNode(WELCOME);
    expect(useEditor.getState().activeId).toBe(RABBIT);
    expect(useLibrary.getState().favorites).toEqual([]);
    expect(useLibrary.getState().trash).toHaveLength(1);
    expect(useEditor.getState().tabs).toEqual([RABBIT]);
  });

  it('trashNode of a folder containing the active doc also switches', async () => {
    await useLibrary.getState().load();
    await useEditor.getState().open(EARTH);
    useLibrary.getState().setCwd('Research');
    await useLibrary.getState().trashNode('Research');
    expect(useEditor.getState().activeId).not.toBe(EARTH);
    expect(useEditor.getState().activeId).not.toBeNull();
    expect(useLibrary.getState().cwd).toBe('');
  });

  it('trashNode creates Untitled.md when no files remain', async () => {
    setBackendForTests(createMockBackend({ 'Only.md': 'x' }));
    await useLibrary.getState().load();
    await useEditor.getState().open('Only.md');
    await useLibrary.getState().trashNode('Only.md');
    expect(useEditor.getState().activeId).toBe('Untitled.md');
  });

  it('restore brings a file back and purge/emptyTrash remove entries', async () => {
    await useLibrary.getState().load();
    await useLibrary.getState().trashNode(EARTH);
    const [entry] = useLibrary.getState().trash;
    await useLibrary.getState().restore(entry!.tid);
    expect(useLibrary.getState().nodes.some((n) => n.id === EARTH)).toBe(true);
    await useLibrary.getState().trashNode(EARTH);
    await useLibrary.getState().trashNode(WELCOME);
    await useLibrary.getState().purge(useLibrary.getState().trash[0]!.tid);
    expect(useLibrary.getState().trash).toHaveLength(1);
    await useLibrary.getState().emptyTrash();
    expect(useLibrary.getState().trash).toHaveLength(0);
  });

  it('toggleFav, setGoal and setTags write meta', async () => {
    await useLibrary.getState().load();
    useLibrary.getState().toggleFav(WELCOME);
    useLibrary.getState().setGoal(WELCOME, 1000);
    useLibrary.getState().setTags(WELCOME, ['Intro', 'intro', 'guide']);
    await useLibrary.getState().saveMeta();
    expect(backend.meta.favorites).toEqual([WELCOME]);
    expect(backend.meta.goals[WELCOME]).toBe(1000);
    expect(backend.meta.tags[WELCOME]).toEqual(['intro', 'guide']);
    useLibrary.getState().toggleFav(WELCOME);
    useLibrary.getState().setGoal(WELCOME, 0);
    expect(useLibrary.getState().favorites).toEqual([]);
    expect(useLibrary.getState().goals[WELCOME]).toBeUndefined();
  });
});

describe('library selectors', () => {
  beforeEach(async () => {
    backend = createMockBackend(WELCOME_LIBRARY);
    setBackendForTests(backend);
    useLibrary.setState({ ...initialLibraryState });
    await useLibrary.getState().load();
  });

  it('lists documents but not images, which stay available for embeds', async () => {
    backend.files.set('cover.png', '');
    await useLibrary.getState().load();
    const names = (cwd: string) => filesIn(useLibrary.getState(), cwd, 'name', '', {}).map((n) => n.name);
    expect(names('')).not.toContain('cover.png');
    expect(names('recents')).not.toContain('cover.png');
    expect(useLibrary.getState().nodes.some((n) => n.name === 'cover.png')).toBe(true);
  });

  it('filesIn for tag:alice returns the four Alice files', () => {
    const files = filesIn(useLibrary.getState(), 'tag:alice', 'name', '', WELCOME_LIBRARY);
    expect(names(files)).toEqual([
      '1.1 Down the rabbit hole.md', '1.2 The white rabbit.md', '1.3 Down down down.md', '2.1 Pool of tears.md',
    ]);
  });

  it('filesIn lists a folder, honours the filter against name and text, and sorts by name', () => {
    const s = useLibrary.getState();
    expect(names(filesIn(s, 'Research', 'name', '', WELCOME_LIBRARY))).toEqual(['Earth.md', 'Elements.csv', 'Research Chemistry.md']);
    expect(names(filesIn(s, 'Research', 'name', 'crust', WELCOME_LIBRARY))).toEqual(['Elements.csv', 'Research Chemistry.md']);
    expect(names(filesIn(s, '', 'name', 'welcome', WELCOME_LIBRARY))).toEqual(['Welcome.md']);
  });

  it('filesIn for recents returns at most 30 files newest first, and trash maps entries', async () => {
    const stamped = withStamps(backend, { [EARTH]: 5, [WELCOME]: 9 });
    setBackendForTests(stamped);
    await useLibrary.getState().refresh();
    const recents = filesIn(useLibrary.getState(), 'recents', 'name', '', WELCOME_LIBRARY);
    expect(recents[0]!.id).toBe(WELCOME);
    expect(recents[1]!.id).toBe(EARTH);
    expect(recents.length).toBeLessThanOrEqual(30);
    await useLibrary.getState().trashNode(EARTH);
    const trashed = filesIn(useLibrary.getState(), 'trash', 'name', '', WELCOME_LIBRARY);
    expect(names(trashed)).toEqual(['Earth.md']);
  });

  it('foldersIn lists direct child folders sorted by name', () => {
    expect(names(foldersIn(useLibrary.getState(), ''))).toEqual(['Alice in Wonderland', 'Desktop', 'Documents', 'Research']);
    expect(names(foldersIn(useLibrary.getState(), 'Documents'))).toEqual(['Drafts']);
  });

  it('tagCounts counts hashtags from text plus tagsMeta', () => {
    useLibrary.setState({ tagsMeta: { [WELCOME]: ['intro', 'guide'] } });
    const counts = tagCounts(useLibrary.getState(), WELCOME_LIBRARY);
    expect(counts.get('alice')).toBe(4);
    expect(counts.get('draft')).toBe(3);
    expect(counts.get('guide')).toBe(2);
    expect(counts.get('intro')).toBe(1);
  });

  it('pathOf joins names with › and shows the root basename', () => {
    const s = useLibrary.getState();
    expect(pathOf(s, EARTH)).toBe('mock › Research › Earth.md');
    expect(pathOf(s, '')).toBe('mock');
  });

  it('backlinks finds wikilinks and embeds', () => {
    const s = useLibrary.getState();
    expect(backlinks(s, EARTH, WELCOME_LIBRARY).sort()).toEqual([
      'Alice in Wonderland/1.3 Down down down.md', 'Content blocks.md', 'Research/Research Chemistry.md',
    ]);
    expect(backlinks(s, 'Research/Elements.csv', WELCOME_LIBRARY)).toEqual(['Content blocks.md']);
  });
});
