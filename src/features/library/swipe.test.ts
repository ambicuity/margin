import { describe, expect, it } from 'vitest';
import { ACTION_WIDTH, armed, settle, START, step, type Swipe } from './swipe';

const WIDTH = 300;
const swipe = (moves: [number, number][], from: Swipe = START): Swipe => moves.reduce((s, [dx, dy]) => step(s, dx, dy, WIDTH), from);
/** A steady finger movement of `total` px in `n` equal steps (no slowing down: not momentum). */
const steady = (total: number, n = 10): [number, number][] => Array.from({ length: n }, () => [total / n, 0]);

describe('swiping a file row', () => {
  it('opens with little movement: early movement counts extra, and a third of the button is enough', () => {
    const s = swipe(steady(20));
    expect(-s.offset).toBeGreaterThan(20);
    expect(settle(s, WIDTH)).toEqual({ offset: -ACTION_WIDTH, trash: false });
  });

  it('a gesture that starts vertical is scrolling: the row never moves', () => {
    expect(swipe([[1, 12], [40, 0]]).offset).toBe(0);
  });

  it('never slides right of closed, nor past the row', () => {
    expect(swipe([[-50, 0]]).offset).toBe(0);
    expect(swipe(steady(5000)).offset).toBe(-WIDTH);
  });

  it('past the button the row resists: a normal swipe opens it, only a long one arms the Trash', () => {
    const normal = swipe(steady(120));
    expect(armed(normal, WIDTH)).toBe(false);
    expect(settle(normal, WIDTH)).toEqual({ offset: -ACTION_WIDTH, trash: false });
    const long = swipe(steady(260));
    expect(armed(long, WIDTH)).toBe(true);
    expect(settle(long, WIDTH)).toEqual({ offset: -WIDTH, trash: true });
  });

  it('momentum after the fingers lift can open the button but never carries it into the Trash', () => {
    // Fingers move, then the steps shrink: the trackpad coasting on.
    const coast: [number, number][] = [...steady(60, 4), [30, 0], [24, 0], [18, 0], [14, 0], [11, 0], [9, 0], [7, 0], [5, 0], [4, 0], [3, 0],
      [3, 0], [2, 0], [2, 0], [2, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0], [1, 0]];
    const s = swipe([...coast, ...Array.from({ length: 40 }, (): [number, number] => [1, 0])]);
    expect(armed(s, WIDTH)).toBe(false);
    expect(settle(s, WIDTH).trash).toBe(false);
  });

  it('an open row swiped back to the right closes', () => {
    const open: Swipe = { ...START, offset: -ACTION_WIDTH, travel: ACTION_WIDTH };
    expect(settle(swipe([[-80, 0]], open), WIDTH).offset).toBe(0);
  });
});
