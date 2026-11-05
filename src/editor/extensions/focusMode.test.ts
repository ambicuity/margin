import { makeView, textsWithClass } from '../testView';
import { focusMode, setFocusMode } from './focusMode';

type Mode = 'off' | 'sentence' | 'paragraph';

describe('focusMode', () => {
  test('dims everything outside the current sentence', () => {
    const view = makeView({ doc: 'One. Two. Three.', anchor: 6, extensions: focusMode(() => 'sentence') });

    expect(textsWithClass(view, 'cm-dim').join('|')).toBe('One. | Three.');
    expect(view.contentDOM.textContent).toContain('Two.');
  });

  test('dims other lines in paragraph mode using line decorations', () => {
    const view = makeView({ doc: 'a\nb\nc', anchor: 2, extensions: focusMode(() => 'paragraph') });

    const lines = Array.from(view.contentDOM.querySelectorAll('.cm-line'));
    expect(lines.map((line) => line.classList.contains('cm-dim'))).toEqual([true, false, true]);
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
});
