// Split view scroll sync (roadmap #11): the preview follows the editor, one way,
// as in iA Writer, so the panes never fight. The live preview tags top-level
// blocks with their source line (`data-line`, lib/markdown/rehypeSourceLines.ts);
// the editor's top visible line, as a fraction, is mapped between the two
// surrounding blocks.

import type { EditorView } from '@codemirror/view';
import { useEffect, type RefObject } from 'react';
import { getEditorHandle } from '../document/editorRef';

export interface LineAnchor {
  line: number;
  /** Offset of the block from the top of the preview's scrolled content. */
  top: number;
}

/** Breathing room kept above the block at the top of the preview, in px. */
const TOP_MARGIN = 24;

export function previewOffsetForLine(line: number, anchors: readonly LineAnchor[]): number | null {
  if (anchors.length === 0) return null;
  const nextIndex = anchors.findIndex((a) => a.line > line);
  if (nextIndex === 0) return anchors[0]!.top;
  const prev = anchors[(nextIndex === -1 ? anchors.length : nextIndex) - 1]!;
  const next = nextIndex === -1 ? null : anchors[nextIndex]!;
  if (!next) return prev.top;
  const t = (line - prev.line) / (next.line - prev.line);
  return prev.top + (next.top - prev.top) * t;
}

function collectAnchors(desk: HTMLElement): LineAnchor[] {
  const origin = desk.getBoundingClientRect().top - desk.scrollTop;
  return [...desk.querySelectorAll<HTMLElement>('[data-line]')]
    .map((el) => ({ line: Number(el.dataset.line), top: el.getBoundingClientRect().top - origin }))
    .filter((a) => Number.isFinite(a.line))
    .sort((a, b) => a.line - b.line);
}

/** The element the editor actually scrolls in: Margin wraps CodeMirror in
 *  `.editor-pane__scroll` (EditorPane.tsx), so CodeMirror's own scroller doesn't move. */
function editorScroller(view: EditorView): HTMLElement {
  return view.dom.closest<HTMLElement>('.editor-pane__scroll') ?? view.scrollDOM;
}

/** The editor's top visible line, with the fraction of it scrolled past. */
function topVisibleLine(view: EditorView, scroller: HTMLElement): number {
  const height = scroller.getBoundingClientRect().top - view.documentTop;
  const block = view.lineBlockAtHeight(Math.max(0, height));
  const fraction = block.height > 0 ? Math.min(1, Math.max(0, (height - block.top) / block.height)) : 0;
  return view.state.doc.lineAt(block.from).number + fraction;
}

/** While `isActive`, keeps `deskRef`'s scroll level with the editor's. `content`
 *  changes when the rendered preview does, which re-measures the blocks. */
export function useSplitScrollSync(deskRef: RefObject<HTMLElement>, isActive: boolean, content: unknown): void {
  useEffect(() => {
    const view = getEditorHandle()?.view;
    const desk = deskRef.current;
    if (!isActive || !view || !desk) return undefined;
    const scroller = editorScroller(view);
    let frame = 0;
    const sync = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const offset = previewOffsetForLine(topVisibleLine(view, scroller), collectAnchors(desk));
        if (offset !== null) desk.scrollTop = Math.max(0, offset - TOP_MARGIN);
      });
    };
    sync();
    scroller.addEventListener('scroll', sync, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener('scroll', sync);
    };
  }, [deskRef, isActive, content]);
}
