import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindLongPress, LONG_PRESS_MS } from './longPress';

/** A pointer event as a touch screen sends it (jsdom has no PointerEvent constructor). */
function pointer(type: string, x: number, y: number, pointerType = 'touch'): Event {
  return Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }), { pointerType });
}

describe('long-press opens the context menu on a touch screen', () => {
  let stop: () => void;
  let row: HTMLDivElement;
  const menus: { x: number; y: number }[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    menus.length = 0;
    row = document.createElement('div');
    row.addEventListener('contextmenu', (e) => { e.preventDefault(); menus.push({ x: e.clientX, y: e.clientY }); });
    document.body.append(row);
    stop = bindLongPress();
  });

  afterEach(() => {
    stop();
    row.remove();
    vi.useRealTimers();
  });

  it('a held finger opens the menu where it is, and lifting it doesn’t also click', () => {
    const clicks = vi.fn();
    row.addEventListener('click', clicks);
    row.dispatchEvent(pointer('pointerdown', 40, 60));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(menus).toEqual([{ x: 40, y: 60 }]);
    row.dispatchEvent(pointer('pointerup', 40, 60));
    row.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(clicks).not.toHaveBeenCalled();
    row.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(clicks).toHaveBeenCalledTimes(1);
  });

  it('when iOS sends no click after the hold, the next tap still works', () => {
    const button = document.createElement('button');
    const taps = vi.fn();
    button.addEventListener('click', taps);
    document.body.append(button);
    row.dispatchEvent(pointer('pointerdown', 40, 60));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    row.dispatchEvent(pointer('pointerup', 40, 60));
    // No click for the hold (iOS doesn't send one). Later, a tap on a button:
    button.dispatchEvent(pointer('pointerdown', 5, 5));
    button.dispatchEvent(pointer('pointerup', 5, 5));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(taps).toHaveBeenCalledTimes(1);
    button.remove();
  });

  it('a tap, a scroll or a mouse is not a long-press', () => {
    row.dispatchEvent(pointer('pointerdown', 40, 60));
    vi.advanceTimersByTime(LONG_PRESS_MS / 2);
    row.dispatchEvent(pointer('pointerup', 40, 60));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    row.dispatchEvent(pointer('pointerdown', 40, 60));
    row.dispatchEvent(pointer('pointermove', 40, 90));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    row.dispatchEvent(pointer('pointerdown', 40, 60, 'mouse'));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(menus).toEqual([]);
  });

  it('leaves editable text to iOS’s own selection menu', () => {
    const text = document.createElement('div');
    text.className = 'cm-content';
    text.addEventListener('contextmenu', () => menus.push({ x: -1, y: -1 }));
    document.body.append(text);
    text.dispatchEvent(pointer('pointerdown', 10, 10));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(menus).toEqual([]);
    text.remove();
  });
});
