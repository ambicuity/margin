// Open documents: texts, dirty tracking with debounced conflict-checked saves,
// snapshots, tabs and back/forward history. The actions live in editorNav
// (opening, tabs, history) and editorSave (saving, versions, outside changes);
// this file wires them into one store.

import { create } from 'zustand';
import { baselines, forgetCaches, remapCaches } from './editorCache';
import * as nav from './editorNav';
import * as saving from './editorSave';
import { initialEditorState, type EditorCtx, type EditorStore } from './editorTypes';
import { isWithin, omitWithin, remapKeys, remapPath, union } from './paths';

export type { EditorActions, EditorState, OpenOptions } from './editorTypes';
export { HISTORY_MAX, initialEditorState, SAVE_DELAY_MS, SNAPSHOT_GAP_MS } from './editorTypes';

function remapId(ctx: EditorCtx, oldId: string, newId: string): void {
  const map = (id: string): string => remapPath(id, oldId, newId);
  for (const id of remapCaches(oldId, newId)) saving.schedule(ctx, id);
  ctx.set((s) => ({
    activeId: s.activeId === null ? null : map(s.activeId),
    texts: remapKeys(s.texts, oldId, newId),
    versions: remapKeys(s.versions, oldId, newId),
    dirty: s.dirty.map(map),
    missing: s.missing.map(map),
    tabs: s.tabs.map(map),
    hist: s.hist.map(map),
    fwd: s.fwd.map(map),
  }));
}

function forget(ctx: EditorCtx, ids: string[]): void {
  const gone = (id: string): boolean => ids.some((folder) => isWithin(id, folder));
  forgetCaches(ids);
  ctx.set((s) => ({
    activeId: s.activeId !== null && gone(s.activeId) ? null : s.activeId,
    texts: ids.reduce((acc, folder) => omitWithin(acc, folder), s.texts),
    versions: ids.reduce((acc, folder) => omitWithin(acc, folder), s.versions),
    dirty: s.dirty.filter((id) => !gone(id)),
    missing: s.missing.filter((id) => !gone(id)),
    tabs: s.tabs.filter((id) => !gone(id)),
    hist: s.hist.filter((id) => !gone(id)),
    fwd: s.fwd.filter((id) => !gone(id)),
  }));
}

function setText(ctx: EditorCtx, id: string, text: string): void {
  const s = ctx.get();
  if (!s.dirty.includes(id) && !baselines.has(id)) baselines.set(id, s.texts[id] ?? '');
  ctx.set({ texts: { ...s.texts, [id]: text }, dirty: union(s.dirty, id) });
  saving.schedule(ctx, id);
}

async function loadVersions(ctx: EditorCtx, id: string): Promise<void> {
  try {
    await saving.refreshVersions(ctx, id);
  } catch (error) {
    console.warn(`Could not list versions for ${id}`, error);
  }
}

export const useEditor = create<EditorStore>()((set, get) => {
  const ctx: EditorCtx = { set, get };
  return {
    ...initialEditorState,
    open: (id, opts) => nav.open(ctx, id, opts),
    setText: (id, text) => setText(ctx, id, text),
    save: (id) => saving.persist(ctx, id, false),
    saveNow: (id) => saving.persist(ctx, id, true),
    setCaret: (n) => set({ caret: n, anchor: n }),
    setSelection: (anchor, head) => set({ anchor, caret: head }),
    closeTab: (id) => nav.closeTab(ctx, id),
    cycleTab: (delta) => nav.cycleTab(ctx, delta),
    back: () => nav.back(ctx),
    forward: () => nav.forward(ctx),
    openInTab: (id) => nav.openInTab(ctx, id),
    loadVersions: (id) => loadVersions(ctx, id),
    restoreVersion: (id, ms) => saving.restoreVersion(ctx, id, ms),
    revalidate: (id) => saving.revalidate(ctx, id),
    remapId: (oldId, newId) => remapId(ctx, oldId, newId),
    forget: (ids) => forget(ctx, ids),
    flushAll: () => saving.flushAll(ctx),
  };
});
