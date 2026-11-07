import { makeView } from '../testView';
import { glideTo, typewriter, typewriterScrollTop } from './typewriter';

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

  test('a click or drag places the caret without scrolling the text', () => {
    const view = makeView({ doc: 'a\nb\nc', extensions: typewriter(() => true) });
    const spy = vi.spyOn(view, 'requestMeasure');

    view.dispatch({ selection: { anchor: 2 }, userEvent: 'select.pointer' });

    expect(scrollRequests(spy)).toBe(0);
  });

  test('the first keystroke after a click brings the line back, smoothly', () => {
    const view = makeView({ doc: 'a\nb\nc', extensions: typewriter(() => true) });
    view.dispatch({ selection: { anchor: 2 }, userEvent: 'select.pointer' });
    const spy = vi.spyOn(view, 'requestMeasure');

    view.dispatch({ changes: { from: 2, insert: 'x' }, userEvent: 'input.type' });

    const request = spy.mock.calls.map((c) => c[0] as { read?: unknown; write?: unknown }).find((r) => typeof r?.read === 'function');
    expect(request).toBeDefined();
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    const scroller = { scrollTop: 0 } as HTMLElement;
    (request!.write as (m: unknown) => void)({ scroller, top: 120, smooth: true });
    // It starts gliding rather than jumping to 120.
    expect(scroller.scrollTop).toBeLessThan(10);
    expect(frames.length).toBe(1);
    vi.unstubAllGlobals();
  });

  test('a glide lands exactly on its target', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    let clock = 0;
    const scroller = { scrollTop: 100 } as HTMLElement;
    glideTo(scroller, 400, () => clock);
    clock = 90;
    frames.shift()!(0);
    expect(scroller.scrollTop).toBeGreaterThan(250);
    expect(scroller.scrollTop).toBeLessThan(400);
    clock = 500;
    frames.shift()!(0);
    expect(scroller.scrollTop).toBe(400);
    expect(frames).toHaveLength(0);
    vi.unstubAllGlobals();
  });
});

