// Open documents: texts, dirty tracking with debounced saves, snapshots, tabs
// and back/forward history. Ported from the prototype's openDoc/closeTab/
// cycleTab/goBack/goFwd/snapshot. Timers and pre-edit baselines are module
// caches, not state, because they are not data the UI renders.

import { create } from 'zustand';
import { getBackend } from '../lib/backend';
import type { Version } from '../lib/backend';
import { isWithin, nameOf, omitWithin, remapKeys, remapPath, union, without } from './paths';
import { useView } from './view';

export interface EditorState {
  activeId: string | null;
  texts: Record<string, string>;
  caret: number;
  dirty: string[];
  missing: string[];
  tabs: string[];
  hist: string[];
  fwd: string[];
  versions: Record<string, Version[]>;
}

export interface OpenOptions {
  push?: boolean;
  keep?: boolean;
}

export interface EditorActions {
  open(id: string, opts?: OpenOptions): Promise<void>;
  setText(id: string, text: string): void;
  save(id: string): Promise<boolean>;
  /** Saves now; resolves false when the write failed (the user has been told). */
  saveNow(id: string): Promise<boolean>;
  setCaret(n: number): void;
  closeTab(id: string): Promise<void>;
  cycleTab(delta: number): Promise<void>;
  back(): Promise<void>;
  forward(): Promise<void>;
  openInTab(id: string): Promise<void>;
  loadVersions(id: string): Promise<void>;
  restoreVersion(id: string, ms: number): Promise<void>;
  remapId(oldId: string, newId: string): void;
  forget(ids: string[]): void;
  /** Saves every unsaved document; resolves false if any write failed. */
  flushAll(): Promise<boolean>;
}

export const SAVE_DELAY_MS = 300;
export const SNAPSHOT_GAP_MS = 120_000;
export const HISTORY_MAX = 50;

export const initialEditorState: EditorState = {
  activeId: null,
  texts: {},
  caret: 0,
  dirty: [],
  missing: [],
  tabs: [],
  hist: [],
  fwd: [],
  versions: {},
};

const pendingSaves = new Map<string, ReturnType<typeof setTimeout>>();
/** Text as it was on disk before the first unsaved edit, so the original is snapshotted once. */
const baselines = new Map<string, string>();

function cancelPending(id: string): void {
  const timer = pendingSaves.get(id);
  if (timer) clearTimeout(timer);
  pendingSaves.delete(id);
}

/** Prototype tab rule: replace the previous active tab if it is open, else append. */
function nextTabs(tabs: string[], prev: string | null, next: string): string[] {
  if (tabs.includes(next)) return tabs;
  if (prev !== null && tabs.includes(prev)) return tabs.map((t) => (t === prev ? next : t));
  return [...tabs, next];
}

async function readText(id: string, cached: string | undefined): Promise<{ text: string; missing: boolean }> {
  try {
    return { text: await getBackend().readFile(id), missing: false };
  } catch (error) {
    console.warn(`Could not read ${id}; keeping the last known text`, error);
    return { text: cached ?? '', missing: true };
  }
}

function wrapIndex(index: number, length: number): number {
  return ((index % length) + length) % length;
}

export const useEditor = create<EditorState & EditorActions>()((update, get) => {
  async function refreshVersions(id: string): Promise<Version[]> {
    const list = await getBackend().listVersions(id);
    update((s) => ({ versions: { ...s.versions, [id]: list } }));
    return list;
  }

  async function snapshotIfDue(id: string, text: string, force: boolean): Promise<void> {
    const backend = getBackend();
    const known = get().versions[id] ?? (await refreshVersions(id));
    const baseline = baselines.get(id);
    baselines.delete(id);
    if (known.length === 0 && baseline !== undefined && baseline !== text) {
      await backend.snapshot(id, baseline);
      await refreshVersions(id);
      if (!force) return;
    }
    const latest = get().versions[id]?.[0];
    if (!force && latest && Date.now() - latest.ms < SNAPSHOT_GAP_MS) return;
    await backend.snapshot(id, text);
    await refreshVersions(id);
  }

  async function persist(id: string, force: boolean): Promise<boolean> {
    cancelPending(id);
    const text = get().texts[id];
    if (text === undefined) return true;
    try {
      await getBackend().writeFile(id, text);
    } catch (error) {
      console.error(`Could not save ${id}`, error);
      useView.getState().flash(`Couldn’t save “${nameOf(id)}”`);
      return false;
    }
    update((s) => ({ dirty: without(s.dirty, id), missing: without(s.missing, id) }));
    try {
      await snapshotIfDue(id, text, force);
    } catch (error) {
      console.warn(`Could not snapshot ${id}`, error);
    }
    return true;
  }

  function schedule(id: string): void {
    cancelPending(id);
    pendingSaves.set(id, setTimeout(() => {
      pendingSaves.delete(id);
      void persist(id, false);
    }, SAVE_DELAY_MS));
  }

  return {
    ...initialEditorState,

    open: async (id, opts = {}) => {
      const before = get();
      if (id === before.activeId) return;
      const loaded = before.dirty.includes(id)
        ? { text: before.texts[id] ?? '', missing: false }
        : await readText(id, before.texts[id]);
      const s = get();
      const push = opts.push !== false && s.activeId !== null;
      update({
        activeId: id,
        caret: opts.keep ? s.caret : 0,
        texts: { ...s.texts, [id]: loaded.text },
        missing: loaded.missing ? union(s.missing, id) : without(s.missing, id),
        tabs: nextTabs(s.tabs, s.activeId, id),
        hist: push && s.activeId ? [...s.hist, s.activeId].slice(-HISTORY_MAX) : s.hist,
        fwd: push ? [] : s.fwd,
      });
    },

    setText: (id, text) => {
      const s = get();
      if (!s.dirty.includes(id) && !baselines.has(id)) baselines.set(id, s.texts[id] ?? '');
      update({ texts: { ...s.texts, [id]: text }, dirty: union(s.dirty, id) });
      schedule(id);
    },

    save: (id) => persist(id, false),
    saveNow: (id) => persist(id, true),
    setCaret: (n) => update({ caret: n }),

    closeTab: async (id) => {
      const { tabs, activeId } = get();
      const index = tabs.indexOf(id);
      if (tabs.length <= 1 || index < 0) return;
      const remaining = without(tabs, id);
      update({ tabs: remaining });
      if (id !== activeId) return;
      const neighbour = remaining[Math.min(index, remaining.length - 1)];
      if (neighbour) await get().open(neighbour, { push: false });
    },

    cycleTab: async (delta) => {
      const { tabs, activeId } = get();
      if (tabs.length < 2) return;
      const target = tabs[wrapIndex(tabs.indexOf(activeId ?? '') + delta, tabs.length)];
      if (target) await get().open(target, { push: false });
    },

    back: async () => {
      const { hist, fwd, activeId } = get();
      const prev = hist[hist.length - 1];
      if (!prev) return;
      update({ hist: hist.slice(0, -1), fwd: activeId ? [activeId, ...fwd] : fwd });
      await get().open(prev, { push: false });
    },

    forward: async () => {
      const { hist, fwd, activeId } = get();
      const next = fwd[0];
      if (!next) return;
      update({ fwd: fwd.slice(1), hist: activeId ? [...hist, activeId].slice(-HISTORY_MAX) : hist });
      await get().open(next, { push: false });
    },

    openInTab: async (id) => {
      const { tabs, activeId } = get();
      if (!tabs.includes(id)) {
        const at = activeId ? tabs.indexOf(activeId) : -1;
        const insertAt = at < 0 ? tabs.length : at + 1;
        update({ tabs: [...tabs.slice(0, insertAt), id, ...tabs.slice(insertAt)] });
      }
      await get().open(id);
    },

    loadVersions: async (id) => {
      try {
        await refreshVersions(id);
      } catch (error) {
        console.warn(`Could not list versions for ${id}`, error);
      }
    },

    restoreVersion: async (id, ms) => {
      try {
        const backend = getBackend();
        const text = await backend.readVersion(id, ms);
        const current = get().texts[id];
        if (current !== undefined && current !== text) await backend.snapshot(id, current);
        baselines.delete(id);
        get().setText(id, text);
        update({ caret: 0 });
        await refreshVersions(id);
      } catch (error) {
        console.error(`Could not restore version ${ms} of ${id}`, error);
        useView.getState().flash('Couldn’t restore that version');
      }
    },

    remapId: (oldId, newId) => {
      const map = (id: string): string => remapPath(id, oldId, newId);
      for (const [id, timer] of [...pendingSaves]) {
        if (map(id) === id) continue;
        clearTimeout(timer);
        pendingSaves.delete(id);
        schedule(map(id));
      }
      for (const [id, text] of [...baselines]) {
        if (map(id) === id) continue;
        baselines.delete(id);
        baselines.set(map(id), text);
      }
      update((s) => ({
        activeId: s.activeId === null ? null : map(s.activeId),
        texts: remapKeys(s.texts, oldId, newId),
        versions: remapKeys(s.versions, oldId, newId),
        dirty: s.dirty.map(map),
        missing: s.missing.map(map),
        tabs: s.tabs.map(map),
        hist: s.hist.map(map),
        fwd: s.fwd.map(map),
      }));
    },

    forget: (ids) => {
      const gone = (id: string): boolean => ids.some((folder) => isWithin(id, folder));
      for (const id of [...pendingSaves.keys()]) if (gone(id)) cancelPending(id);
      for (const id of [...baselines.keys()]) if (gone(id)) baselines.delete(id);
      update((s) => ({
        activeId: s.activeId !== null && gone(s.activeId) ? null : s.activeId,
        texts: ids.reduce((acc, folder) => omitWithin(acc, folder), s.texts),
        versions: ids.reduce((acc, folder) => omitWithin(acc, folder), s.versions),
        dirty: s.dirty.filter((id) => !gone(id)),
        missing: s.missing.filter((id) => !gone(id)),
        tabs: s.tabs.filter((id) => !gone(id)),
        hist: s.hist.filter((id) => !gone(id)),
        fwd: s.fwd.filter((id) => !gone(id)),
      }));
    },

    flushAll: async () => {
      const results = await Promise.all(get().dirty.map((id) => persist(id, false)));
      return results.every(Boolean);
    },
  };
});
