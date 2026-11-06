/**
 * The editor grows with its text, so on a short document most of the pane is
 * the scroller's empty space. A click there should put the caret in the text
 * (at the nearest position, usually the end) like any Mac editor, instead of
 * focusing the scroll container where typing goes nowhere.
 */
import { EditorView, ViewPlugin } from '@codemirror/view';
import type { Extension } from '@codemirror/state';

const PRIMARY_BUTTON = 0;

export function placeCaretFromClick(view: EditorView, event: MouseEvent): void {
  if (event.button !== PRIMARY_BUTTON) return;
  if (view.contentDOM.contains(event.target as Node)) return;
  event.preventDefault();
  const pos = view.posAtCoords({ x: event.clientX, y: event.clientY }, false);
  const head = Math.min(pos ?? view.state.doc.length, view.state.doc.length);
  view.dispatch({ selection: { anchor: head } });
  view.focus();
}

export function clickBelowText(): Extension {
  return ViewPlugin.define((view) => {
    const onMouseDown = (event: MouseEvent): void => placeCaretFromClick(view, event);
    view.scrollDOM.addEventListener('mousedown', onMouseDown);
    return { destroy: () => view.scrollDOM.removeEventListener('mousedown', onMouseDown) };
  });
}
