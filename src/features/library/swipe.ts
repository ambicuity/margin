// Swipe left on a file to show a red Trash button, as in Mail and Notes: a
// two-finger trackpad swipe arrives as horizontal wheel events. A short swipe
// opens the button; past it the row resists, and only a long, deliberate swipe
// arms the Trash (a tick on the trackpad, a darker button). Momentum after the
// fingers lift never carries a row into the Trash. Trashed files can be put back.

import { useCallback, useEffect, useRef, useState, type RefObject, type WheelEvent } from 'react';
import { create } from 'zustand';
import { alignmentHaptic } from '../../app/haptics';

/** The red button's width, in px. */
export const ACTION_WIDTH = 76;
/** Swiped past this share of the row, releasing moves the file to the Trash. */
export const FULL_SWIPE = 0.6;
/** No wheel event for this long: the fingers have stopped. */
export const SETTLE_MS = 140;
/** Movement before a gesture picks its axis. */
const AXIS_LOCK_PX = 4;
/** Early movement counts extra, so the button opens with a short swipe. */
const GAIN = 1.4;
/** Past the button the row slides at this rate: the Trash takes a deliberate swipe. */
const RESISTANCE = 0.5;
/** A third of the button showing is enough for it to stay open. */
const OPEN_SHARE = 1 / 3;
/** This many steps in a row each smaller than the last: the fingers lifted, the trackpad is coasting. */
const COASTING_STEPS = 4;

export interface Swipe {
  /** How far the row is slid, ≤ 0. */
  offset: number;
  /** Decided at the start of each gesture: a vertical one is just scrolling. */
  axis: 'x' | 'y' | null;
  /** How far the fingers have moved left, in wheel pixels. */
  travel: number;
  /** Movement before the axis is decided: a gentle swipe starts with 1–2 px steps. */
  pendingX: number;
  pendingY: number;
  /** The last step, to tell the fingers moving from the trackpad coasting. */
  lastDx: number;
  shrinking: number;
  /** Momentum after the fingers lifted: it may open the button, never reach the Trash. */
  coasting: boolean;
}

export const START: Swipe = { offset: 0, axis: null, travel: 0, pendingX: 0, pendingY: 0, lastDx: 0, shrinking: 0, coasting: false };

/** Where the row is for this much finger travel: quick to the button, resisting after it. */
function offsetFor(travel: number, width: number): number {
  const gained = travel * GAIN;
  const slid = gained <= ACTION_WIDTH ? gained : ACTION_WIDTH + (gained - ACTION_WIDTH) * RESISTANCE;
  return slid > 0 ? -Math.min(width, slid) : 0;
}

/** The travel that shows the whole button. */
const BUTTON_TRAVEL = ACTION_WIDTH / GAIN;

/** One wheel event (`dx` > 0: fingers moving left) applied to the swipe. */
export function step(s: Swipe, rawDx: number, dy: number, width: number): Swipe {
  let axis = s.axis;
  let dx = rawDx;
  if (axis === null) {
    // Small steps add up until the direction is clear; then they all count.
    const px = s.pendingX + dx;
    const py = s.pendingY + dy;
    if (Math.abs(px) < AXIS_LOCK_PX && Math.abs(py) < AXIS_LOCK_PX) return { ...s, pendingX: px, pendingY: py };
    axis = Math.abs(px) > Math.abs(py) ? 'x' : 'y';
    if (axis === 'y') return { ...s, axis };
    dx = px;
  }
  if (axis === 'y') return s;
  const shrinking = dx > 0 && dx < s.lastDx ? s.shrinking + 1 : 0;
  const coasting = s.coasting || shrinking >= COASTING_STEPS;
  let travel = Math.max(0, s.travel + dx);
  // Coasting can still open the button, but carries the row no further.
  if (coasting && dx > 0) travel = Math.min(travel, Math.max(s.travel, BUTTON_TRAVEL));
  return { axis, travel, pendingX: 0, pendingY: 0, lastDx: dx, shrinking, coasting, offset: offsetFor(travel, width) };
}

/** Releasing now would move the file to the Trash. */
export const armed = (s: Swipe, width: number): boolean => -s.offset >= width * FULL_SWIPE;

/** Where the row comes to rest when the fingers stop. */
export function settle(s: Swipe, width: number): { offset: number; trash: boolean } {
  if (armed(s, width)) return { offset: -width, trash: true };
  if (-s.offset >= ACTION_WIDTH * OPEN_SHARE) return { offset: -ACTION_WIDTH, trash: false };
  return { offset: 0, trash: false };
}

/** The resting state for a row closed, or open on its button. */
const resting = (open: boolean): Swipe => (open ? { ...START, offset: -ACTION_WIDTH, travel: BUTTON_TRAVEL } : START);

/** Which row is open: opening one closes the others. */
const useOpenRow = create<{ id: string | null }>(() => ({ id: null }));
export const closeSwipedRow = (): void => useOpenRow.setState({ id: null });

export interface SwipeRow {
  offset: number;
  /** Releasing now moves the file to the Trash: the button says so. */
  armed: boolean;
  /** The fingers are on the trackpad: no easing, the row follows them. */
  moving: boolean;
  onWheel(e: WheelEvent<HTMLElement>): void;
  /** Closes an open row; true when it was open (the click shouldn't open the file then). */
  closeIfOpen(): boolean;
}

/** `onTrash` resolves false when the writer cancelled: the row slides back closed. */
export function useSwipeRow(id: string, rowRef: RefObject<HTMLElement>, onTrash: () => Promise<boolean>): SwipeRow {
  const [swipe, setSwipe] = useState<Swipe>(START);
  const [moving, setMoving] = useState(false);
  const live = useRef(swipe);
  live.current = swipe;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openId = useOpenRow((s) => s.id);

  // Another row opened, or the list was told to close: this one closes.
  useEffect(() => {
    if (openId !== id && live.current.offset !== 0 && !timer.current) setSwipe(START);
  }, [openId, id]);

  // A click anywhere else closes an open row.
  useEffect(() => {
    if (swipe.offset === 0 || moving) return undefined;
    const outside = (e: MouseEvent): void => {
      if (!rowRef.current?.parentElement?.contains(e.target as Node)) setSwipe(START);
    };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [swipe.offset, moving, rowRef]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const onWheel = useCallback((e: WheelEvent<HTMLElement>) => {
    const width = rowRef.current?.offsetWidth ?? 300;
    const next = step(live.current, e.deltaX, e.deltaY, width);
    // A tick on the trackpad as the row crosses into (or out of) the Trash zone.
    if (armed(next, width) !== armed(live.current, width)) alignmentHaptic();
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
      setSwipe(rest.trash ? { ...START, offset: rest.offset } : resting(rest.offset !== 0));
      if (rest.offset === 0 && useOpenRow.getState().id === id) closeSwipedRow();
      if (rest.trash) {
        void onTrash().then((done) => {
          if (!done) {
            setSwipe(START);
            closeSwipedRow();
          }
        });
      }
    }, SETTLE_MS);
  }, [id, onTrash, rowRef]);

  const closeIfOpen = useCallback((): boolean => {
    if (live.current.offset === 0) return false;
    setSwipe(START);
    return true;
  }, []);

  const width = rowRef.current?.offsetWidth ?? 300;
  return { offset: swipe.offset, armed: moving && armed(swipe, width), moving, onWheel, closeIfOpen };
}
