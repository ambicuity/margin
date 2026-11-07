/** Store accessors and helpers shared by the command implementations. */
import type { EditorView } from '@codemirror/view';
import { t } from '../../i18n';
import { getBackend } from '../../lib/backend';
import type { Node } from '../../lib/backend';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { getEditorHandle } from '../document/editorRef';
import { useTextIndex } from '../library/textIndex';

export const NO_EDITOR_MSG = t('Switch to the editor to format text');

export const view = () => useView.getState();
export const lib = () => useLibrary.getState();
export const ed = () => useEditor.getState();
export const prefs = () => useSettings.getState();
export const flash = (msg: string): void => useView.getState().flash(msg);

export const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const activeId = (): string | null => ed().activeId;

export const nodeById = (id: string | null): Node | undefined =>
  id === null ? undefined : lib().nodes.find((n) => n.id === id);

export const activeNode = (): Node | undefined => nodeById(activeId());

/** Runs `fn` with the active id, or does nothing when no document is open. */
export function withDoc(fn: (id: string) => unknown): () => Promise<void> {
  return async () => {
    const id = activeId();
    if (id !== null) await fn(id);
  };
}

/** Runs `fn` on the live editor view, or flashes a hint when the editor is not mounted. */
export function withEditor(fn: (v: EditorView) => unknown): () => Promise<void> {
  return async () => {
    const v = getEditorHandle()?.view;
    if (!v) {
      flash(NO_EDITOR_MSG);
      return;
    }
    await fn(v);
    v.focus();
  };
}

/** Re-reads the tree and indexes any new files. */
export async function refreshLibrary(): Promise<void> {
  await lib().refresh();
  await useTextIndex.getState().loadAll(lib().nodes);
}

export async function textOf(id: string): Promise<string> {
  const known = ed().texts[id] ?? useTextIndex.getState().texts[id];
  return known ?? getBackend().readFile(id);
}

/** Clipboard write with a hidden-textarea fallback; flashes `msg` on success. */
export async function copyText(str: string, msg?: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(str);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = str;
    ta.style.cssText = 'position:fixed;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  if (msg) flash(msg);
}

export const basename = (path: string): string => path.split(/[\\/]/).filter(Boolean).pop() ?? path;
