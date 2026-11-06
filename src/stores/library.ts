// The file tree, favorites, tags, goals, trash and the current folder. Every
// mutation goes through the backend and then re-reads the tree so the store
// never guesses what the filesystem did. Actions live in libraryLoad,
// libraryMutations and libraryMeta; this file wires them into one store.

import { create } from 'zustand';
import { getBackend } from '../lib/backend';
import * as loading from './libraryLoad';
import * as meta from './libraryMeta';
import * as mutations from './libraryMutations';
import { initialLibraryState, type LibraryCtx, type LibraryStore } from './libraryTypes';
import { useView } from './view';

export {
  backlinks, filesIn, foldersIn, isSmartCwd, pathOf, tagCounts, tagsOf, RECENTS_MAX,
} from './librarySelectors';
export type { LibrarySnapshot, Texts } from './librarySelectors';
export type { LibraryActions, LibraryState } from './libraryTypes';
export { initialLibraryState, NEW_FOLDER_NAME, UNTITLED_NAME, WELCOME_FILE } from './libraryTypes';

export const useLibrary = create<LibraryStore>()((set, get) => {
  const ctx: LibraryCtx = { set, get };
  return {
    ...initialLibraryState,
    load: () => loading.load(ctx),
    refresh: () => loading.refresh(ctx),
    setCwd: (id) => {
      set({ cwd: id, filter: '' });
      useView.getState().set({ pop: null, list: true });
      void get().saveMeta();
    },
    setFilter: (filter) => set({ filter }),
    setSelection: (ids) => set({ selection: ids }),
    newDoc: () => loading.newDoc(ctx),
    newFolder: () => loading.newFolder(ctx),
    rename: (id, name) => mutations.rename(ctx, id, name),
    moveNode: (id, parent) => mutations.moveNode(ctx, id, parent),
    trashNode: (id) => mutations.trashNode(ctx, id),
    restore: (tid) => mutations.restore(ctx, tid),
    purge: async (tid) => {
      await getBackend().purge(tid);
      await get().refresh();
    },
    emptyTrash: async () => {
      await getBackend().emptyTrash();
      await get().refresh();
    },
    toggleFav: (id) => meta.toggleFav(ctx, id),
    setGoal: (id, words) => meta.setGoal(ctx, id, words),
    setTags: (id, tags) => meta.setTags(ctx, id, tags),
    saveSmartFolder: (name, query) => meta.saveSmartFolder(ctx, name, query),
    removeSmartFolder: (name) => meta.deleteSmartFolder(ctx, name),
    saveMeta: () => meta.saveMeta(ctx),
  };
});
