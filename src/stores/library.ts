// The file tree, favorites, tags, goals, trash and the current folder. Every
// mutation goes through the backend and then re-reads the tree so the store
// never guesses what the filesystem did. Ported from the prototype's newDoc/
// newFolder/commitRename/moveNode/deleteNode/toggleFav/commitTitle.

import { create } from 'zustand';
import { getBackend } from '../lib/backend';
import type { Meta, Node, TrashEntry } from '../lib/backend';
import { sanitizeName } from '../lib/text/names';
import { clampPanelWidth } from '../features/shell/AppShell';
import { useEditor } from './editor';
import {
  dropState, errorMessage, fileNameFor, mostRecentFile, remapState, restoredCwd, targetFolder,
} from './libraryHelpers';
import { pathOf } from './librarySelectors';
import { isWithin, omitWithin, without } from './paths';
import { useView } from './view';

export {
  backlinks, filesIn, foldersIn, isSmartCwd, pathOf, tagCounts, tagsOf, RECENTS_MAX,
} from './librarySelectors';
export type { LibrarySnapshot, Texts } from './librarySelectors';

export interface LibraryState {
  root: string;
  nodes: Node[];
  cwd: string;
  favorites: string[];
  tagsMeta: Record<string, string[]>;
  goals: Record<string, number>;
  trash: TrashEntry[];
  selection: string[];
  filter: string;
  loaded: boolean;
}

export interface LibraryActions {
  load(): Promise<void>;
  refresh(): Promise<void>;
  setCwd(id: string): void;
  setFilter(filter: string): void;
  setSelection(ids: string[]): void;
  newDoc(): Promise<string>;
  newFolder(): Promise<string>;
  rename(id: string, name: string): Promise<void>;
  moveNode(id: string, parent: string): Promise<void>;
  trashNode(id: string): Promise<void>;
  restore(tid: string): Promise<void>;
  purge(tid: string): Promise<void>;
  emptyTrash(): Promise<void>;
  toggleFav(id: string): void;
  setGoal(id: string, words: number): void;
  setTags(id: string, tags: string[]): void;
  saveMeta(): Promise<void>;
}

export const UNTITLED_NAME = 'Untitled.md';
/** Opened when no document was active, so a new library starts on the guide. */
export const WELCOME_FILE = 'Welcome.md';
export const NEW_FOLDER_NAME = 'New Folder';

export const initialLibraryState: LibraryState = {
  root: '',
  nodes: [],
  cwd: '',
  favorites: [],
  tagsMeta: {},
  goals: {},
  trash: [],
  selection: [],
  filter: '',
  loaded: false,
};

export const useLibrary = create<LibraryState & LibraryActions>()((update, get) => {
  const flash = (msg: string): void => useView.getState().flash(msg);

  async function restoreSession(meta: Meta, nodes: Node[]): Promise<void> {
    const fileIds = new Set(nodes.filter((n) => n.kind === 'file').map((n) => n.id));
    useEditor.setState({ tabs: meta.tabs.filter((id) => fileIds.has(id)) });
    const firstLaunch = fileIds.has(WELCOME_FILE) ? WELCOME_FILE : mostRecentFile(nodes)?.id;
    const active = meta.active && fileIds.has(meta.active) ? meta.active : firstLaunch;
    if (active) await useEditor.getState().open(active, { push: false });
  }

  async function openFallback(): Promise<void> {
    const next = mostRecentFile(get().nodes);
    if (next) {
      await useEditor.getState().open(next.id, { push: false });
      return;
    }
    const made = await getBackend().createFile('', UNTITLED_NAME);
    await get().refresh();
    await useEditor.getState().open(made.id, { push: false });
  }

  async function createEntry(kind: 'file' | 'folder'): Promise<Node> {
    const parent = targetFolder(get(), useEditor.getState().activeId);
    const backend = getBackend();
    const node = kind === 'file'
      ? await backend.createFile(parent, UNTITLED_NAME)
      : await backend.createFolder(parent, NEW_FOLDER_NAME);
    await get().refresh();
    update({ cwd: kind === 'file' && get().cwd === 'recents' ? 'recents' : parent, filter: '' });
    return node;
  }

  return {
    ...initialLibraryState,

    load: async () => {
      const backend = getBackend();
      const root = await backend.getRoot();
      const nodes = await backend.listTree();
      const meta = await backend.readMeta();
      const trash = await backend.listTrash();
      const exists = (id: string): boolean => nodes.some((n) => n.id === id);
      update({
        root, nodes, trash, loaded: true,
        cwd: restoredCwd(meta.cwd, nodes),
        favorites: meta.favorites.filter(exists),
        tagsMeta: meta.tags,
        goals: meta.goals,
      });
      useView.getState().set({ sideW: clampPanelWidth('side', meta.sideW), listW: clampPanelWidth('list', meta.listW) });
      await restoreSession(meta, nodes);
    },

    refresh: async () => {
      const backend = getBackend();
      const [nodes, trash] = await Promise.all([backend.listTree(), backend.listTrash()]);
      update({ nodes, trash });
    },

    setCwd: (id) => {
      update({ cwd: id, filter: '' });
      useView.getState().set({ pop: null, list: true });
      void get().saveMeta();
    },

    setFilter: (filter) => update({ filter }),
    setSelection: (ids) => update({ selection: ids }),

    newDoc: async () => {
      const node = await createEntry('file');
      await useEditor.getState().open(node.id);
      void get().saveMeta();
      return node.id;
    },

    newFolder: async () => (await createEntry('folder')).id,

    rename: async (id, name) => {
      const node = get().nodes.find((n) => n.id === id);
      const clean = sanitizeName(name);
      if (!node || !clean) return;
      const finalName = fileNameFor(node, clean);
      if (finalName === node.name) return;
      // Save first so a pending autosave can't recreate the old path after the rename.
      if (!(await useEditor.getState().flushAll())) return;
      let renamed: Node;
      try {
        renamed = await getBackend().rename(id, finalName);
      } catch (error) {
        flash(`Couldn’t rename “${node.name}”: ${errorMessage(error)}`);
        return;
      }
      await get().refresh();
      update(remapState(get(), id, renamed.id));
      useEditor.getState().remapId(id, renamed.id);
      void get().saveMeta();
    },

    moveNode: async (id, parent) => {
      const node = get().nodes.find((n) => n.id === id);
      if (!node || node.parent === parent) return;
      if (!(await useEditor.getState().flushAll())) return;
      let moved: Node;
      try {
        moved = await getBackend().moveNode(id, parent);
      } catch (error) {
        flash(errorMessage(error));
        return;
      }
      await get().refresh();
      update(remapState(get(), id, moved.id));
      useEditor.getState().remapId(id, moved.id);
      flash(`Moved to ${pathOf(get(), parent)}`);
      void get().saveMeta();
    },

    trashNode: async (id) => {
      const node = get().nodes.find((n) => n.id === id);
      if (!node) return;
      // Settle pending autosaves so none can resurrect the file after it moves to Trash.
      await useEditor.getState().flushAll();
      try {
        await getBackend().trashNode(id);
      } catch (error) {
        flash(`Couldn’t move “${node.name}” to Trash: ${errorMessage(error)}`);
        return;
      }
      await get().refresh();
      update(dropState(get(), id, node.parent));
      const editor = useEditor.getState();
      const wasActive = editor.activeId !== null && isWithin(editor.activeId, id);
      editor.forget([id]);
      if (wasActive) await openFallback();
      flash(`Moved “${node.name}” to Trash`);
      void get().saveMeta();
    },

    restore: async (tid) => {
      try {
        const node = await getBackend().restore(tid);
        await get().refresh();
        flash(`Restored “${node.name}”`);
      } catch (error) {
        flash(`Couldn’t restore: ${errorMessage(error)}`);
      }
    },

    purge: async (tid) => {
      await getBackend().purge(tid);
      await get().refresh();
    },

    emptyTrash: async () => {
      await getBackend().emptyTrash();
      await get().refresh();
    },

    toggleFav: (id) => {
      const { favorites, nodes } = get();
      const has = favorites.includes(id);
      update({ favorites: has ? without(favorites, id) : [...favorites, id] });
      const node = nodes.find((n) => n.id === id);
      if (node) flash(has ? `Removed “${node.name}” from Favorites` : `Added “${node.name}” to Favorites`);
      void get().saveMeta();
    },

    setGoal: (id, words) => {
      const goals = omitWithin(get().goals, id);
      update({ goals: words > 0 ? { ...goals, [id]: Math.round(words) } : goals });
      void get().saveMeta();
    },

    setTags: (id, tags) => {
      const clean = [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
      const tagsMeta = omitWithin(get().tagsMeta, id);
      update({ tagsMeta: clean.length ? { ...tagsMeta, [id]: clean } : tagsMeta });
      void get().saveMeta();
    },

    saveMeta: async () => {
      const s = get();
      const editor = useEditor.getState();
      const view = useView.getState();
      const meta: Meta = {
        favorites: s.favorites, tags: s.tagsMeta, goals: s.goals, tabs: editor.tabs,
        active: editor.activeId, cwd: s.cwd, sideW: view.sideW, listW: view.listW,
      };
      try {
        await getBackend().writeMeta(meta);
      } catch (error) {
        console.error('Could not write meta.json', error);
      }
    },
  };
});
