/** Typewriter mode: once the text reaches it, keep the caret's line at 42% of the window. */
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

/**
 * The element that actually scrolls. The editor grows with its text inside a
 * scrolling pane, so that is usually an ancestor rather than CodeMirror's scroller.
 */
export function scrollingElement(view: EditorView): HTMLElement {
  if (view.scrollDOM.scrollHeight > view.scrollDOM.clientHeight + 1) return view.scrollDOM;
  for (let el = view.dom.parentElement; el; el = el.parentElement) {
    const overflow = getComputedStyle(el).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && el.scrollHeight > el.clientHeight + 1) return el;
  }
  return view.scrollDOM;
}

function scheduleScroll(view: EditorView): void {
  view.requestMeasure({
    read: (v) => {
      const scroller = scrollingElement(v);
      const top = typewriterScrollTop({
        lineScreenTop: measureLineTop(v),
        scrollerScreenTop: scroller.getBoundingClientRect().top,
        scrollTop: scroller.scrollTop,
        clientHeight: scroller.clientHeight,
      });
      return { scroller, top };
    },
    write: ({ scroller, top }) => {
      if (Math.abs(scroller.scrollTop - top) >= 1) scroller.scrollTop = top;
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
