import { describe, expect, it } from 'vitest';
import { ACTION_WIDTH, armed, settle, START, step, type Swipe, touchAxis, touchOffset } from './swipe';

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

describe('touch swiping (iPhone, iPad)', () => {
  const W = 393;

  it('the row follows the finger to the button, then resists a little', () => {
    expect(touchOffset(0, 40, W)).toBe(-40);
    expect(touchOffset(0, ACTION_WIDTH, W)).toBe(-ACTION_WIDTH);
    expect(touchOffset(0, ACTION_WIDTH + 100, W)).toBe(-(ACTION_WIDTH + 80));
    expect(touchOffset(0, 2000, W)).toBe(-W);
  });

  it('starts from where the row was: an open row slides back with the finger', () => {
    expect(touchOffset(-ACTION_WIDTH, -ACTION_WIDTH, W)).toBe(0);
    expect(touchOffset(-ACTION_WIDTH, -200, W)).toBe(0);
  });

  it('a mostly vertical drag is a scroll; a mostly horizontal one is a swipe; a wobble is neither yet', () => {
    expect(touchAxis(3, 4)).toBeNull();
    expect(touchAxis(20, 5)).toBe('x');
    expect(touchAxis(-12, 3)).toBe('x');
    expect(touchAxis(5, 30)).toBe('y');
  });

  it('only a long swipe arms the Trash on a phone too', () => {
    const at = (fingerDx: number) => armed({ ...START, offset: touchOffset(0, fingerDx, W) }, W);
    expect(at(ACTION_WIDTH)).toBe(false);
    expect(at(150)).toBe(false);
    expect(at(300)).toBe(true);
  });
});
