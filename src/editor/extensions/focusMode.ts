/** Focus mode: dim every visible line and sentence fragment outside `focusRange`. */
import { RangeSetBuilder, StateEffect, type Extension } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { focusRange } from '../../lib/text/sentences';
import { hasEffect, settingsChanged } from './refresh';

export type FocusModeSetting = 'off' | 'sentence' | 'paragraph';

/** Dispatch to force a recompute, e.g. when the setting changes without an edit. */
export const setFocusMode = StateEffect.define<FocusModeSetting>();

const dimMark = Decoration.mark({ class: 'cm-dim' });
const dimLine = Decoration.line({ class: 'cm-dim' });

function currentRange(view: EditorView, mode: 'sentence' | 'paragraph'): [number, number] {
  const head = view.state.selection.main.head;
  const line = view.state.doc.lineAt(head);
  const [from, to] = focusRange(line.text, head - line.from, mode);
  return [line.from + from, line.from + to];
}

function buildDim(view: EditorView, mode: FocusModeSetting): DecorationSet {
  if (mode === 'off') return Decoration.none;
  const [keepFrom, keepTo] = currentRange(view, mode);
  const builder = new RangeSetBuilder<Decoration>();
  const { doc } = view.state;
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = doc.lineAt(pos);
      const isOutside = line.to < keepFrom || line.from > keepTo;
      if (isOutside) builder.add(line.from, line.from, dimLine);
      else {
        if (line.from < keepFrom) builder.add(line.from, keepFrom, dimMark);
        if (keepTo < line.to) builder.add(keepTo, line.to, dimMark);
      }
      pos = line.to + 1;
    }
  }
  return builder.finish();
}

function needsRecompute(update: ViewUpdate): boolean {
  return (
    update.docChanged ||
    update.selectionSet ||
    update.viewportChanged ||
    hasEffect(update, setFocusMode) ||
    hasEffect(update, settingsChanged)
  );
}

/** Marks everything outside the caret's sentence or paragraph with `cm-dim`. */
export function focusMode(getMode: () => FocusModeSetting): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = buildDim(view, getMode());
      }

      update(update: ViewUpdate): void {
        if (needsRecompute(update)) this.decorations = buildDim(update.view, getMode());
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}
