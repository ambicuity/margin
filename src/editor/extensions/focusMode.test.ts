import { makeView, textsWithClass } from '../testView';
import { focusMode, setFocusMode } from './focusMode';

type Mode = 'off' | 'sentence' | 'paragraph';

const dimmedLines = (view: ReturnType<typeof makeView>): boolean[] =>
  Array.from(view.contentDOM.querySelectorAll('.cm-line')).map((line) => line.classList.contains('cm-dim'));

/** The text left undimmed, line by line. */
function lit(view: ReturnType<typeof makeView>): string[] {
  return Array.from(view.contentDOM.querySelectorAll('.cm-line'))
    .filter((line) => !line.classList.contains('cm-dim'))
    .map((line) => {
      const clone = line.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.cm-dim').forEach((d) => d.remove());
      return clone.textContent!.trim();
    })
    .filter(Boolean);
}

const HARD_BREAKS = 'Before.\n\nA paragraph with a break\ncontinues here. And a new sentence\nruns over the break.\n\nAfter.';

describe('focusMode', () => {
  test('dims everything outside the current sentence', () => {
    const view = makeView({ doc: 'One. Two. Three.', anchor: 6, extensions: focusMode(() => 'sentence') });

    expect(textsWithClass(view, 'cm-dim').join('|')).toBe('One. | Three.');
    expect(view.contentDOM.textContent).toContain('Two.');
  });

  test('dims other lines in paragraph mode using line decorations', () => {
    const view = makeView({ doc: 'a\n\nb\n\nc', anchor: 3, extensions: focusMode(() => 'paragraph') });

    expect(dimmedLines(view)).toEqual([true, true, false, true, true]);
  });

  test('adds nothing when off', () => {
    const view = makeView({ doc: 'One. Two.', anchor: 6, extensions: focusMode(() => 'off') });

    expect(textsWithClass(view, 'cm-dim')).toEqual([]);
  });

  test('recomputes when the selection moves and when setFocusMode is dispatched', () => {
    let mode: Mode = 'off';
    const view = makeView({ doc: 'One. Two.', anchor: 6, extensions: focusMode(() => mode) });
    expect(textsWithClass(view, 'cm-dim')).toEqual([]);

    mode = 'sentence';
    view.dispatch({ effects: setFocusMode.of(mode) });
    expect(textsWithClass(view, 'cm-dim')).toEqual(['One. ']);

    view.dispatch({ selection: { anchor: 1 } });
    expect(textsWithClass(view, 'cm-dim')).toEqual([' Two.']);
  });

  test('a paragraph with line breaks is lit as a whole', () => {
    const view = makeView({ doc: HARD_BREAKS, anchor: HARD_BREAKS.indexOf('continues'), extensions: focusMode(() => 'paragraph') });

    expect(lit(view)).toEqual(['A paragraph with a break', 'continues here. And a new sentence', 'runs over the break.']);
  });

  test('a sentence that runs over a line break is lit on both lines', () => {
    const view = makeView({ doc: HARD_BREAKS, anchor: HARD_BREAKS.indexOf('new sentence'), extensions: focusMode(() => 'sentence') });

    expect(lit(view)).toEqual(['And a new sentence', 'runs over the break.']);
  });

  test('headings, list items and quotes are blocks of their own', () => {
    const doc = '# Title\nText under it.\n- One item\n- Two item\n  more of two\n> A quote';
    const at = (s: string) => makeView({ doc, anchor: doc.indexOf(s), extensions: focusMode(() => 'paragraph') });

    expect(lit(at('Title'))).toEqual(['# Title']);
    expect(lit(at('Text under'))).toEqual(['Text under it.']);
    expect(lit(at('Two item'))).toEqual(['- Two item', 'more of two']);
    expect(lit(at('A quote'))).toEqual(['> A quote']);
  });

  test('a selection keeps every sentence it touches lit', () => {
    const doc = 'One. Two. Three. Four.';
    const view = makeView({ doc, extensions: focusMode(() => 'sentence') });
    view.dispatch({ selection: { anchor: doc.indexOf('Two'), head: doc.indexOf('hree') } });

    expect(lit(view)).toEqual(['Two. Three.']);
    view.dispatch({ selection: { anchor: doc.indexOf('Two'), head: doc.indexOf('Three') } });
    expect(lit(view)).toEqual(['Two.']);
  });
});

