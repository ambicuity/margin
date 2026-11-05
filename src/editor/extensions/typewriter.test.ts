import { makeView } from '../testView';
import { typewriter, typewriterScrollTop } from './typewriter';

describe('typewriterScrollTop', () => {
  test('places the line top at 42% of the scroller height', () => {
    const top = typewriterScrollTop({ lineScreenTop: 600, scrollerScreenTop: 100, scrollTop: 100, clientHeight: 1000 });

    expect(top).toBe(180);
  });

  test('never scrolls above zero', () => {
    expect(typewriterScrollTop({ lineScreenTop: 0, scrollerScreenTop: 0, scrollTop: 0, clientHeight: 800 })).toBe(0);
  });
});

/** CodeMirror calls `requestMeasure()` itself on every update; the plugin's request carries a `read`. */
function scrollRequests(spy: ReturnType<typeof vi.spyOn>): number {
  return spy.mock.calls.filter((call) => typeof (call[0] as { read?: unknown } | undefined)?.read === 'function').length;
}

describe('typewriter extension', () => {
  test('requests a scroll measure on selection changes when enabled', () => {
    const view = makeView({ doc: 'a\nb\nc', extensions: typewriter(() => true) });
    const spy = vi.spyOn(view, 'requestMeasure');

    view.dispatch({ selection: { anchor: 2 } });

    expect(scrollRequests(spy)).toBe(1);
  });

  test('stays idle when disabled', () => {
    const view = makeView({ doc: 'a\nb\nc', extensions: typewriter(() => false) });
    const spy = vi.spyOn(view, 'requestMeasure');

    view.dispatch({ selection: { anchor: 2 } });

    expect(scrollRequests(spy)).toBe(0);
  });
});
