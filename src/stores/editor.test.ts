import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockBackend, setBackendForTests, WELCOME_LIBRARY } from '../lib/backend';
import type { Backend } from '../lib/backend';
import type { MockBackend } from '../lib/backend/mock';
import { initialEditorState, useEditor } from './editor';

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

  it('keeps text and marks missing when readFile rejects, and a later save writes it', async () => {
    const failing: Backend = {
      ...backend,
      readFile: async () => {
        throw new Error('ENOENT');
      },
    };
    setBackendForTests(failing);
    useEditor.setState({ texts: { [WELCOME]: 'cached words' } });
    await useEditor.getState().open(WELCOME);
    expect(useEditor.getState().texts[WELCOME]).toBe('cached words');
    expect(useEditor.getState().missing).toEqual([WELCOME]);
    await useEditor.getState().save(WELCOME);
    expect(backend.files.get(WELCOME)).toBe('cached words');
    expect(useEditor.getState().missing).toEqual([]);
  });

  it('uses empty text when nothing is cached and the read fails', async () => {
    setBackendForTests({ ...backend, readFile: async () => Promise.reject(new Error('gone')) });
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
