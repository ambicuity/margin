// Modal dialogs take keyboard focus while open and return it on close. Besides
// being the expected keyboard behaviour, this stops macOS from drawing the
// editor's cursor and spelling marks (system overlays tied to the focused text
// field) on top of the dialog.

import { useEffect, type RefObject } from 'react';

export function useDialogFocus(ref: RefObject<HTMLElement | null>, isOpen = true): void {
  useEffect(() => {
    if (!isOpen) return undefined;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    ref.current?.focus();
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, [ref, isOpen]);
}
