/** Context menu entries per target kind, ported from the prototype `ctxItems`. */
import { smartCwd } from '../../stores/smartFolders';
import { getBackend } from '../../lib/backend';
import type { Node } from '../../lib/backend';
import { splitExt, stripExt } from '../../lib/text/names';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { parentOf } from '../../stores/paths';
import type { CtxMenu } from '../../stores/view';
import { useView } from '../../stores/view';
import { exportDoc } from '../export/exportDoc';
import { useTextIndex } from '../library/textIndex';
import { copyText, textOf } from '../palette/commandContext';
import { requestRename, setTitleIntent, type TitleIntent } from '../palette/intents';
import { editorItems } from './editorItems';
import { SEP, type CtxEntry, type CtxItem } from './menuTypes';
import { newDocumentAndFocus } from '../palette/goToWhenReady';

export type { CtxEntry, CtxItem } from './menuTypes';

const lib = () => useLibrary.getState();
const ed = () => useEditor.getState();

/** Opens `id` first when it is not the active document, then runs `fn`. */
const viaDoc = (id: string, fn: () => unknown) => async () => {
  if (ed().activeId !== id) await ed().open(id);
  await fn();
};

const openTitle = (intent: TitleIntent) => () => {
  setTitleIntent(intent);
  useView.getState().set({ pop: 'title', ctx: null });
};

async function duplicate(node: Node): Promise<void> {
  const [base, ext] = splitExt(node.name);
  const text = await textOf(node.id);
  const copy = await getBackend().createFile(node.parent, `${base} copy${ext}`);
  await getBackend().writeFile(copy.id, text);
  await lib().refresh();
  useTextIndex.getState().setText(copy.id, text);
  await ed().open(copy.id);
}

function favItem(id: string): CtxItem {
  const fav = lib().favorites.includes(id);
  return { label: fav ? 'Remove from Favorites' : 'Add to Favorites', run: () => lib().toggleFav(id) };
}

function trashItems(tid: string | null): CtxEntry[] {
  const entry = lib().trash.find((t) => t.tid === tid);
  if (!entry) return [];
  return [
    { label: 'Put Back', run: () => lib().restore(entry.tid) }, SEP,
    { label: 'Delete Immediately', danger: true, run: () => lib().purge(entry.tid) },
  ];
}

function fileItems(n: Node): CtxEntry[] {
  return [
    { label: 'Open', run: () => ed().open(n.id) },
    { label: 'Open in New Tab', run: () => ed().openInTab(n.id) }, SEP,
    { label: 'Rename…', run: viaDoc(n.id, openTitle('rename')) },
    { label: 'Move To…', run: viaDoc(n.id, openTitle('move')) },
    { label: 'Duplicate', run: () => duplicate(n) },
    favItem(n.id),
    { label: 'Copy Link', run: () => copyText(`[[${stripExt(n.name)}]]`, 'Link copied') }, SEP,
    { label: 'Export HTML', run: viaDoc(n.id, () => exportDoc('html')) },
    { label: 'Export Markdown', run: viaDoc(n.id, () => exportDoc('md')) }, SEP,
    { label: 'Move to Trash', danger: true, run: () => lib().trashNode(n.id) },
  ];
}

function folderItems(id: string, isFolder: boolean): CtxEntry[] {
  const here = (fn: () => Promise<unknown>) => async () => {
    lib().setCwd(id);
    await fn();
  };
  const out: CtxEntry[] = [
    { label: 'Open', run: () => lib().setCwd(id) }, SEP,
    { label: 'New Document Here', run: here(newDocumentAndFocus) },
    { label: 'New Folder Here', run: here(() => lib().newFolder()) }, SEP,
  ];
  if (isFolder) out.push({ label: 'Rename', run: () => { lib().setCwd(parentOf(id)); requestRename(id); } });
  out.push(favItem(id));
  if (isFolder) out.push(SEP, { label: 'Move to Trash', danger: true, run: () => lib().trashNode(id) });
  return out;
}

/** A saved search: removing it never touches the documents it lists. */
function smartItems(name: string): CtxEntry[] {
  return [
    { label: 'Open', run: () => lib().setCwd(smartCwd(name)) }, SEP,
    { label: 'Remove Smart Folder', run: () => lib().removeSmartFolder(name) },
  ];
}

export function contextItems(ctx: CtxMenu): CtxEntry[] {
  if (ctx.kind === 'editor') return editorItems();
  if (ctx.kind === 'trash') return trashItems(ctx.id);
  if (ctx.kind === 'smart' && ctx.id !== null) return smartItems(ctx.id);
  const node = lib().nodes.find((n) => n.id === ctx.id);
  if (ctx.kind === 'location' && ctx.id !== null) return folderItems(ctx.id, false);
  if (!node) return [];
  if (node.kind === 'file') return fileItems(node);
  return folderItems(node.id, ctx.kind === 'folder' || ctx.kind === 'favorite');
}
