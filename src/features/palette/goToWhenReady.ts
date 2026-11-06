/** Selects a range once the editor shows document `id` (it may still be mounting). */
import { goTo } from '../../editor/commands';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { getEditorHandle } from '../document/editorRef';

export const GOTO_RETRIES = 10;

const nextFrame = (cb: () => void): void => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(cb);
  else setTimeout(cb, 16);
};

export function goToWhenReady(id: string, from: number, length: number, tries = GOTO_RETRIES): void {
  const v = getEditorHandle()?.view;
  const s = useEditor.getState();
  const ready = v && s.activeId === id && v.state.doc.toString() === (s.texts[id] ?? '').replace(/\r\n?/g, '\n');
  if (v && ready) {
    goTo(v, from, length);
    return;
  }
  if (tries > 0) nextFrame(() => goToWhenReady(id, from, length, tries - 1));
}

/** Creates a document in the current folder, opens it and puts the caret in the editor. */
export async function newDocumentAndFocus(): Promise<string> {
  // A full-page preview hides the editor; a new document is for writing, so show it.
  const view = useView.getState();
  if (view.preview && view.layout === 'full') view.set({ preview: false });
  const id = await useLibrary.getState().newDoc();
  goToWhenReady(id, 0, 0);
  return id;
}

/** Puts keyboard focus in the editor once it has mounted (e.g. right after launch). */
export function focusEditorWhenReady(tries = GOTO_RETRIES): void {
  const handle = getEditorHandle();
  if (handle?.view) {
    handle.focus();
    return;
  }
  if (tries > 0) nextFrame(() => focusEditorWhenReady(tries - 1));
}
