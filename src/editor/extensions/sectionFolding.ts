/**
 * Section folding: a heading's section (up to the next heading of the same or
 * a higher level) folds away behind a "⋯ n lines" marker. Each heading has a
 * fold button in the margin, shown on hover and while folded; View ▸ Fold
 * Section / Unfold Section / Fold All / Unfold All work from the keyboard.
 * Only headings fold: paragraphs, quotes and code stay as they are. Folding
 * changes only what is shown; the text, its counts and the preview are whole.
 */
import { codeFolding, foldable, foldedRanges, foldEffect, unfoldEffect } from '@codemirror/language';
import { RangeSetBuilder, type EditorState, type Extension, type Line, type StateEffect } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { t, tn } from '../../i18n';

const HEADING_RE = /^#{1,6}(?:\s|$)/;

interface Section {
  line: Line;
  /** What folds: from the end of the heading line to the end of its section. */
  from: number;
  to: number;
}

/** The section headed by `line`, when it is a heading with something under it. */
function sectionOf(state: EditorState, line: Line): Section | null {
  if (!HEADING_RE.test(line.text)) return null;
  const range = foldable(state, line.from, line.to);
  return range ? { line, from: range.from, to: range.to } : null;
}

/** The section the caret is in: its own heading line, or the nearest heading above whose section reaches it. */
function sectionAt(state: EditorState, pos: number): Section | null {
  for (let n = state.doc.lineAt(pos).number; n >= 1; n--) {
    const section = sectionOf(state, state.doc.line(n));
    if (section && (section.line.from <= pos && pos <= section.line.to || section.to >= pos)) return section;
  }
  return null;
}

const foldedAt = (state: EditorState, from: number): { from: number; to: number } | null => {
  let found: { from: number; to: number } | null = null;
  foldedRanges(state).between(from, from, (a, b) => {
    if (a === from) found = { from: a, to: b };
  });
  return found;
};

function fold(view: EditorView, section: Section): void {
  // The caret moves to the heading: inside the fold it would open it again.
  const head = view.state.selection.main.head;
  const inside = head > section.from && head <= section.to;
  view.dispatch({
    effects: foldEffect.of({ from: section.from, to: section.to }),
    ...(inside ? { selection: { anchor: section.from } } : {}),
  });
}

/** View ▸ Fold Section: folds the section the caret is in. */
export function foldSection(view: EditorView): boolean {
  const section = sectionAt(view.state, view.state.selection.main.head);
  if (!section || foldedAt(view.state, section.from)) return false;
  fold(view, section);
  return true;
}

/** View ▸ Unfold Section: opens the folded section the caret is on. */
export function unfoldSection(view: EditorView): boolean {
  const section = sectionAt(view.state, view.state.selection.main.head);
  const folded = section && foldedAt(view.state, section.from);
  if (!folded) return false;
  view.dispatch({ effects: unfoldEffect.of(folded) });
  return true;
}

/** View ▸ Fold All Sections: every top-level section (sub-sections fold with their parent). */
export function foldAllSections(view: EditorView): boolean {
  const { state } = view;
  const effects: StateEffect<unknown>[] = [];
  let n = 1;
  while (n <= state.doc.lines) {
    const section = sectionOf(state, state.doc.line(n));
    if (!section) {
      n++;
      continue;
    }
    if (!foldedAt(state, section.from)) effects.push(foldEffect.of({ from: section.from, to: section.to }));
    n = state.doc.lineAt(section.to).number + 1;
  }
  if (effects.length === 0) return false;
  const head = state.selection.main.head;
  const covering = sectionAt(state, head);
  view.dispatch({ effects, ...(covering && head > covering.from ? { selection: { anchor: topHeadingEnd(state, head) } } : {}) });
  return true;
}

/** The end of the top-level heading line above `pos`, where the caret can stay visible. */
function topHeadingEnd(state: EditorState, pos: number): number {
  let end = pos;
  for (let n = state.doc.lineAt(pos).number; n >= 1; n--) {
    const section = sectionOf(state, state.doc.line(n));
    if (section && section.to >= pos) end = section.from;
  }
  return end;
}

/** View ▸ Unfold All Sections. */
export function unfoldAllSections(view: EditorView): boolean {
  const effects: StateEffect<unknown>[] = [];
  foldedRanges(view.state).between(0, view.state.doc.length, (from, to) => { effects.push(unfoldEffect.of({ from, to })); });
  if (effects.length === 0) return false;
  view.dispatch({ effects });
  return true;
}

class FoldToggle extends WidgetType {
  constructor(readonly folded: boolean) {
    super();
  }

  eq(other: FoldToggle): boolean {
    return other.folded === this.folded;
  }

  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'cm-fold-anchor';
    const button = document.createElement('span');
    button.className = this.folded ? 'cm-fold-toggle cm-fold-toggle--folded' : 'cm-fold-toggle';
    button.setAttribute('role', 'button');
    button.setAttribute('aria-label', this.folded ? t('Unfold section') : t('Fold section'));
    button.title = button.getAttribute('aria-label')!;
    button.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const line = view.state.doc.lineAt(view.posAtDOM(wrap));
      const section = sectionOf(view.state, line);
      if (!section) return;
      const folded = foldedAt(view.state, section.from);
      if (folded) view.dispatch({ effects: unfoldEffect.of(folded) });
      else fold(view, section);
    });
    wrap.append(button);
    return wrap;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

function toggles(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const { state } = view;
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to;) {
      const line = state.doc.lineAt(pos);
      const section = sectionOf(state, line);
      if (section) {
        builder.add(line.from, line.from, Decoration.widget({ widget: new FoldToggle(!!foldedAt(state, section.from)), side: -1 }));
      }
      pos = line.to + 1;
    }
  }
  return builder.finish();
}

const toggleButtons = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = toggles(view);
    }

    update(update: ViewUpdate): void {
      const foldsChanged = foldedRanges(update.startState) !== foldedRanges(update.state);
      if (update.docChanged || update.viewportChanged || foldsChanged) this.decorations = toggles(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

const theme = EditorView.baseTheme({
  '.cm-fold-anchor': { position: 'relative', display: 'inline-block', width: '0' },
  '.cm-fold-toggle': {
    position: 'absolute',
    right: '0.9em',
    // The anchor has no height: its top is the text's baseline, so hang the button from there.
    bottom: '-0.1em',
    lineHeight: '1',
    width: '1.2em',
    textAlign: 'center',
    cursor: 'pointer',
    color: 'var(--muted, #888)',
    opacity: '0',
    transform: 'rotate(90deg)',
    transition: 'opacity 120ms, transform 120ms',
    userSelect: 'none',
  },
  // Drawn, not written: the glyph must not become part of the line's text.
  '.cm-fold-toggle::before': { content: '"›"' },
  '.cm-line:hover .cm-fold-toggle, .cm-fold-toggle--folded': { opacity: '1' },
  '.cm-fold-toggle--folded': { transform: 'none', color: 'var(--accent, #c60)' },
  // A class of our own on top of CodeMirror's outranks its light/dark marker style (a grey bordered box).
  '&light .cm-foldPlaceholder.cm-section-fold, &dark .cm-foldPlaceholder.cm-section-fold': {
    margin: '0 0.6em',
    padding: '0 0.5em',
    border: 'none',
    borderRadius: '0.6em',
    background: 'var(--chip, rgba(127,127,127,0.15))',
    color: 'var(--muted, #888)',
    fontSize: '0.8em',
    cursor: 'pointer',
  },
});

/** Folding for heading sections: the fold state, the fold buttons and the "⋯ n lines" marker. */
export function sectionFolding(): Extension {
  return [
    codeFolding({
      preparePlaceholder: (state, range) => state.doc.lineAt(range.to).number - state.doc.lineAt(range.from).number,
      placeholderDOM: (_view, onclick, lines: number) => {
        const marker = document.createElement('span');
        marker.className = 'cm-foldPlaceholder cm-section-fold';
        marker.setAttribute('role', 'button');
        marker.title = t('Unfold section');
        marker.textContent = `⋯ ${tn('{n} line', '{n} lines', lines)}`;
        marker.onclick = onclick;
        return marker;
      },
    }),
    toggleButtons,
    theme,
  ];
}
