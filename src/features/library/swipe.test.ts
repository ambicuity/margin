import { describe, expect, it } from 'vitest';
import { ACTION_WIDTH, settle, step, type Swipe } from './swipe';

const WIDTH = 300;
const start: Swipe = { offset: 0, axis: null };
const swipe = (moves: [number, number][], from: Swipe = start): Swipe => moves.reduce((s, [dx, dy]) => step(s, dx, dy, WIDTH), from);

describe('swiping a file row', () => {
  it('two fingers left slide the row left, following the fingers', () => {
    expect(swipe([[10, 0], [20, 1]]).offset).toBe(-30);
  });

  it('a gesture that starts vertical is scrolling: the row never moves', () => {
    const s = swipe([[1, 12], [40, 0]]);
    expect(s).toEqual({ offset: 0, axis: 'y' });
  });

  it('never slides right of closed, nor past the row', () => {
    expect(swipe([[-50, 0]]).offset).toBe(0);
    expect(swipe([[999, 0]]).offset).toBe(-WIDTH);
  });

  it('settling: a short swipe closes, past half the button opens, past most of the row trashes', () => {
    expect(settle(swipe([[20, 0]]), WIDTH)).toEqual({ offset: 0, trash: false });
    expect(settle(swipe([[ACTION_WIDTH / 2 + 5, 0]]), WIDTH)).toEqual({ offset: -ACTION_WIDTH, trash: false });
    expect(settle(swipe([[WIDTH * 0.7, 0]]), WIDTH)).toEqual({ offset: -WIDTH, trash: true });
  });

  it('an open row swiped back to the right closes', () => {
    const open: Swipe = { offset: -ACTION_WIDTH, axis: null };
    expect(settle(swipe([[-60, 0]], open), WIDTH).offset).toBe(0);
  });
});
