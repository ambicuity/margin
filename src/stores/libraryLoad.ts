// Loading the library, restoring the last session, and creating entries.

import { getBackend } from '../lib/backend';
import { cleanSmartFolders } from './smartFolders';
import type { Meta, Node } from '../lib/backend';
import { clampPanelWidth } from '../features/shell/AppShell';
import { useEditor } from './editor';
import { mostRecentFile, restoredCwd, targetFolder } from './libraryHelpers';
import { NEW_FOLDER_NAME, UNTITLED_NAME, WELCOME_FILE, type LibraryCtx } from './libraryTypes';
import { useView } from './view';

async function restoreSession(meta: Meta, nodes: Node[]): Promise<void> {
  const fileIds = new Set(nodes.filter((n) => n.kind === 'file').map((n) => n.id));
  useEditor.setState({ tabs: meta.tabs.filter((id) => fileIds.has(id)) });
  const firstLaunch = fileIds.has(WELCOME_FILE) ? WELCOME_FILE : mostRecentFile(nodes)?.id;
  const active = meta.active && fileIds.has(meta.active) ? meta.active : firstLaunch;
  if (active) await useEditor.getState().open(active, { push: false });
}

export async function load({ set }: LibraryCtx): Promise<void> {
  const backend = getBackend();
  const root = await backend.getRoot();
  const nodes = await backend.listTree();
  const meta = await backend.readMeta();
  const trash = await backend.listTrash();
  const exists = (id: string): boolean => nodes.some((n) => n.id === id);
  const smartFolders = cleanSmartFolders(meta.smartFolders);
  set({
    root, nodes, trash, loaded: true,
    cwd: restoredCwd(meta.cwd, nodes, smartFolders),
    smartFolders,
    favorites: meta.favorites.filter(exists),
    tagsMeta: meta.tags,
    goals: meta.goals,
  });
  useView.getState().set({ sideW: clampPanelWidth('side', meta.sideW), listW: clampPanelWidth('list', meta.listW) });
  await restoreSession(meta, nodes);
}

export async function refresh({ set }: LibraryCtx): Promise<void> {
  const backend = getBackend();
  const [nodes, trash] = await Promise.all([backend.listTree(), backend.listTrash()]);
  set({ nodes, trash });
}

/** After the open document is trashed: open the newest file, or make one. */
export async function openFallback({ get }: LibraryCtx): Promise<void> {
  const next = mostRecentFile(get().nodes);
  if (next) {
    await useEditor.getState().open(next.id, { push: false });
    return;
  }
  const made = await getBackend().createFile('', UNTITLED_NAME);
  await get().refresh();
  await useEditor.getState().open(made.id, { push: false });
}

async function createEntry({ set, get }: LibraryCtx, kind: 'file' | 'folder'): Promise<Node> {
  const parent = targetFolder(get(), useEditor.getState().activeId);
  const backend = getBackend();
  const node = kind === 'file'
    ? await backend.createFile(parent, UNTITLED_NAME)
    : await backend.createFolder(parent, NEW_FOLDER_NAME);
  await get().refresh();
  set({ cwd: kind === 'file' && get().cwd === 'recents' ? 'recents' : parent, filter: '' });
  return node;
}

export async function newDoc(ctx: LibraryCtx): Promise<string> {
  const node = await createEntry(ctx, 'file');
  await useEditor.getState().open(node.id);
  void ctx.get().saveMeta();
  return node.id;
}

export async function newFolder(ctx: LibraryCtx): Promise<string> {
  return (await createEntry(ctx, 'folder')).id;
}
