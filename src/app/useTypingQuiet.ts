// "Recede while writing" (docs/design/principles.md): once the writer types in
// the editor, <html data-typing> is set and quiet chrome (the Commands hint)
// fades; real pointer movement brings it back. Shortcuts and modifier keys
// are not typing. WebKit fires mousemove when text scrolls under a resting
// pointer (typewriter mode does this on every line), so only movement counts.

import { useEffect } from 'react';

const EDITOR_SELECTOR = '.cm-content';

const isTyping = (e: KeyboardEvent): boolean =>
  !e.metaKey && !e.ctrlKey && (e.key.length === 1 || e.key === 'Enter' || e.key === 'Backspace')
  && e.target instanceof Element && e.target.closest(EDITOR_SELECTOR) !== null;

export function useTypingQuiet(): void {
  useEffect(() => {
    const root = document.documentElement;
    const onKey = (e: KeyboardEvent): void => {
      if (isTyping(e)) root.dataset.typing = 'true';
    };
    const onMove = (e: MouseEvent): void => {
      if ((e.movementX ?? 0) !== 0 || (e.movementY ?? 0) !== 0) delete root.dataset.typing;
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousemove', onMove);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousemove', onMove);
      delete root.dataset.typing;
    };
  }, []);
}
