/**
 * Authorship marks. Pasted (or dropped) text is Reference, typing is Human,
 * and commands can re-mark a selection. Hidden authors fade out via classes on
 * the editor wrapper (see theme.ts); hiding Human needs explicit marks on the
 * unmarked text, which are drawn for the visible ranges only.
 */
import { invertedEffects } from '@codemirror/commands';
import { StateEffect, StateField, type EditorState, type Extension, type Range, type Transaction } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { normalizeSpans, type AuthorSpan, type MarkedAuthor } from '../../lib/authors/spans';
import type { Author } from '../../stores/settingsSchema';
import { hasEffect, settingsChanged } from './refresh';

/** Replaces every mark, e.g. after a document's saved authorship is loaded. */
export const setAuthors = StateEffect.define<AuthorSpan[]>();
/** Marks a range as written by `author` ('human' clears marks there). */
export const markAuthor = StateEffect.define<{ from: number; to: number; author: Author }>();

interface AuthorsInRange {
  from: number;
  to: number;
  spans: AuthorSpan[];
}

/** Puts back the marks a range had: undo/redo of deletions and re-marks (roadmap #7). */
const restoreAuthors = StateEffect.define<AuthorsInRange>({
  map: (value, mapping) => ({
    from: mapping.mapPos(value.from, 1),
    to: mapping.mapPos(value.to, -1),
    spans: value.spans
      .map((s) => ({ ...s, from: mapping.mapPos(s.from, 1), to: mapping.mapPos(s.to, -1) }))
      .filter((s) => s.to > s.from),
  }),
});

const MARKS: Record<MarkedAuthor, Decoration> = {
  ai: Decoration.mark({ class: 'cm-author-ai', author: 'ai' }),
  reference: Decoration.mark({ class: 'cm-author-reference', author: 'reference' }),
};
const HUMAN = Decoration.mark({ class: 'cm-author-human' });

const toSet = (spans: readonly AuthorSpan[]): DecorationSet =>
  Decoration.set(spans.map((s) => MARKS[s.author].range(s.from, s.to)), true);

function spansIn(set: DecorationSet): AuthorSpan[] {
  const out: AuthorSpan[] = [];
  set.between(0, Number.MAX_SAFE_INTEGER, (from, to, value) => {
    out.push({ from, to, author: value.spec.author as MarkedAuthor });
  });
  return out;
}

/** Marks `[from, to)` as `author`, splitting any marks that overlap it. */
function mark(set: DecorationSet, from: number, to: number, author: Author, length: number): DecorationSet {
  if (to <= from) return set;
  const kept = spansIn(set).flatMap((s) => {
    if (s.to <= from || s.from >= to) return [s];
    return [{ ...s, to: from }, { ...s, from: to }].filter((p) => p.to > p.from);
  });
  const added = author === 'human' ? [] : [{ from, to, author }];
  return toSet(normalizeSpans([...kept, ...added], length));
}

/** Who wrote inserted text: pasted or dropped is Reference, the assistant's (`input.ai`) is AI, typed is Human. */
function authorOfInsert(tr: Transaction): Author {
  if (tr.isUserEvent('input.ai')) return 'ai';
  return tr.isUserEvent('input.paste') || tr.isUserEvent('input.drop') ? 'reference' : 'human';
}

/** The marked spans of `set` clipped to `[from, to)`. */
function spansWithin(set: DecorationSet, from: number, to: number): AuthorSpan[] {
  return spansIn(set)
    .map((s) => ({ ...s, from: Math.max(s.from, from), to: Math.min(s.to, to) }))
    .filter((s) => s.to > s.from);
}

function restore(set: DecorationSet, value: AuthorsInRange, length: number): DecorationSet {
  const cleared = mark(set, value.from, value.to, 'human', length);
  return value.spans.reduce((acc, s) => mark(acc, s.from, s.to, s.author, length), cleared);
}

const field = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(set, tr) {
    // Normalising after every change re-joins a mark that an undone edit had split.
    let next = tr.docChanged ? toSet(normalizeSpans(spansIn(set.map(tr.changes)), tr.newDoc.length)) : set;
    const length = tr.newDoc.length;
    if (tr.docChanged && tr.isUserEvent('input')) {
      const author = authorOfInsert(tr);
      tr.changes.iterChangedRanges((_fa, _ta, fromB, toB) => {
        next = mark(next, fromB, toB, author, length);
      });
    }
    for (const effect of tr.effects) {
      if (effect.is(setAuthors)) next = toSet(normalizeSpans(effect.value, length));
      if (effect.is(markAuthor)) next = mark(next, effect.value.from, effect.value.to, effect.value.author, length);
      if (effect.is(restoreAuthors)) next = restore(next, effect.value, length);
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/**
 * What undo needs to put authorship back: for each deleted range, the marks it
 * had; for each re-mark, the marks the range had before. Positions are in the
 * transaction's start document, which is what an undo restores.
 */
const authorshipHistory = invertedEffects.of((tr) => {
  const before = tr.startState.field(field, false);
  if (!before) return [];
  const out: StateEffect<AuthorsInRange>[] = [];
  tr.changes.iterChangedRanges((fromA, toA) => {
    // Recorded even when the range had no marks: undo must clear the mark that
    // mapping would otherwise carry onto the restored text (paste over a selection).
    if (toA > fromA) out.push(restoreAuthors.of({ from: fromA, to: toA, spans: spansWithin(before, fromA, toA) }));
  });
  for (const effect of tr.effects) {
    if (effect.is(markAuthor) || effect.is(restoreAuthors)) {
      const { from, to } = effect.value;
      out.push(restoreAuthors.of({ from, to, spans: spansWithin(before, from, to) }));
    }
  }
  return out;
});

/** The document's AI and Reference spans, in order. */
export function authorSpans(state: EditorState): AuthorSpan[] {
  return spansIn(state.field(field, false) ?? Decoration.none);
}

/** True when a transaction changed the marks (so they need saving). */
export function authorsChanged(update: ViewUpdate): boolean {
  return update.startState.field(field, false) !== update.state.field(field, false);
}

function humanGaps(view: EditorView): DecorationSet {
  const spans = authorSpans(view.state);
  const ranges: Range<Decoration>[] = [];
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    for (const s of spans) {
      if (s.to <= pos || s.from >= to) continue;
      if (s.from > pos) ranges.push(HUMAN.range(pos, s.from));
      pos = Math.max(pos, s.to);
    }
    if (pos < to) ranges.push(HUMAN.range(pos, to));
  }
  return Decoration.set(ranges, true);
}

function hideHumanPlugin(hidden: () => readonly Author[]): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = hidden().includes('human') ? humanGaps(view) : Decoration.none;
      }
      update(update: ViewUpdate): void {
        if (!hidden().includes('human')) {
          this.decorations = Decoration.none;
          return;
        }
        if (update.docChanged || update.viewportChanged || authorsChanged(update) || hasEffect(update, settingsChanged)) {
          this.decorations = humanGaps(update.view);
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}

/** Authorship marks plus fading for the authors in `hidden()`. */
export function authorship(hidden: () => readonly Author[]): Extension {
  return [field, authorshipHistory, hideHumanPlugin(hidden)];
}
