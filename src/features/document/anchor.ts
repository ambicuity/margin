import type { RefObject } from 'react';
import type { AnchorRect } from '../shared/Popover';

/** Viewport rect of `ref` for anchoring a shared Popover; undefined when unmounted. */
export function anchorOf(ref: RefObject<HTMLElement | null>): AnchorRect | undefined {
  const el = ref.current;
  if (!el) return undefined;
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, bottom: r.bottom, right: r.right };
}
