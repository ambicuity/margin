/**
 * Drop indicator: while files are dragged over the text, a line between
 * paragraphs shows where an image will be inserted (lib/text/embedTarget.ts,
 * the same rule the drop uses). A text caret would mislead: embeds go after the
 * line under the pointer, never inside it.
 */
import { StateEffect, StateField, type Extension } from '@codemirror/state';
import { Decoration, EditorView } from '@codemirror/view';
import { embedTarget } from '../../lib/text/embedTarget';

/** The document position embeds would be inserted at, or `null` for none. */
export const setDropTarget = StateEffect.define<number | null>();

const BEFORE = Decoration.line({ class: 'cm-drop-before' });
const AFTER = Decoration.line({ class: 'cm-drop-after' });

const target = StateField.define<number | null>({
  create: () => null,
  update(value, tr) {
    let next = tr.docChanged ? null : value;
    for (const e of tr.effects) if (e.is(setDropTarget)) next = e.value;
    return next;
  },
});

/** Line decorations need the document, so they are computed from the state. */
const decorations = EditorView.decorations.compute([target, 'doc'], (state) => {
  const pos = state.field(target);
  if (pos === null) return Decoration.none;
  const { doc } = state;
  if (pos < doc.length || doc.length === 0) return Decoration.set([BEFORE.range(doc.lineAt(pos).from)]);
  const last = doc.line(doc.lines);
  // Ending in a newline, the insertion is before the empty last line; otherwise after the last line.
  return Decoration.set([(last.length === 0 ? BEFORE : AFTER).range(last.from)]);
});

const carriesFiles = (e: DragEvent): boolean => Array.from(e.dataTransfer?.types ?? []).includes('Files');

function show(view: EditorView, e: DragEvent): void {
  const at = view.posAtCoords({ x: e.clientX, y: e.clientY }) ?? view.state.doc.length;
  const pos = embedTarget(view.state.doc.toString(), at);
  if (view.state.field(target) !== pos) view.dispatch({ effects: setDropTarget.of(pos) });
}

function clear(view: EditorView): void {
  if (view.state.field(target) !== null) view.dispatch({ effects: setDropTarget.of(null) });
}

const events = EditorView.domEventHandlers({
  dragover(e, view) {
    if (carriesFiles(e)) show(view, e);
    return false;
  },
  dragleave(e, view) {
    if (!view.dom.contains(e.relatedTarget as Node | null)) clear(view);
    return false;
  },
  drop(_e, view) {
    clear(view);
    return false;
  },
  dragend(_e, view) {
    clear(view);
    return false;
  },
});

export function dropTarget(): Extension {
  return [target, decorations, events];
}
