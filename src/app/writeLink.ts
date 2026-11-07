// margin://write: append, prepend or replace text in a library document, for
// Shortcuts such as a diary. Only links carrying the token from Settings ▸
// Automation may change anything. An open document changes through the editor
// store, so the edit shows at once, is saved, and ⌘Z undoes it.

import { t } from '../i18n';
import { getBackend } from '../lib/backend';
import type { MarginLink, WriteMode } from '../lib/urlScheme';
import { useEditor } from '../stores/editor';
import { useLibrary } from '../stores/library';
import { useSettings } from '../stores/settings';
import { useView } from '../stores/view';
import { useTextIndex } from '../features/library/textIndex';

export type WriteLink = Extract<MarginLink, { action: 'write' }>;

const flash = (msg: string): void => useView.getState().flash(msg);
const baseName = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
const parentOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/** Compares without stopping at the first difference. */
function sameSecret(given: string, expected: string): boolean {
  if (!expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

/** The document after the write; appended and prepended text go on their own line. */
export function combine(existing: string, text: string, mode: WriteMode): string {
  if (mode === 'replace' || !existing) return text;
  if (mode === 'append') return existing.endsWith('\n') ? existing + text : `${existing}\n${text}`;
  return text.endsWith('\n') ? text + existing : `${text}\n${existing}`;
}

const DONE: Record<WriteMode, (name: string) => string> = {
  append: (name) => t('Added to “{name}”', { name }),
  prepend: (name) => t('Added to “{name}”', { name }),
  replace: (name) => t('Replaced the text of “{name}”', { name }),
};

async function writeExisting(id: string, link: WriteLink): Promise<void> {
  const editor = useEditor.getState();
  if (id in editor.texts) {
    editor.setText(id, combine(editor.texts[id] ?? '', link.text, link.mode));
    await editor.saveNow(id);
    return;
  }
  const backend = getBackend();
  const next = combine(await backend.readFile(id), link.text, link.mode);
  await backend.writeFile(id, next);
  useTextIndex.getState().setText(id, next);
}

/** Creates the document inside a folder that already exists; returns its id, or null. */
async function create(link: WriteLink): Promise<string | null> {
  const parent = parentOf(link.path);
  const { nodes } = useLibrary.getState();
  const folder = parent === '' ? '' : nodes.find((n) => n.kind === 'folder' && n.id.toLowerCase() === parent.toLowerCase())?.id;
  if (folder === undefined) {
    flash(t('There’s no folder “{folder}” in your library', { folder: parent }));
    return null;
  }
  const backend = getBackend();
  const node = await backend.createFile(folder, baseName(link.path));
  await backend.writeFile(node.id, link.text);
  useTextIndex.getState().setText(node.id, link.text);
  return node.id;
}

/** Carries out a write link; returns the document's id when something was written. */
export async function writeLink(link: WriteLink): Promise<string | null> {
  if (!sameSecret(link.token, useSettings.getState().automationToken)) {
    flash(t('To let other apps change documents, use the token in Settings ▸ Automation'));
    return null;
  }
  const wanted = link.path.toLowerCase();
  const existing = useLibrary.getState().nodes.find((n) => n.kind === 'file' && n.id.toLowerCase() === wanted);
  try {
    const id = existing ? existing.id : await create(link);
    if (id === null) return null;
    if (existing) await writeExisting(id, link);
    await useLibrary.getState().refresh();
    flash(existing ? DONE[link.mode](baseName(id)) : t('Created “{name}”', { name: baseName(id) }));
    return id;
  } catch (error) {
    console.error('margin://write failed', error);
    flash(t('Couldn’t write to “{name}”', { name: baseName(link.path) }));
    return null;
  }
}
