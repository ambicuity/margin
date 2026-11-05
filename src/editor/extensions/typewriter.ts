/** Typewriter mode: keep the caret's visual line at 42% of the scroller height. */
import type { Extension } from '@codemirror/state';
import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { hasEffect, settingsChanged } from './refresh';

export const TYPEWRITER_RATIO = 0.42;

export interface TypewriterMeasure {
  lineScreenTop: number;
  scrollerScreenTop: number;
  scrollTop: number;
  clientHeight: number;
}

/** The scrollTop that puts a line (given in screen coordinates) at 42% of the scroller. */
export function typewriterScrollTop(m: TypewriterMeasure): number {
  const lineOffset = m.lineScreenTop - m.scrollerScreenTop;
  return Math.max(0, m.scrollTop + lineOffset - m.clientHeight * TYPEWRITER_RATIO);
}

function measureLineTop(view: EditorView): number {
  const head = view.state.selection.main.head;
  const coords = view.coordsAtPos(head);
  if (coords) return coords.top;
  return view.lineBlockAt(head).top + view.documentTop;
}

function scheduleScroll(view: EditorView): void {
  view.requestMeasure({
    read: (v) =>
      typewriterScrollTop({
        lineScreenTop: measureLineTop(v),
        scrollerScreenTop: v.scrollDOM.getBoundingClientRect().top,
        scrollTop: v.scrollDOM.scrollTop,
        clientHeight: v.scrollDOM.clientHeight,
      }),
    write: (top, v) => {
      if (Math.abs(v.scrollDOM.scrollTop - top) >= 1) v.scrollDOM.scrollTop = top;
    },
  });
}

/** Scrolls so the caret line sits at 42% of the viewport after every selection or doc change. */
export function typewriter(enabled: () => boolean): Extension {
  return ViewPlugin.fromClass(
    class {
      constructor(view: EditorView) {
        if (enabled()) scheduleScroll(view);
      }

      update(update: ViewUpdate): void {
        if (!enabled()) return;
        if (update.selectionSet || update.docChanged || hasEffect(update, settingsChanged)) {
          scheduleScroll(update.view);
        }
      }
    },
  );
}
