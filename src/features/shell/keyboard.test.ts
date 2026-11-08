import { afterEach, describe, expect, it } from 'vitest';
import { bindKeyboard, keyboardInset, useKeyboard } from './keyboard';

/** A window whose visual viewport can be resized, like iOS when the keyboard opens. */
function fakeWindow(innerHeight: number) {
  const listeners: Record<string, (() => void)[]> = {};
  const vv = {
    height: innerHeight, offsetTop: 0,
    addEventListener: (type: string, fn: () => void) => { (listeners[type] ??= []).push(fn); },
    removeEventListener: (type: string, fn: () => void) => { listeners[type] = (listeners[type] ?? []).filter((f) => f !== fn); },
  };
  const scrolls: number[] = [];
  const win = {
    innerHeight, visualViewport: vv, scrollY: 0, document,
    scrollTo: (_x: number, y: number) => { scrolls.push(y); },
  } as unknown as Window;
  const resize = (height: number, scrollY = 0) => {
    vv.height = height;
    (win as { scrollY: number }).scrollY = scrollY;
    listeners.resize?.forEach((f) => f());
  };
  return { win, resize, scrolls, listeners };
}

describe('the on-screen keyboard', () => {
  afterEach(() => {
    useKeyboard.setState({ open: false, inset: 0 });
    document.documentElement.removeAttribute('data-keyboard');
    document.documentElement.style.removeProperty('--keyboard-inset');
  });

  it('measures the covered height from the visual viewport', () => {
    expect(keyboardInset(852, 852, 0)).toBe(0);
    expect(keyboardInset(852, 516, 0)).toBe(336);
    expect(keyboardInset(852, 900, 0)).toBe(0);
  });

  it('opening and closing the keyboard makes room and gives it back', () => {
    const { win, resize } = fakeWindow(852);
    const stop = bindKeyboard(win);
    resize(516);
    expect(useKeyboard.getState()).toEqual({ open: true, inset: 336 });
    expect(document.documentElement.style.getPropertyValue('--keyboard-inset')).toBe('336px');
    expect(document.documentElement.hasAttribute('data-keyboard')).toBe(true);
    resize(852);
    expect(useKeyboard.getState().open).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--keyboard-inset')).toBe('0px');
    stop();
  });

  it('a small change (the browser’s own bars) is not a keyboard', () => {
    const { win, resize } = fakeWindow(852);
    const stop = bindKeyboard(win);
    resize(800);
    expect(useKeyboard.getState().open).toBe(false);
    stop();
  });

  it('undoes iOS scrolling the whole page to the caret', () => {
    const { win, resize, scrolls } = fakeWindow(852);
    const stop = bindKeyboard(win);
    resize(516, 120);
    expect(scrolls).toContain(0);
    stop();
  });

  it('stops listening when unbound', () => {
    const { win, listeners } = fakeWindow(852);
    const stop = bindKeyboard(win);
    stop();
    expect(listeners.resize).toEqual([]);
  });
});
