import { makeView } from '../testView';
import { nativeFormatting } from './nativeFormatting';

describe('nativeFormatting', () => {
  test('a native Bold request becomes a Markdown toggle', () => {
    const view = makeView({ doc: 'make it bold', anchor: 8, head: 12, extensions: nativeFormatting() });
    const event = new InputEvent('beforeinput', { inputType: 'formatBold', cancelable: true, bubbles: true });
    view.contentDOM.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(view.state.doc.toString()).toBe('make it **bold**');
  });

  test('underline is ignored rather than inserting markup', () => {
    const view = makeView({ doc: 'plain', anchor: 0, head: 5, extensions: nativeFormatting() });
    const event = new InputEvent('beforeinput', { inputType: 'formatUnderline', cancelable: true, bubbles: true });
    view.contentDOM.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(view.state.doc.toString()).toBe('plain');
  });
});
