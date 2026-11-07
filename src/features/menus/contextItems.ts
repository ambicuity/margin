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
import { t } from '../../i18n';
import { confirmAction } from '../../lib/confirm';

export type { CtxEntry, CtxItem } from './menuTypes';

const lib = () => useLibrary.getState();

/** Deleting from the Trash is for good: ask first. */
async function purgeAfterAsking(tid: string, name: string): Promise<void> {
  const ok = await confirmAction({
    message: t('Delete “{name}” immediately?', { name }),
    detail: t('You can’t undo this.'),
    okLabel: t('Delete'),
  });
  if (ok) await lib().purge(tid);
}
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
  return { label: fav ? t('Remove from Favorites') : t('Add to Favorites'), run: () => lib().toggleFav(id) };
}

function trashItems(tid: string | null): CtxEntry[] {
  const entry = lib().trash.find((t) => t.tid === tid);
  if (!entry) return [];
  return [
    { label: t('Put Back'), run: () => lib().restore(entry.tid) }, SEP,
    { label: t('Delete Immediately'), danger: true, run: () => purgeAfterAsking(entry.tid, entry.name) },
  ];
}

function fileItems(n: Node): CtxEntry[] {
  return [
    { label: t('Open'), run: () => ed().open(n.id) },
    { label: t('Open in New Tab'), run: () => ed().openInTab(n.id) }, SEP,
    { label: t('Rename…'), run: viaDoc(n.id, openTitle('rename')) },
    { label: t('Move To…'), run: viaDoc(n.id, openTitle('move')) },
    { label: t('Duplicate'), run: () => duplicate(n) },
    favItem(n.id),
    { label: t('Copy Link'), run: () => copyText(`[[${stripExt(n.name)}]]`, t('Link copied')) }, SEP,
    { label: t('Export HTML'), run: viaDoc(n.id, () => exportDoc('html')) },
    { label: t('Export Markdown'), run: viaDoc(n.id, () => exportDoc('md')) }, SEP,
    { label: t('Move to Trash'), danger: true, run: () => lib().trashNode(n.id) },
  ];
}

function folderItems(id: string, isFolder: boolean): CtxEntry[] {
  const here = (fn: () => Promise<unknown>) => async () => {
    lib().setCwd(id);
    await fn();
  };
  const out: CtxEntry[] = [
    { label: t('Open'), run: () => lib().setCwd(id) }, SEP,
    { label: t('New Document Here'), run: here(newDocumentAndFocus) },
    { label: t('New Folder Here'), run: here(() => lib().newFolder()) }, SEP,
  ];
  if (isFolder) out.push({ label: t('Rename'), run: () => { lib().setCwd(parentOf(id)); requestRename(id); } });
  out.push(favItem(id));
  if (isFolder) out.push(SEP, { label: t('Move to Trash'), danger: true, run: () => lib().trashNode(id) });
  return out;
}

/** A saved search: removing it never touches the documents it lists. */
function smartItems(name: string): CtxEntry[] {
  return [
    { label: t('Open'), run: () => lib().setCwd(smartCwd(name)) }, SEP,
    { label: t('Remove Smart Folder'), run: () => lib().removeSmartFolder(name) },
  ];
}

export function contextItems(ctx: CtxMenu): CtxEntry[] {
  if (ctx.kind === 'editor') return editorItems(ctx.check);
  if (ctx.kind === 'trash') return trashItems(ctx.id);
  if (ctx.kind === 'smart' && ctx.id !== null) return smartItems(ctx.id);
  const node = lib().nodes.find((n) => n.id === ctx.id);
  if (ctx.kind === 'location' && ctx.id !== null) return folderItems(ctx.id, false);
  if (!node) return [];
  if (node.kind === 'file') return fileItems(node);
  return folderItems(node.id, ctx.kind === 'folder' || ctx.kind === 'favorite');
}
