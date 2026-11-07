import { describe, expect, it } from 'vitest';
import { fitWideTables, markMoreToTheRight, MIN_TABLE_SCALE } from './fitTables';

function article(tables: { need: number; room: number }[]): HTMLElement {
  const a = document.createElement('article');
  for (const { need, room } of tables) {
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    const table = document.createElement('table');
    Object.defineProperty(table, 'scrollWidth', { value: need, configurable: true });
    Object.defineProperty(wrap, 'clientWidth', { value: room, configurable: true });
    wrap.append(table);
    a.append(wrap);
  }
  return a;
}
const scales = (a: HTMLElement): string[] => Array.from(a.querySelectorAll('table')).map((t) => t.style.getPropertyValue('--fit'));

describe('fitting wide tables on paper', () => {
  it('a table wider than the page is scaled to fit; one that fits is left alone', () => {
    const a = article([{ need: 660, room: 528 }, { need: 400, room: 528 }]);
    fitWideTables(a);
    expect(scales(a)).toEqual(['0.8', '']);
  });

  it('never smaller than the floor: very wide tables stay readable', () => {
    const a = article([{ need: 2000, room: 500 }]);
    fitWideTables(a);
    expect(scales(a)).toEqual([String(MIN_TABLE_SCALE)]);
  });

  it('steps down when the scaled table still sticks out (text doesn’t shrink exactly)', () => {
    const a = article([{ need: 660, room: 528 }]);
    const wrap = a.querySelector<HTMLElement>('.table-wrap')!;
    const table = a.querySelector('table')!;
    // The wrapper reports what is drawn: still 2% too wide at the first guess.
    Object.defineProperty(wrap, 'scrollWidth', { get: () => Math.round(Number(table.style.getPropertyValue('--fit') || 1) * 673), configurable: true });
    fitWideTables(a);
    expect(Number(scales(a)[0])).toBeLessThan(0.8);
    expect(Number(scales(a)[0]) * 673).toBeLessThanOrEqual(529);
  });

  it('measured again from scratch each time: no shrinking twice', () => {
    const a = article([{ need: 660, room: 528 }]);
    fitWideTables(a);
    fitWideTables(a);
    expect(scales(a)).toEqual(['0.8']);
    fitWideTables(a, { reset: true });
    expect(scales(a)).toEqual(['']);
  });
});

describe('on screen, a wide table shows there is more', () => {
  const wrap = (scrollWidth: number, clientWidth: number, scrollLeft: number) => {
    const w = document.createElement('div');
    Object.defineProperty(w, 'scrollWidth', { value: scrollWidth });
    Object.defineProperty(w, 'clientWidth', { value: clientWidth });
    w.scrollLeft = scrollLeft;
    Object.defineProperty(w, 'scrollLeft', { value: scrollLeft });
    markMoreToTheRight(w);
    return w.classList.contains('table-wrap--more');
  };

  it('fades its right edge while columns are hidden there, not once scrolled to the end or when it fits', () => {
    expect(wrap(700, 660, 0)).toBe(true);
    expect(wrap(700, 660, 40)).toBe(false);
    expect(wrap(600, 660, 0)).toBe(false);
  });
});

