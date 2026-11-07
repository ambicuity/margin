// Opening documents, tabs, and back/forward history (the prototype's
// openDoc/closeTab/cycleTab/goBack/goFwd).

import { getBackend } from '../lib/backend';
import { decodeText } from '../lib/text/fileFormat';
import { formats, stamps } from './editorCache';
import { HISTORY_MAX, type EditorCtx, type EditorStore, type OpenOptions } from './editorTypes';
import { nameOf, union, without } from './paths';
import { useView } from './view';
import { t } from '../i18n';

interface Loaded {
  text: string;
  missing: boolean;
}

/** Prototype tab rule: replace the previous active tab if it is open, else append. */
function nextTabs(tabs: string[], prev: string | null, next: string): string[] {
  if (tabs.includes(next)) return tabs;
  if (prev !== null && tabs.includes(prev)) return tabs.map((t) => (t === prev ? next : t));
  return [...tabs, next];
}

const wrapIndex = (index: number, length: number): number => ((index % length) + length) % length;

/**
 * Reads a document for the editor. A file that is gone keeps its last known
 * text (marked missing); a file that exists but can't be read (e.g. not UTF-8)
 * is not opened at all, so nothing can overwrite it. Null means "don't open".
 */
async function loadDoc(before: EditorStore, id: string): Promise<Loaded | null> {
  if (before.dirty.includes(id)) return { text: before.texts[id] ?? '', missing: false };
  const backend = getBackend();
  try {
    const disk = await backend.readStamped(id);
    const { text, format } = decodeText(disk.text);
    stamps.set(id, disk.stamp);
    formats.set(id, format);
    return { text, missing: false };
  } catch (error) {
    const stillThere = await backend.stat(id).catch(() => null);
    if (stillThere === null) return { text: before.texts[id] ?? '', missing: true };
    console.warn(`Could not open ${id}`, error);
    useView.getState().flash(typeof error === 'string' ? error : t('Couldn’t open “{name}”', { name: nameOf(id) }));
    return null;
  }
}

/** Bumped by every open: a slower, earlier open never replaces a later one. */
let opening = 0;

export async function open({ set, get }: EditorCtx, id: string, opts: OpenOptions = {}): Promise<void> {
  const before = get();
  if (id === before.activeId) return;
  const mine = ++opening;
  const loaded = await loadDoc(before, id);
  if (!loaded || mine !== opening) return;
  const s = get();
  const push = opts.push !== false && s.activeId !== null;
  set({
    activeId: id,
    caret: opts.keep ? s.caret : 0,
    texts: { ...s.texts, [id]: loaded.text },
    missing: loaded.missing ? union(s.missing, id) : without(s.missing, id),
    tabs: nextTabs(s.tabs, s.activeId, id),
    hist: push && s.activeId ? [...s.hist, s.activeId].slice(-HISTORY_MAX) : s.hist,
    fwd: push ? [] : s.fwd,
  });
}

export async function closeTab({ set, get }: EditorCtx, id: string): Promise<void> {
  const { tabs, activeId } = get();
  const index = tabs.indexOf(id);
  if (tabs.length <= 1 || index < 0) return;
  const remaining = without(tabs, id);
  set({ tabs: remaining });
  if (id !== activeId) return;
  const neighbour = remaining[Math.min(index, remaining.length - 1)];
  if (neighbour) await get().open(neighbour, { push: false });
}

export async function cycleTab({ get }: EditorCtx, delta: number): Promise<void> {
  const { tabs, activeId } = get();
  if (tabs.length < 2) return;
  const target = tabs[wrapIndex(tabs.indexOf(activeId ?? '') + delta, tabs.length)];
  if (target) await get().open(target, { push: false });
}

export async function back({ set, get }: EditorCtx): Promise<void> {
  const { hist, fwd, activeId } = get();
  const prev = hist[hist.length - 1];
  if (!prev) return;
  set({ hist: hist.slice(0, -1), fwd: activeId ? [activeId, ...fwd] : fwd });
  await get().open(prev, { push: false });
}

export async function forward({ set, get }: EditorCtx): Promise<void> {
  const { hist, fwd, activeId } = get();
  const next = fwd[0];
  if (!next) return;
  set({ fwd: fwd.slice(1), hist: activeId ? [...hist, activeId].slice(-HISTORY_MAX) : hist });
  await get().open(next, { push: false });
}

export async function openInTab({ set, get }: EditorCtx, id: string): Promise<void> {
  const { tabs, activeId } = get();
  if (!tabs.includes(id)) {
    const at = activeId ? tabs.indexOf(activeId) : -1;
    const insertAt = at < 0 ? tabs.length : at + 1;
    set({ tabs: [...tabs.slice(0, insertAt), id, ...tabs.slice(insertAt)] });
  }
  await get().open(id);
}
