// Saving: debounced autosave, conflict-checked writes, version snapshots, and
// reloading documents that changed outside Margin.

import { CHANGED_ON_DISK, getBackend, MISSING_ON_DISK } from '../lib/backend';
import type { Version } from '../lib/backend';
import { decodeText, encodeText, PLAIN_FORMAT } from '../lib/text/fileFormat';
import { baselines, cancelPending, formats, pendingSaves, stamps } from './editorCache';
import { SAVE_DELAY_MS, SNAPSHOT_GAP_MS, type EditorCtx } from './editorTypes';
import { nameOf, parentOf, union, without } from './paths';
import { useView } from './view';
import { t } from '../i18n';
import { can } from '../platform';

const flash = (msg: string): void => useView.getState().flash(msg);

const reasonOf = (error: unknown): string =>
  typeof error === 'string' ? error : error instanceof Error ? error.message : '';

/** The editor's LF text in the document's original on-disk form (BOM, CRLF). */
const onDisk = (id: string, text: string): string => encodeText(text, formats.get(id) ?? PLAIN_FORMAT);

export async function refreshVersions({ set }: EditorCtx, id: string): Promise<Version[]> {
  const list = await getBackend().listVersions(id);
  set((s) => ({ versions: { ...s.versions, [id]: list } }));
  return list;
}

/** Snapshots the pre-edit text once, then the current text at most every SNAPSHOT_GAP_MS. */
async function snapshotIfDue(ctx: EditorCtx, id: string, text: string, force: boolean): Promise<void> {
  const backend = getBackend();
  const known = ctx.get().versions[id] ?? (await refreshVersions(ctx, id));
  const baseline = baselines.get(id);
  baselines.delete(id);
  if (known.length === 0 && baseline !== undefined && baseline !== text) {
    await backend.snapshot(id, baseline);
    await refreshVersions(ctx, id);
    if (!force) return;
  }
  const latest = ctx.get().versions[id]?.[0];
  if (!force && latest && Date.now() - latest.ms < SNAPSHOT_GAP_MS) return;
  await backend.snapshot(id, text);
  await refreshVersions(ctx, id);
}

/** Loads the on-disk text into the editor, marking it clean. */
async function loadFromDisk({ set, get }: EditorCtx, id: string, onlyIfClean = false): Promise<void> {
  const disk = await getBackend().readStamped(id);
  // Typing may have started during the read. Then keep the writer's text and the
  // old stamp: their next save sees the outside change and keeps both versions.
  if (onlyIfClean && get().dirty.includes(id)) return;
  const { text, format } = decodeText(disk.text);
  stamps.set(id, disk.stamp);
  formats.set(id, format);
  baselines.delete(id);
  set((s) => ({ texts: { ...s.texts, [id]: text }, dirty: without(s.dirty, id), missing: without(s.missing, id) }));
}

/**
 * The file changed outside Margin while it had unsaved edits here: keep both.
 * Our text goes to "<name> (conflict).md"; the original shows the disk version.
 */
async function keepBoth(ctx: EditorCtx, id: string, text: string): Promise<boolean> {
  const backend = getBackend();
  const name = nameOf(id);
  try {
    const copy = await backend.createFile(parentOf(id), `${name.replace(/\.md$/i, '')} (conflict).md`);
    await backend.writeFile(copy.id, onDisk(id, text));
    await loadFromDisk(ctx, id);
    const { useLibrary } = await import('./library');
    await useLibrary.getState().refresh();
    flash(t('“{name}” changed outside Margin. Your version was saved as “{copy}”.', { name, copy: copy.name }));
    return true;
  } catch (error) {
    console.error(`Could not keep both versions of ${id}`, error);
    flash(t('“{name}” changed outside Margin and your version couldn’t be saved', { name }));
    return false;
  }
}

function markMissing({ set }: EditorCtx, id: string): false {
  set((s) => ({ missing: union(s.missing, id) }));
  flash(can('shortcutHints')
    ? t('“{name}” was moved or deleted outside Margin. Your text is kept; press ⌘S to save it again.', { name: nameOf(id) })
    : t('“{name}” was moved or deleted outside Margin. Your text is kept; choose Save in Commands to save it again.', { name: nameOf(id) }));
  return false;
}

/** The save in progress per document: the next one waits for it. */
const inFlight = new Map<string, Promise<boolean>>();

/**
 * Writes one document; `force` (⌘S) also recreates a file that vanished. False
 * when not saved. Saves of one document run one after another: two at once would
 * both expect the old stamp, and the second would take the first for an outside
 * change and keep a needless "(conflict)" copy of the writer's own text.
 */
export function persist(ctx: EditorCtx, id: string, force: boolean): Promise<boolean> {
  cancelPending(id);
  const previous = inFlight.get(id);
  const run = (previous ?? Promise.resolve(true))
    .catch(() => false)
    // Queued behind another save: write only if there is something new (or ⌘S insists).
    .then(() => (previous && !force && !ctx.get().dirty.includes(id) ? true : writeNow(ctx, id, force)));
  inFlight.set(id, run);
  void run.finally(() => { if (inFlight.get(id) === run) inFlight.delete(id); });
  return run;
}

async function writeNow(ctx: EditorCtx, id: string, force: boolean): Promise<boolean> {
  const text = ctx.get().texts[id];
  if (text === undefined) return true;
  const isMissing = ctx.get().missing.includes(id);
  const expected = force && isMissing ? null : stamps.get(id) ?? null;
  try {
    stamps.set(id, await getBackend().writeFile(id, onDisk(id, text), expected));
  } catch (error) {
    const reason = reasonOf(error);
    if (reason.includes(CHANGED_ON_DISK)) return keepBoth(ctx, id, text);
    if (reason.includes(MISSING_ON_DISK)) return markMissing(ctx, id);
    console.error(`Could not save ${id}`, error);
    flash(t('Couldn’t save “{name}”', { name: nameOf(id) }));
    return false;
  }
  // Edited again while this was being written: still dirty, the next save writes that.
  ctx.set((s) => (s.texts[id] === text
    ? { dirty: without(s.dirty, id), missing: without(s.missing, id) }
    : { missing: without(s.missing, id) }));
  try {
    await snapshotIfDue(ctx, id, text, force);
  } catch (error) {
    console.warn(`Could not snapshot ${id}`, error);
  }
  return true;
}

export function schedule(ctx: EditorCtx, id: string): void {
  cancelPending(id);
  pendingSaves.set(id, setTimeout(() => {
    pendingSaves.delete(id);
    void persist(ctx, id, false);
  }, SAVE_DELAY_MS));
}

/** Picks up edits made outside Margin to a document with no unsaved changes here. */
export async function revalidate(ctx: EditorCtx, id: string): Promise<void> {
  if (ctx.get().dirty.includes(id)) return;
  try {
    const stamp = await getBackend().stat(id);
    if (stamp === null) {
      ctx.set((s) => ({ missing: union(s.missing, id) }));
      return;
    }
    if (stamp !== stamps.get(id)) await loadFromDisk(ctx, id, true);
  } catch (error) {
    console.warn(`Could not check ${id} for outside changes`, error);
  }
}

export async function flushAll(ctx: EditorCtx): Promise<boolean> {
  const results = await Promise.all(ctx.get().dirty.map((id) => persist(ctx, id, false)));
  return results.every(Boolean);
}

export async function restoreVersion(ctx: EditorCtx, id: string, ms: number): Promise<void> {
  try {
    const backend = getBackend();
    const text = await backend.readVersion(id, ms);
    const current = ctx.get().texts[id];
    if (current !== undefined && current !== text) await backend.snapshot(id, current);
    baselines.delete(id);
    ctx.get().setText(id, text);
    ctx.set({ caret: 0 });
    await refreshVersions(ctx, id);
  } catch (error) {
    console.error(`Could not restore version ${ms} of ${id}`, error);
    flash(t('Couldn’t restore that version'));
  }
}
