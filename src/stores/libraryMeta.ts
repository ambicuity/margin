// Favorites, tags, word goals and saving .margin/meta.json.

import { getBackend } from '../lib/backend';
import type { Meta } from '../lib/backend';
import { useEditor } from './editor';
import type { LibraryCtx } from './libraryTypes';
import { omitWithin, without } from './paths';
import { addSmartFolder, removeSmartFolder, smartCwd } from './smartFolders';
import { useView } from './view';
import { t } from '../i18n';

export function toggleFav({ set, get }: LibraryCtx, id: string): void {
  const { favorites, nodes } = get();
  const has = favorites.includes(id);
  set({ favorites: has ? without(favorites, id) : [...favorites, id] });
  const node = nodes.find((n) => n.id === id);
  if (node) useView.getState().flash(has ? t('Removed “{name}” from Favorites', { name: node.name }) : t('Added “{name}” to Favorites', { name: node.name }));
  void get().saveMeta();
}

export function setGoal({ set, get }: LibraryCtx, id: string, words: number): void {
  const goals = omitWithin(get().goals, id);
  set({ goals: words > 0 ? { ...goals, [id]: Math.round(words) } : goals });
  void get().saveMeta();
}

export function setTags({ set, get }: LibraryCtx, id: string, tags: string[]): void {
  const clean = [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
  const tagsMeta = omitWithin(get().tagsMeta, id);
  set({ tagsMeta: clean.length ? { ...tagsMeta, [id]: clean } : tagsMeta });
  void get().saveMeta();
}

export function saveSmartFolder({ set, get }: LibraryCtx, name: string, query: string): string {
  const added = addSmartFolder(get().smartFolders, name, query);
  set({ smartFolders: added.list, cwd: smartCwd(added.name), filter: '' });
  useView.getState().flash(t('Saved “{name}” to Smart Folders', { name: added.name }));
  void get().saveMeta();
  return added.name;
}

export function deleteSmartFolder({ set, get }: LibraryCtx, name: string): void {
  const { cwd, smartFolders } = get();
  set({ smartFolders: removeSmartFolder(smartFolders, name), cwd: cwd === smartCwd(name) ? '' : cwd });
  useView.getState().flash(t('Removed “{name}” from Smart Folders', { name }));
  void get().saveMeta();
}

export async function saveMeta({ get }: LibraryCtx): Promise<void> {
  const s = get();
  const editor = useEditor.getState();
  const view = useView.getState();
  const meta: Meta = {
    favorites: s.favorites, tags: s.tagsMeta, goals: s.goals, tabs: editor.tabs,
    active: editor.activeId, cwd: s.cwd, sideW: view.sideW, listW: view.listW, smartFolders: s.smartFolders,
  };
  try {
    await getBackend().writeMeta(meta);
  } catch (error) {
    console.error('Could not write meta.json', error);
  }
}
