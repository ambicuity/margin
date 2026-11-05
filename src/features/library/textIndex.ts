// In-memory text of every library file: feeds tags, excerpts, backlinks,
// embeds and full-text palette search. The editor store keeps it current.

import { create } from 'zustand';
import { getBackend } from '../../lib/backend';
import type { Node } from '../../lib/backend/types';
import { useEditor } from '../../stores/editor';

export interface TextIndexState {
  texts: Record<string, string>;
  loading: boolean;
}

export interface TextIndexActions {
  /** Reads every file not yet indexed (or every file when `force`). */
  loadAll(nodes: Node[], force?: boolean): Promise<void>;
  setText(id: string, text: string): void;
  remap(oldId: string, newId: string): void;
  forget(ids: string[]): void;
}

export type TextIndexStore = TextIndexState & TextIndexActions;

const BATCH = 16;

export const useTextIndex = create<TextIndexStore>((set, get) => ({
  texts: {},
  loading: false,

  loadAll: async (nodes, force = false) => {
    const backend = getBackend();
    const known = get().texts;
    const pending = nodes.filter((n) => n.kind === 'file' && (force || !(n.id in known)));
    if (!pending.length) return;
    set({ loading: true });
    const next: Record<string, string> = { ...known };
    for (let i = 0; i < pending.length; i += BATCH) {
      const slice = pending.slice(i, i + BATCH);
      const texts = await Promise.all(slice.map((n) => backend.readFile(n.id).catch(() => '')));
      slice.forEach((n, j) => { next[n.id] = texts[j]; });
    }
    set({ texts: next, loading: false });
  },

  setText: (id, text) => {
    if (get().texts[id] === text) return;
    set((s) => ({ texts: { ...s.texts, [id]: text } }));
  },

  remap: (oldId, newId) => {
    set((s) => {
      const texts: Record<string, string> = {};
      for (const [id, text] of Object.entries(s.texts)) {
        const mapped = id === oldId ? newId : id.startsWith(oldId + '/') ? newId + id.slice(oldId.length) : id;
        texts[mapped] = text;
      }
      return { texts };
    });
  },

  forget: (ids) => {
    set((s) => {
      const texts: Record<string, string> = {};
      for (const [id, text] of Object.entries(s.texts)) {
        if (!ids.some((x) => id === x || id.startsWith(x + '/'))) texts[id] = text;
      }
      return { texts };
    });
  },
}));

/** Keeps the index in step with editor edits. Call once at app start; returns the unsubscribe. */
export function bindTextIndexToEditor(): () => void {
  return useEditor.subscribe((state, prev) => {
    if (state.texts === prev.texts) return;
    for (const [id, text] of Object.entries(state.texts)) {
      if (prev.texts[id] !== text) useTextIndex.getState().setText(id, text);
    }
  });
}
