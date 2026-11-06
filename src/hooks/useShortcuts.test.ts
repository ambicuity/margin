import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useShortcuts } from './useShortcuts';
import { initialViewState, useView } from '../stores/view';

const press = (init: KeyboardEventInit) => {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  window.dispatchEvent(event);
  return event;
};

describe('useShortcuts (browser mode)', () => {
  let run: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    run = vi.fn();
    useView.setState({ ...initialViewState });
    renderHook(() => useShortcuts(run));
  });
  afterEach(() => vi.restoreAllMocks());

  const pressEscapeAfterEditor = () => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    event.preventDefault(); // as CodeMirror does for a pending, invisible autocomplete
    window.dispatchEvent(event);
  };

  it('Esc leaves distraction free even when the editor claimed it for nothing visible', () => {
    useView.setState({ zen: true });
    pressEscapeAfterEditor();
    expect(run).toHaveBeenCalledWith('toggleDistractionFree');
  });

  it('Esc closes a visible editor popup first and stays in distraction free', () => {
    useView.setState({ zen: true });
    const popup = document.createElement('div');
    popup.className = 'cm-tooltip-autocomplete';
    document.body.appendChild(popup);
    pressEscapeAfterEditor();
    popup.remove();
    expect(run).not.toHaveBeenCalled();
  });

  it('⌘N runs newDoc and ⇧⌘N runs newFolder', () => {
    const e = press({ key: 'n', code: 'KeyN', metaKey: true });
    expect(run).toHaveBeenCalledWith('newDoc');
    expect(e.defaultPrevented).toBe(true);
    press({ key: 'N', code: 'KeyN', metaKey: true, shiftKey: true });
    expect(run).toHaveBeenLastCalledWith('newFolder');
  });

  it('matches by key code so ⌥⌘1 and ⌘= work with macOS dead keys', () => {
    press({ key: '¡', code: 'Digit1', metaKey: true, altKey: true });
    expect(run).toHaveBeenLastCalledWith('heading1');
    press({ key: '=', code: 'Equal', metaKey: true });
    expect(run).toHaveBeenLastCalledWith('biggerText');
    press({ key: 'Tab', code: 'Tab', ctrlKey: true });
    expect(run).toHaveBeenLastCalledWith('nextTab');
    press({ key: 'Tab', code: 'Tab', ctrlKey: true, shiftKey: true });
    expect(run).toHaveBeenLastCalledWith('previousTab');
  });

  it('ignores plain keys and already-handled events', () => {
    press({ key: 'n', code: 'KeyN' });
    const handled = new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', metaKey: true, cancelable: true });
    handled.preventDefault();
    window.dispatchEvent(handled);
    expect(run).not.toHaveBeenCalled();
  });

  it('Escape closes the open popover or context menu without running a command', () => {
    useView.getState().openPop('palette');
    press({ key: 'Escape', code: 'Escape' });
    expect(useView.getState().pop).toBeNull();
    useView.getState().openCtx({ kind: 'file', id: 'a.md', x: 0, y: 0 });
    press({ key: 'Escape', code: 'Escape' });
    expect(useView.getState().ctx).toBeNull();
    expect(run).not.toHaveBeenCalled();
  });
});
