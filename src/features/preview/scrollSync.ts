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

/** Index of the last block starting at or before `line` (blocks are in source order). */
export function lastBlockAtOrBefore(lines: readonly number[], line: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid]! <= line) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/**
 * Anchors around `line` only: the block at or before it and the one after.
 * Line numbers come from attributes (no layout), so a 100,000-word preview
 * costs two layout reads per sync, not one per block.
 */
function anchorsAround(desk: HTMLElement, line: number): LineAnchor[] {
  const blocks = desk.querySelectorAll<HTMLElement>('[data-line]');
  const lines = Array.from(blocks, (el) => Number(el.dataset.line));
  const at = lastBlockAtOrBefore(lines, line);
  const origin = desk.getBoundingClientRect().top - desk.scrollTop;
  return [at, at + 1]
    .filter((i) => i >= 0 && i < blocks.length && Number.isFinite(lines[i]))
    .map((i) => ({ line: lines[i]!, top: blocks[i]!.getBoundingClientRect().top - origin }));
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

/**
 * Where the preview scrolls to: its top when the editor is at its top, its end
 * when the editor is at its end (the margins above and below differ, so the
 * matched block alone leaves them out of step there), else the matched block.
 */
export function deskScrollFor(p: { editorTop: number; editorMax: number; matched: number | null; deskMax: number }): number | null {
  if (p.editorTop <= 1) return 0;
  if (p.editorMax > 0 && p.editorTop >= p.editorMax - 1) return p.deskMax;
  return p.matched;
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
        const line = topVisibleLine(view, scroller);
        const offset = previewOffsetForLine(line, anchorsAround(desk, line));
        const top = deskScrollFor({
          editorTop: scroller.scrollTop,
          editorMax: scroller.scrollHeight - scroller.clientHeight,
          matched: offset === null ? null : Math.max(0, offset - TOP_MARGIN),
          deskMax: desk.scrollHeight - desk.clientHeight,
        });
        if (top !== null) desk.scrollTop = top;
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
