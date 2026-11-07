import { describe, expect, it } from 'vitest';
import { continuesParagraph, pageBox, pageRuleCss, planPages } from './pagedPrint';

describe('planPages', () => {
  it('fills each page and starts a new one before a block would overflow', () => {
    // Block tops (px) and the end of the last block; pages hold 100 px.
    expect(planPages([0, 40, 80, 120, 170], 200, 100)).toEqual([
      { blocks: [0, 1], tall: false },
      { blocks: [2, 3], tall: false },
      { blocks: [4], tall: false },
    ]);
  });

  it('a block taller than a page gets a page of its own, marked tall so nothing is cut off', () => {
    expect(planPages([0, 30, 260], 300, 100)).toEqual([
      { blocks: [0], tall: false },
      { blocks: [1], tall: true },
      { blocks: [2], tall: false },
    ]);
  });

  it('no blocks, no pages', () => {
    expect(planPages([], 0, 100)).toEqual([]);
  });
});

describe('pageBox', () => {
  it('converts the paper (points) to CSS pixels and leaves margins for header and footer', () => {
    const a4 = pageBox({ width: 595, height: 842 });
    expect(a4.width).toBeCloseTo(793.3, 0);
    // WebKit shrinks a sheet to the paper's width; a sheet as tall as the paper
    // then spills over by the printer's margin and adds a blank page.
    expect(a4.height).toBeLessThan(1122.7 * 0.98);
    expect(a4.height).toBeGreaterThan(1122.7 * 0.9);
    expect(a4.contentHeight).toBeLessThan(a4.height - 2 * a4.marginY + 1);
    const letter = pageBox({ width: 612, height: 792 });
    expect(letter.contentHeight).toBeLessThan(a4.contentHeight);
  });
});

describe('paged print details', () => {
  it('the printed page is exactly one sheet, with no margins of its own', () => {
    expect(pageRuleCss({ width: 595, height: 842 })).toBe('@media print{@page{size:595pt 842pt;margin:0}}');
  });

  it('a sheet continues a paragraph run only when the block before its first is a paragraph', () => {
    const blocks = ['H1', 'P', 'P', 'UL', 'P'].map((tag) => document.createElement(tag));
    expect(continuesParagraph(blocks, 0)).toBe(false);
    expect(continuesParagraph(blocks, 2)).toBe(true);
    expect(continuesParagraph(blocks, 1)).toBe(false);
    expect(continuesParagraph(blocks, 4)).toBe(false);
    expect(continuesParagraph(blocks, 3)).toBe(false);
  });
});
