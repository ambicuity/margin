/**
 * Long-press on a touch screen opens the same context menu a right-click does
 * (Apple HIG: context menus on touch and hold). One listener for the whole
 * app: a held touch fires `contextmenu` on what's under the finger, so every
 * component's onContextMenu works unchanged. Editable text is left alone —
 * there iOS's own selection and text menu belong (including Scan Text).
 */
import { selectionHaptic } from './haptics';

/** Hold this long (ms) — iOS's own long-press duration. */
export const LONG_PRESS_MS = 500;
/** Moving the finger further than this (px) is a scroll or swipe, not a hold. */
export const LONG_PRESS_SLOP = 10;

const isEditable = (el: Element | null): boolean => !!el?.closest('input, textarea, [contenteditable="true"], .cm-content');

export function bindLongPress(root: Document = document): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let start: { x: number; y: number; target: Element } | null = null;
  let swallowClick = false;

  const cancel = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    start = null;
  };

  const onDown = (e: PointerEvent): void => {
    // A new touch: the hold's click, if iOS was going to send one, has come and gone. (Often it
    // sends none — then a flag left set would eat the next tap on anything.)
    swallowClick = false;
    if (e.pointerType !== 'touch' || !(e.target instanceof Element) || isEditable(e.target)) return;
    cancel();
    start = { x: e.clientX, y: e.clientY, target: e.target };
    timer = setTimeout(() => {
      if (!start) return;
      const { x, y, target } = start;
      cancel();
      const opened = !target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
      // A handler took it (called preventDefault): the menu is open, and lifting the finger mustn't also "click".
      if (opened) {
        swallowClick = true;
        selectionHaptic();
      }
    }, LONG_PRESS_MS);
  };

  const onMove = (e: PointerEvent): void => {
    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > LONG_PRESS_SLOP) cancel();
  };

  const onClick = (e: MouseEvent): void => {
    if (!swallowClick) return;
    swallowClick = false;
    e.preventDefault();
    e.stopPropagation();
  };

  root.addEventListener('pointerdown', onDown, true);
  root.addEventListener('pointermove', onMove, true);
  root.addEventListener('pointerup', cancel, true);
  root.addEventListener('pointercancel', cancel, true);
  root.addEventListener('click', onClick, true);
  return () => {
    cancel();
    root.removeEventListener('pointerdown', onDown, true);
    root.removeEventListener('pointermove', onMove, true);
    root.removeEventListener('pointerup', cancel, true);
    root.removeEventListener('pointercancel', cancel, true);
    root.removeEventListener('click', onClick, true);
  };
}
