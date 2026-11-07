/** Focus mode: dim every visible line and sentence fragment outside the caret's sentence or block. */
import { RangeSetBuilder, StateEffect, type Extension } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import type { Text } from '@codemirror/state';
import { sentenceWithin } from '../../lib/text/sentences';
import { hasEffect, settingsChanged } from './refresh';

export type FocusModeSetting = 'off' | 'sentence' | 'paragraph';

/** Dispatch to force a recompute, e.g. when the setting changes without an edit. */
export const setFocusMode = StateEffect.define<FocusModeSetting>();

const dimMark = Decoration.mark({ class: 'cm-dim' });
const dimLine = Decoration.line({ class: 'cm-dim' });

/** A line that is a block on its own: heading, fence, table row, rule. */
const SINGLE_LINE_RE = /^\s*(?:#{1,6}(?:\s|$)|```|~~~|\||([-*_])(?:\s*\1){2,}\s*$)/;
/** A line that starts a new block: the above, or a list item or quote. */
const BLOCK_START_RE = /^\s*(?:[-*+]\s|\d+[.)]\s|>)/;

/** Beyond this a block is lit line by line, so each caret move stays instant. */
export const MAX_BLOCK_CHARS = 50_000;

/** And never more than this many lines either way (a list-less wall of lines). */
const MAX_BLOCK_LINES = 2_000;

const isBlank = (text: string): boolean => text.trim() === '';
const startsBlock = (text: string): boolean => SINGLE_LINE_RE.test(text) || BLOCK_START_RE.test(text);

/**
 * The lines of the Markdown block around line `n`: a paragraph runs over
 * consecutive lines; headings, list items and quotes begin blocks of their own.
 */
export function blockLines(doc: Text, n: number): { first: number; last: number } {
  const text = (k: number): string => doc.line(k).text;
  if (isBlank(text(n)) || SINGLE_LINE_RE.test(text(n))) return { first: n, last: n };
  let first = n;
  const tooFar = (k: number): boolean => Math.abs(k - n) > MAX_BLOCK_LINES;
  while (!startsBlock(text(first)) && first > 1 && !tooFar(first) && !isBlank(text(first - 1)) && !SINGLE_LINE_RE.test(text(first - 1))) first--;
  let last = n;
  while (last < doc.lines && !tooFar(last) && !isBlank(text(last + 1)) && !startsBlock(text(last + 1))) last++;
  return { first, last };
}

/** `[from, to]` (document positions) of the sentence or block around `pos`. */
export function rangeAt(doc: Text, pos: number, mode: 'sentence' | 'paragraph'): [number, number] {
  const line = doc.lineAt(pos);
  const block = blockLines(doc, line.number);
  let from = doc.line(block.first).from;
  let to = doc.line(block.last).to;
  if (to - from > MAX_BLOCK_CHARS) [from, to] = [line.from, line.to];
  if (mode === 'paragraph') return [from, to];
  const sentence = sentenceWithin(doc.sliceString(from, to), pos - from);
  return sentence ? [from + sentence[0], from + sentence[1]] : [from, to];
}

/** What stays lit: the caret's sentence or block, or every one a selection touches. */
function currentRange(view: EditorView, mode: 'sentence' | 'paragraph'): [number, number] {
  const { doc, selection } = view.state;
  const { from, to } = selection.main;
  const start = rangeAt(doc, from, mode);
  if (from === to) return start;
  // The last selected character: a selection ending where a sentence begins doesn't light it.
  const end = rangeAt(doc, to - 1, mode);
  return [Math.min(start[0], end[0]), Math.max(start[1], end[1])];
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
