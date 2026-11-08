/**
 * The on-screen keyboard (iPhone, iPad without a hardware keyboard). iOS
 * covers the bottom of the page with it rather than resizing the window, so
 * the phone layout reads its height from the visual viewport and makes room:
 * `--keyboard-inset` on <html> is the covered height, and `useKeyboard()`
 * tells components whether it is up (the markup bar replaces the toolbar).
 */
import { EditorView } from '@codemirror/view';
import { create } from 'zustand';
import { getEditorHandle } from '../document/editorRef';

/** Less than this is the browser's own chrome changing, not a keyboard. */
export const KEYBOARD_MIN_HEIGHT = 120;

interface KeyboardState {
  open: boolean;
  /** Covered height in CSS pixels. */
  inset: number;
}

export const useKeyboard = create<KeyboardState>()(() => ({ open: false, inset: 0 }));

/** How much of the layout viewport the keyboard covers. */
export function keyboardInset(innerHeight: number, viewportHeight: number, viewportTop: number): number {
  return Math.max(0, Math.round(innerHeight - viewportHeight - viewportTop));
}

/** Keeps the caret above the keyboard once it has opened. */
function revealCaret(): void {
  const view = getEditorHandle()?.view;
  if (!view || !view.hasFocus) return;
  view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: 'nearest', yMargin: 48 }) });
}

/** Follows the keyboard until the returned function is called. */
export function bindKeyboard(win: Window = window): () => void {
  const vv = win.visualViewport;
  if (!vv) return () => undefined;
  const root = win.document.documentElement;
  const update = (): void => {
    const inset = keyboardInset(win.innerHeight, vv.height, vv.offsetTop);
    const open = inset >= KEYBOARD_MIN_HEIGHT;
    const was = useKeyboard.getState().open;
    useKeyboard.setState({ open, inset: open ? inset : 0 });
    root.style.setProperty('--keyboard-inset', `${open ? inset : 0}px`);
    root.toggleAttribute('data-keyboard', open);
    // iOS scrolls the whole page to show the caret; the layout already makes room.
    if (win.scrollY !== 0) win.scrollTo(0, 0);
    if (open && !was) requestAnimationFrame(revealCaret);
  };
  vv.addEventListener('resize', update);
  vv.addEventListener('scroll', update);
  update();
  return () => {
    vv.removeEventListener('resize', update);
    vv.removeEventListener('scroll', update);
  };
}
