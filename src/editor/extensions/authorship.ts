/**
 * Authorship marks. Pasted (or dropped) text is Reference, typing is Human,
 * and commands can re-mark a selection. Hidden authors fade out via classes on
 * the editor wrapper (see theme.ts); hiding Human needs explicit marks on the
 * unmarked text, which are drawn for the visible ranges only.
 */
import { StateEffect, StateField, type EditorState, type Extension, type Range, type Transaction } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { normalizeSpans, type AuthorSpan, type MarkedAuthor } from '../../lib/authors/spans';
import type { Author } from '../../stores/settingsSchema';
import { hasEffect, settingsChanged } from './refresh';

/** Replaces every mark, e.g. after a document's saved authorship is loaded. */
export const setAuthors = StateEffect.define<AuthorSpan[]>();
/** Marks a range as written by `author` ('human' clears marks there). */
export const markAuthor = StateEffect.define<{ from: number; to: number; author: Author }>();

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

function authorOfInsert(tr: Transaction): Author {
  return tr.isUserEvent('input.paste') || tr.isUserEvent('input.drop') ? 'reference' : 'human';
}

const field = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(set, tr) {
    let next = set.map(tr.changes);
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
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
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
  return [field, hideHumanPlugin(hidden)];
}
