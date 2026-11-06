import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../lib/backend';
import type { Backend } from '../lib/backend';
import type { MockBackend } from '../lib/backend/mock';
import { initialEditorState, useEditor } from './editor';
import { resetEditorCaches } from './editorCache';
import { useView } from './view';

const WELCOME = 'Welcome.md';
const EARTH = 'Research/Earth.md';
const RABBIT = 'Alice in Wonderland/1.2 The white rabbit.md';
const SNAPSHOT_GAP_MS = 120_000;

let backend: MockBackend;

describe('useEditor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    backend = createMockBackend(WELCOME_LIBRARY);
    setBackendForTests(backend);
    resetEditorCaches();
    useEditor.setState({ ...initialEditorState });
  });

  afterEach(() => {
    vi.clearAllTimers();
    setBackendForTests(null);
  });

  it('open reads the file, sets activeId and adds a tab', async () => {
    await useEditor.getState().open(WELCOME);
    const s = useEditor.getState();
    expect(s.activeId).toBe(WELCOME);
    expect(s.texts[WELCOME]).toBe(WELCOME_LIBRARY[WELCOME]);
    expect(s.tabs).toEqual([WELCOME]);
    expect(s.hist).toEqual([]);
  });

  it('open pushes history and back() returns; forward() goes again', async () => {
    const e = useEditor.getState();
    await e.open(WELCOME);
    await e.open(EARTH);
    expect(useEditor.getState().hist).toEqual([WELCOME]);
    await useEditor.getState().back();
    expect(useEditor.getState().activeId).toBe(WELCOME);
    expect(useEditor.getState().fwd).toEqual([EARTH]);
    expect(useEditor.getState().hist).toEqual([]);
    await useEditor.getState().forward();
    expect(useEditor.getState().activeId).toBe(EARTH);
    expect(useEditor.getState().hist).toEqual([WELCOME]);
  });

  it('open with push: false leaves history alone', async () => {
    await useEditor.getState().open(WELCOME);
    await useEditor.getState().open(EARTH, { push: false });
    expect(useEditor.getState().hist).toEqual([]);
  });

  it('open replaces the previous active tab the prototype way', async () => {
    await useEditor.getState().open(WELCOME);
    await useEditor.getState().open(EARTH);
    expect(useEditor.getState().tabs).toEqual([EARTH]);
    await useEditor.getState().openInTab(RABBIT);
    expect(useEditor.getState().tabs).toEqual([EARTH, RABBIT]);
    await useEditor.getState().open(EARTH);
    expect(useEditor.getState().tabs).toEqual([EARTH, RABBIT]);
  });

  it('keeps text and marks missing when the file is gone, and a later save writes it', async () => {
    const failing: Backend = {
      ...backend,
      readStamped: async () => {
        throw new Error('ENOENT');
      },
      stat: async () => null,
    };
    setBackendForTests(failing);
    useEditor.setState({ texts: { [WELCOME]: 'cached words' } });
    await useEditor.getState().open(WELCOME);
    expect(useEditor.getState().texts[WELCOME]).toBe('cached words');
    expect(useEditor.getState().missing).toEqual([WELCOME]);
    await useEditor.getState().saveNow(WELCOME);
    expect(backend.files.get(WELCOME)).toBe('cached words');
    expect(useEditor.getState().missing).toEqual([]);
  });

  it('does not open a file that exists but cannot be read, so nothing can overwrite it', async () => {
    setBackendForTests({
      ...backend,
      readStamped: () => Promise.reject('“Welcome.md” isn’t UTF-8 text, so Margin won’t open it (to avoid damaging it)'),
    });
    await useEditor.getState().open(WELCOME);
    expect(useEditor.getState().activeId).toBeNull();
    expect(useView.getState().toast).toContain('isn’t UTF-8');
  });

  it('edits a Windows file as plain text and saves it back with its BOM and CRLF line endings', async () => {
    backend.files.set('Win.md', '\uFEFF# Title\r\n\r\nLine one\r\n');
    await useEditor.getState().open('Win.md');
    expect(useEditor.getState().texts['Win.md']).toBe('# Title\n\nLine one\n');
    useEditor.getState().setText('Win.md', '# Title\n\nLine one\nLine two\n');
    await useEditor.getState().save('Win.md');
    expect(backend.files.get('Win.md')).toBe('\uFEFF# Title\r\n\r\nLine one\r\nLine two\r\n');
  });

  it('keeps both versions when the file changed outside Margin during an edit', async () => {
    await useEditor.getState().open(WELCOME);
    backend.files.set(WELCOME, 'edited in another app');
    useEditor.getState().setText(WELCOME, 'edited in Margin');
    await expect(useEditor.getState().save(WELCOME)).resolves.toBe(true);
    expect(backend.files.get(WELCOME)).toBe('edited in another app');
    expect(backend.files.get('Welcome (conflict).md')).toBe('edited in Margin');
    expect(useEditor.getState().texts[WELCOME]).toBe('edited in another app');
    expect(useEditor.getState().dirty).toEqual([]);
  });

  it('does not recreate a file moved away outside Margin until the user saves with ⌘S', async () => {
    await useEditor.getState().open(WELCOME);
    backend.files.delete(WELCOME);
    useEditor.getState().setText(WELCOME, 'still here');
    await expect(useEditor.getState().save(WELCOME)).resolves.toBe(false);
    expect(backend.files.has(WELCOME)).toBe(false);
    expect(useEditor.getState().missing).toEqual([WELCOME]);
    expect(useEditor.getState().dirty).toEqual([WELCOME]);
    await expect(useEditor.getState().saveNow(WELCOME)).resolves.toBe(true);
    expect(backend.files.get(WELCOME)).toBe('still here');
  });

  it('revalidate reloads a clean document changed on disk but leaves unsaved edits alone', async () => {
    await useEditor.getState().open(WELCOME);
    backend.files.set(WELCOME, 'new from git');
    await useEditor.getState().revalidate(WELCOME);
    expect(useEditor.getState().texts[WELCOME]).toBe('new from git');
    useEditor.getState().setText(WELCOME, 'typing');
    backend.files.set(WELCOME, 'another outside edit');
    await useEditor.getState().revalidate(WELCOME);
    expect(useEditor.getState().texts[WELCOME]).toBe('typing');
  });

  it('revalidate never replaces text typed while it was reading the disk', async () => {
    await useEditor.getState().open(WELCOME);
    backend.files.set(WELCOME, 'outside edit');
    const realRead = backend.readStamped.bind(backend);
    // The writer types during the disk read that revalidate started.
    setBackendForTests({
      ...backend,
      readStamped: async (id: string) => {
        useEditor.getState().setText(WELCOME, 'typed mid-check');
        return realRead(id);
      },
    });
    await useEditor.getState().revalidate(WELCOME);
    expect(useEditor.getState().texts[WELCOME]).toBe('typed mid-check');
    expect(useEditor.getState().dirty).toContain(WELCOME);
    // Saving then keeps both: the outside edit stays, the typing goes to a conflict copy.
    setBackendForTests(backend);
    await useEditor.getState().saveNow(WELCOME);
    expect(backend.files.get(WELCOME)).toBe('outside edit');
    expect([...backend.files.values()]).toContain('typed mid-check');
  });

  it('uses empty text when nothing is cached and the read fails', async () => {
    setBackendForTests({ ...backend, readStamped: async () => Promise.reject(new Error('gone')), stat: async () => null });
    await useEditor.getState().open('Nowhere.md');
    expect(useEditor.getState().texts['Nowhere.md']).toBe('');
    expect(useEditor.getState().missing).toEqual(['Nowhere.md']);
  });

  it('setText marks dirty and writes after a 300 ms debounce', async () => {
    await useEditor.getState().open(WELCOME);
    useEditor.getState().setText(WELCOME, 'hello');
    expect(useEditor.getState().dirty).toEqual([WELCOME]);
    expect(backend.files.get(WELCOME)).toBe(WELCOME_LIBRARY[WELCOME]);
    await vi.advanceTimersByTimeAsync(300);
    expect(backend.files.get(WELCOME)).toBe('hello');
    expect(useEditor.getState().dirty).toEqual([]);
  });

  it('save snapshots at most every 120 s, saveNow always snapshots', async () => {
    await useEditor.getState().open(WELCOME);
    useEditor.getState().setText(WELCOME, 'one');
    await useEditor.getState().save(WELCOME);
    // The first save snapshots the pre-edit text so the original stays recoverable.
    expect(await backend.listVersions(WELCOME)).toHaveLength(1);
    expect(await backend.readVersion(WELCOME, (await backend.listVersions(WELCOME))[0]!.ms)).toBe(WELCOME_LIBRARY[WELCOME]);
    useEditor.getState().setText(WELCOME, 'two');
    await useEditor.getState().save(WELCOME);
    expect(await backend.listVersions(WELCOME)).toHaveLength(1);
    vi.advanceTimersByTime(SNAPSHOT_GAP_MS);
    useEditor.getState().setText(WELCOME, 'three');
    await useEditor.getState().save(WELCOME);
    expect(await backend.listVersions(WELCOME)).toHaveLength(2);
    await useEditor.getState().saveNow(WELCOME);
    expect(await backend.listVersions(WELCOME)).toHaveLength(3);
    expect(useEditor.getState().versions[WELCOME]).toHaveLength(3);
  });

  it('closeTab on the last tab is a no-op', async () => {
    await useEditor.getState().open(WELCOME);
    await useEditor.getState().closeTab(WELCOME);
    expect(useEditor.getState().tabs).toEqual([WELCOME]);
    expect(useEditor.getState().activeId).toBe(WELCOME);
  });

  it('closeTab on the active tab activates the neighbour', async () => {
    await useEditor.getState().open(WELCOME);
    await useEditor.getState().openInTab(EARTH);
    await useEditor.getState().openInTab(RABBIT);
    expect(useEditor.getState().tabs).toEqual([WELCOME, EARTH, RABBIT]);
    await useEditor.getState().closeTab(RABBIT);
    expect(useEditor.getState().tabs).toEqual([WELCOME, EARTH]);
    expect(useEditor.getState().activeId).toBe(EARTH);
  });

  it('cycleTab wraps around', async () => {
    await useEditor.getState().open(WELCOME);
    await useEditor.getState().openInTab(EARTH);
    await useEditor.getState().cycleTab(1);
    expect(useEditor.getState().activeId).toBe(WELCOME);
    await useEditor.getState().cycleTab(-1);
    expect(useEditor.getState().activeId).toBe(EARTH);
  });

  it('remapId rewrites every reference, including children of a renamed folder', async () => {
    await useEditor.getState().open(WELCOME);
    await useEditor.getState().open(EARTH);
    useEditor.getState().remapId('Research', 'Science');
    const s = useEditor.getState();
    expect(s.activeId).toBe('Science/Earth.md');
    expect(s.tabs).toEqual(['Science/Earth.md']);
    expect(s.texts['Science/Earth.md']).toBe(WELCOME_LIBRARY[EARTH]);
    expect(s.texts[EARTH]).toBeUndefined();
    expect(s.hist).toEqual([WELCOME]);
  });

  it('forget drops ids from texts, tabs, history and dirty and cancels pending saves', async () => {
    await useEditor.getState().open(WELCOME);
    await useEditor.getState().openInTab(EARTH);
    useEditor.getState().setText(EARTH, 'pending');
    useEditor.getState().forget([EARTH]);
    const s = useEditor.getState();
    expect(s.activeId).toBeNull();
    expect(s.tabs).toEqual([WELCOME]);
    expect(s.texts[EARTH]).toBeUndefined();
    expect(s.dirty).toEqual([]);
    expect(s.hist).toEqual([WELCOME]);
    await vi.advanceTimersByTimeAsync(300);
    expect(backend.files.get(EARTH)).toBe(WELCOME_LIBRARY[EARTH]);
  });

  it('restoreVersion snapshots the current text then applies the old one', async () => {
    await useEditor.getState().open(WELCOME);
    useEditor.getState().setText(WELCOME, 'first');
    await useEditor.getState().saveNow(WELCOME);
    const before = await backend.listVersions(WELCOME);
    vi.advanceTimersByTime(10);
    useEditor.getState().setText(WELCOME, 'second');
    await useEditor.getState().restoreVersion(WELCOME, before[0]!.ms);
    expect(useEditor.getState().texts[WELCOME]).toBe('first');
    expect(await backend.listVersions(WELCOME)).toHaveLength(before.length + 1);
    expect(useEditor.getState().dirty).toEqual([WELCOME]);
  });

  it('flushAll writes every dirty document', async () => {
    await useEditor.getState().open(WELCOME);
    await useEditor.getState().openInTab(EARTH);
    useEditor.getState().setText(WELCOME, 'w');
    useEditor.getState().setText(EARTH, 'e');
    await useEditor.getState().flushAll();
    expect(backend.files.get(WELCOME)).toBe('w');
    expect(backend.files.get(EARTH)).toBe('e');
    expect(useEditor.getState().dirty).toEqual([]);
  });
});
