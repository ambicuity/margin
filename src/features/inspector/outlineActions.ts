// What the outline does to the document. With the editor on screen these are
// real editor changes (a move is one undo step); otherwise they go through the
// store, which is also how the panel is unit-tested.

import { goTo } from '../../editor/commands';
import { minimalChange } from '../../editor/useEditorView';
import type { OutlineEntry } from '../../lib/markdown/outline';
import type { MovedSection } from '../../lib/markdown/sections';
import { useEditor } from '../../stores/editor';
import { getEditorHandle } from '../document/editorRef';

function visibleView(id: string) {
  return useEditor.getState().activeId === id ? getEditorHandle()?.view ?? null : null;
}

export function jumpToHeading(id: string, entry: OutlineEntry): void {
  const view = visibleView(id);
  if (view) goTo(view, entry.offset, 0);
  else useEditor.getState().setCaret(entry.offset);
}

export function applyMovedSection(id: string, moved: MovedSection): void {
  const view = visibleView(id);
  if (!view) {
    useEditor.getState().setText(id, moved.text);
    useEditor.getState().setCaret(moved.offset);
    return;
  }
  view.dispatch({
    changes: minimalChange(view.state.doc.toString(), moved.text),
    selection: { anchor: moved.offset },
    scrollIntoView: true,
    userEvent: 'move.section',
  });
}
