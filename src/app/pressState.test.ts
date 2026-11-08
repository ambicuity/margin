import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindPressState, MIN_PRESS_MS } from './pressState';

function pointer(type: string, x = 0, y = 0): Event {
  return Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }), { pointerType: 'touch' });
}

describe('pressed controls (Liquid Glass responds to the finger)', () => {
  let stop: () => void;
  let button: HTMLButtonElement;
  let icon: HTMLSpanElement;

  beforeEach(() => {
    vi.useFakeTimers();
    button = document.createElement('button');
    icon = document.createElement('span');
    button.append(icon);
    document.body.append(button);
    button.getBoundingClientRect = () => ({ left: 100, top: 20, width: 44, height: 44, right: 144, bottom: 64, x: 100, y: 20, toJSON: () => ({}) });
    stop = bindPressState();
  });

  afterEach(() => {
    stop();
    button.remove();
    vi.useRealTimers();
  });

  it('marks the button under the finger, with where the finger is on it', () => {
    icon.dispatchEvent(pointer('pointerdown', 110, 30));
    expect(button).toHaveAttribute('data-pressed');
    expect(button.style.getPropertyValue('--press-x')).toBe('10px');
    expect(button.style.getPropertyValue('--press-y')).toBe('10px');
  });

  it('keeps a quick tap visible for a moment, then lets go', () => {
    button.dispatchEvent(pointer('pointerdown'));
    button.dispatchEvent(pointer('pointerup'));
    expect(button).toHaveAttribute('data-pressed');
    vi.advanceTimersByTime(MIN_PRESS_MS);
    expect(button).not.toHaveAttribute('data-pressed');
  });

  it('lets go when the touch turns into a scroll', () => {
    button.dispatchEvent(pointer('pointerdown'));
    vi.advanceTimersByTime(MIN_PRESS_MS);
    button.dispatchEvent(pointer('pointercancel'));
    expect(button).not.toHaveAttribute('data-pressed');
  });

  it('ignores presses outside buttons, and disabled buttons', () => {
    document.body.dispatchEvent(pointer('pointerdown'));
    button.disabled = true;
    button.dispatchEvent(pointer('pointerdown'));
    expect(button).not.toHaveAttribute('data-pressed');
  });
});
