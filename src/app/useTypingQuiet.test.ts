import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useTypingQuiet } from './useTypingQuiet';

function editor(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'cm-content';
  el.tabIndex = 0;
  document.body.append(el);
  return el;
}

/** jsdom has no movementX/Y, so they are defined on the event by hand. */
function move(x: number, y: number): void {
  const e = new MouseEvent('mousemove');
  Object.defineProperties(e, { movementX: { value: x }, movementY: { value: y } });
  window.dispatchEvent(e);
}

const key = (target: EventTarget, init: KeyboardEventInit) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }));

describe('useTypingQuiet', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    delete document.documentElement.dataset.typing;
  });

  it('marks the page as typing when text is typed in the editor, until the pointer moves', () => {
    const { unmount } = renderHook(() => useTypingQuiet());
    key(editor(), { key: 'a' });
    expect(document.documentElement.dataset.typing).toBe('true');
    // Text scrolling under a resting pointer (typewriter mode) is not movement.
    move(0, 0);
    expect(document.documentElement.dataset.typing).toBe('true');
    move(3, 0);
    expect(document.documentElement.dataset.typing).toBeUndefined();
    unmount();
  });

  it('ignores shortcuts, modifier keys and typing outside the editor', () => {
    const { unmount } = renderHook(() => useTypingQuiet());
    const cm = editor();
    key(cm, { key: 'b', metaKey: true });
    key(cm, { key: 'Shift' });
    key(document.body, { key: 'a' });
    expect(document.documentElement.dataset.typing).toBeUndefined();
    unmount();
  });
});
