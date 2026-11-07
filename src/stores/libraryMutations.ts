// Rename, move, trash and restore. Pending edits are saved first so an
// autosave can never recreate a path that just moved.

import { getBackend } from '../lib/backend';
import type { Node } from '../lib/backend';
import { sanitizeName } from '../lib/text/names';
import { useAuthors } from './authors';
import { useEditor } from './editor';
import { dropState, errorMessage, fileNameFor, remapState } from './libraryHelpers';
import { openFallback } from './libraryLoad';
import { pathOf } from './librarySelectors';
import type { LibraryCtx } from './libraryTypes';
import { isWithin } from './paths';
import { useView } from './view';
import { t } from '../i18n';

const flash = (msg: string): void => useView.getState().flash(msg);

/** Saves pending edits and authorship so nothing is written to the old path afterwards. */
async function settle(): Promise<boolean> {
  const isSaved = await useEditor.getState().flushAll();
  await useAuthors.getState().flush();
  return isSaved;
}

async function relocated(ctx: LibraryCtx, id: string, node: Node): Promise<void> {
  await ctx.get().refresh();
  ctx.set(remapState(ctx.get(), id, node.id));
  useEditor.getState().remapId(id, node.id);
  void ctx.get().saveMeta();
}

export async function rename(ctx: LibraryCtx, id: string, name: string): Promise<void> {
  const node = ctx.get().nodes.find((n) => n.id === id);
  const clean = sanitizeName(name);
  if (!node || !clean) return;
  const finalName = fileNameFor(node, clean);
  if (finalName === node.name) return;
  if (!(await settle())) return;
  try {
    await relocated(ctx, id, await getBackend().rename(id, finalName));
  } catch (error) {
    flash(t('Couldn’t rename “{name}”: {reason}', { name: node.name, reason: errorMessage(error) }));
  }
}

export async function moveNode(ctx: LibraryCtx, id: string, parent: string): Promise<void> {
  const node = ctx.get().nodes.find((n) => n.id === id);
  if (!node || node.parent === parent) return;
  if (!(await settle())) return;
  try {
    await relocated(ctx, id, await getBackend().moveNode(id, parent));
    flash(t('Moved to {path}', { path: pathOf(ctx.get(), parent) }));
  } catch (error) {
    flash(errorMessage(error));
  }
}

export async function trashNode(ctx: LibraryCtx, id: string): Promise<void> {
  const node = ctx.get().nodes.find((n) => n.id === id);
  if (!node) return;
  await settle();
  try {
    await getBackend().trashNode(id);
  } catch (error) {
    flash(t('Couldn’t move “{name}” to Trash: {reason}', { name: node.name, reason: errorMessage(error) }));
    return;
  }
  await ctx.get().refresh();
  ctx.set(dropState(ctx.get(), id, node.parent));
  const editor = useEditor.getState();
  const wasActive = editor.activeId !== null && isWithin(editor.activeId, id);
  editor.forget([id]);
  if (wasActive) await openFallback(ctx);
  flash(t('Moved “{name}” to Trash', { name: node.name }));
  void ctx.get().saveMeta();
}

export async function restore(ctx: LibraryCtx, tid: string): Promise<void> {
  try {
    const node = await getBackend().restore(tid);
    await ctx.get().refresh();
    flash(t('Restored “{name}”', { name: node.name }));
  } catch (error) {
    flash(t('Couldn’t restore: {reason}', { reason: errorMessage(error) }));
  }
}
