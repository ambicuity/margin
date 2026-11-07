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

const prefersReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const GLIDE_MS = 180;
const glides = new WeakMap<HTMLElement, number>();

/**
 * Scrolls to `top` over a few frames. Our own frames rather than
 * `behavior: 'smooth'`: WebKit drops a smooth scroll when the editor sets
 * scrollTop while it runs, and the line would stay where it was.
 */
export function glideTo(scroller: HTMLElement, top: number, now: () => number = () => performance.now()): void {
  const from = scroller.scrollTop;
  const start = now();
  const step = (): void => {
    const t = Math.min(1, (now() - start) / GLIDE_MS);
    const eased = 1 - (1 - t) ** 3;
    scroller.scrollTop = from + (top - from) * eased;
    glides.set(scroller, t < 1 ? requestAnimationFrame(step) : 0);
  };
  cancelAnimationFrame(glides.get(scroller) ?? 0);
  step();
}

/** `smooth`: glide there (after a click) instead of jumping (while typing). */
function scheduleScroll(view: EditorView, smooth = false): void {
  view.requestMeasure({
    read: (v) => {
      const scroller = scrollingElement(v);
      const top = typewriterScrollTop({
        lineScreenTop: measureLineTop(v),
        scrollerScreenTop: scroller.getBoundingClientRect().top,
        scrollTop: scroller.scrollTop,
        clientHeight: scroller.clientHeight,
      });
      return { scroller, top, smooth };
    },
    write: ({ scroller, top, smooth: glide }) => {
      if (Math.abs(scroller.scrollTop - top) < 1) return;
      if (glide && !prefersReducedMotion()) glideTo(scroller, top);
      else {
        cancelAnimationFrame(glides.get(scroller) ?? 0);
        scroller.scrollTop = top;
      }
    },
  });
}

const byPointer = (update: ViewUpdate): boolean => update.transactions.some((tr) => tr.isUserEvent('select.pointer'));

/**
 * Keeps the caret line at 42% of the viewport while writing and moving with
 * the keyboard. A click or drag only places the caret, so the text stays where
 * the writer clicked; the next keystroke glides the line back into place.
 */
export function typewriter(enabled: () => boolean): Extension {
  return ViewPlugin.fromClass(
    class {
      /** The caret was last placed with the mouse and the line is off its spot. */
      clicked = false;

      constructor(view: EditorView) {
        if (enabled()) scheduleScroll(view);
      }

      update(update: ViewUpdate): void {
        if (!enabled()) return;
        if (byPointer(update) && !update.docChanged) {
          this.clicked = true;
          return;
        }
        if (update.selectionSet || update.docChanged || hasEffect(update, settingsChanged)) {
          scheduleScroll(update.view, this.clicked);
          this.clicked = false;
        }
      }
    },
  );
}
