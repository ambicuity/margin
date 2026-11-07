// Swipe left on a file to show a red Trash button, as in Mail and Notes: a
// two-finger trackpad swipe arrives as horizontal wheel events. The row follows
// the fingers and settles when they stop: closed, open on the button, or (swiped
// most of the way) straight to the Trash, which can always be put back.

import { useCallback, useEffect, useRef, useState, type RefObject, type WheelEvent } from 'react';
import { create } from 'zustand';

/** The red button's width, in px. */
export const ACTION_WIDTH = 76;
/** Swiped past this share of the row, the file goes to the Trash at once. */
export const FULL_SWIPE = 0.6;
/** No wheel event for this long: the fingers have stopped. */
export const SETTLE_MS = 140;
/** Movement before a gesture picks its axis. */
const AXIS_LOCK_PX = 4;

export interface Swipe {
  /** How far the row is slid, ≤ 0. */
  offset: number;
  /** Decided at the start of each gesture: a vertical one is just scrolling. */
  axis: 'x' | 'y' | null;
}

/** One wheel event (`dx` > 0: fingers moving left) applied to the swipe. */
export function step(s: Swipe, dx: number, dy: number, width: number): Swipe {
  let axis = s.axis;
  if (axis === null) {
    if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) return s;
    axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
  }
  if (axis === 'y') return { ...s, axis };
  return { axis, offset: Math.max(-width, Math.min(0, s.offset - dx)) };
}

/** Where the row comes to rest when the fingers stop. */
export function settle(s: Swipe, width: number): { offset: number; trash: boolean } {
  if (s.offset <= -width * FULL_SWIPE) return { offset: -width, trash: true };
  if (s.offset <= -ACTION_WIDTH / 2) return { offset: -ACTION_WIDTH, trash: false };
  return { offset: 0, trash: false };
}

/** Which row is open: opening one closes the others. */
const useOpenRow = create<{ id: string | null }>(() => ({ id: null }));
export const closeSwipedRow = (): void => useOpenRow.setState({ id: null });

export interface SwipeRow {
  offset: number;
  /** The fingers are on the trackpad: no easing, the row follows them. */
  moving: boolean;
  onWheel(e: WheelEvent<HTMLElement>): void;
  /** Closes an open row; true when it was open (the click shouldn't open the file then). */
  closeIfOpen(): boolean;
}

export function useSwipeRow(id: string, rowRef: RefObject<HTMLElement>, onTrash: () => void): SwipeRow {
  const [swipe, setSwipe] = useState<Swipe>({ offset: 0, axis: null });
  const [moving, setMoving] = useState(false);
  const live = useRef(swipe);
  live.current = swipe;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openId = useOpenRow((s) => s.id);

  // Another row opened, or the list was told to close: this one closes.
  useEffect(() => {
    if (openId !== id && live.current.offset !== 0 && !timer.current) setSwipe({ offset: 0, axis: null });
  }, [openId, id]);

  // A click anywhere else closes an open row.
  useEffect(() => {
    if (swipe.offset === 0 || moving) return undefined;
    const outside = (e: MouseEvent): void => {
      if (!rowRef.current?.parentElement?.contains(e.target as Node)) setSwipe({ offset: 0, axis: null });
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [swipe.offset, moving, rowRef]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const onWheel = useCallback((e: WheelEvent<HTMLElement>) => {
    const width = rowRef.current?.offsetWidth ?? 300;
    const next = step(live.current, e.deltaX, e.deltaY, width);
    if (next.axis === 'x') {
      setMoving(true);
      if (useOpenRow.getState().id !== id) useOpenRow.setState({ id });
    }
    setSwipe(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      setMoving(false);
      const rest = settle(live.current, width);
      setSwipe({ offset: rest.offset, axis: null });
      if (rest.offset === 0 && useOpenRow.getState().id === id) closeSwipedRow();
      if (rest.trash) onTrash();
    }, SETTLE_MS);
  }, [id, onTrash, rowRef]);

  const closeIfOpen = useCallback((): boolean => {
    if (live.current.offset === 0) return false;
    setSwipe({ offset: 0, axis: null });
    return true;
  }, []);

  return { offset: swipe.offset, moving, onWheel, closeIfOpen };
}
