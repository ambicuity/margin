import { makeView } from '../testView';
import { clickBelowText, placeCaretFromClick } from './clickBelowText';

describe('clickBelowText', () => {
  test('a click in the empty space around the text focuses the editor with the caret at the end', () => {
    const view = makeView({ doc: 'short note', extensions: clickBelowText() });
    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: 10, clientY: 900 });
    view.scrollDOM.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(view.hasFocus).toBe(true);
    expect(view.state.selection.main.head).toBe('short note'.length);
  });

  test('clicks on the text itself are left to CodeMirror', () => {
    const view = makeView({ doc: 'short note', anchor: 2 });
    const event = new MouseEvent('mousedown', { cancelable: true, button: 0 });
    Object.defineProperty(event, 'target', { value: view.contentDOM.querySelector('.cm-line') });
    placeCaretFromClick(view, event);
    expect(event.defaultPrevented).toBe(false);
    expect(view.state.selection.main.head).toBe(2);
  });

  test('secondary clicks (context menu) do not move the caret', () => {
    const view = makeView({ doc: 'short note', anchor: 2 });
    const event = new MouseEvent('mousedown', { cancelable: true, button: 2 });
    Object.defineProperty(event, 'target', { value: view.scrollDOM });
    placeCaretFromClick(view, event);
    expect(view.state.selection.main.head).toBe(2);
  });
});
