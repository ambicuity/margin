import { makeView } from '../testView';
import { dropTarget, setDropTarget } from './dropTarget';

const linesWith = (cls: string): string[] =>
  [...document.querySelectorAll(`.${cls}`)].map((el) => el.textContent ?? '');

describe('dropTarget', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  test('marks the line the embed will be inserted before', () => {
    const view = makeView({ doc: 'One.\nTwo.\nThree.', extensions: dropTarget() });
    view.dispatch({ effects: setDropTarget.of(5) });
    expect(linesWith('cm-drop-before')).toEqual(['Two.']);
    view.dispatch({ effects: setDropTarget.of(null) });
    expect(linesWith('cm-drop-before')).toEqual([]);
  });

  test('at the end of the document, marks the bottom of the last line', () => {
    const view = makeView({ doc: 'One.\nTwo.', extensions: dropTarget() });
    view.dispatch({ effects: setDropTarget.of(9) });
    expect(linesWith('cm-drop-before')).toEqual([]);
    expect(linesWith('cm-drop-after')).toEqual(['Two.']);
  });

  test('the indicator clears when the text changes', () => {
    const view = makeView({ doc: 'One.\nTwo.', extensions: dropTarget() });
    view.dispatch({ effects: setDropTarget.of(5) });
    view.dispatch({ changes: { from: 0, insert: 'x' } });
    expect(linesWith('cm-drop-before')).toEqual([]);
  });
});
