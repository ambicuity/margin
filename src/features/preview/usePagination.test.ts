import { describe, expect, it } from 'vitest';
import { computePageBreaks, pagesFrom, pageSignature } from './usePagination';

describe('computePageBreaks', () => {
  it('breaks before the block that would overflow the page', () => {
    expect(computePageBreaks([0, 100, 200, 300, 400], 500, 250)).toEqual([2, 4]);
  });

  it('never breaks before the first block, even when it alone overflows', () => {
    expect(computePageBreaks([0, 600], 700, 250)).toEqual([1]);
  });

  it('returns no breaks when everything fits', () => {
    expect(computePageBreaks([0, 50, 100], 150, 250)).toEqual([]);
  });

  it('uses the article end for the last block', () => {
    expect(computePageBreaks([0, 100], 400, 250)).toEqual([1]);
  });
});

describe('pagesFrom', () => {
  it('slices blocks at the breaks', () => {
    expect(pagesFrom(['a', 'b', 'c', 'd', 'e'], [2, 4])).toEqual([['a', 'b'], ['c', 'd'], ['e']]);
    expect(pagesFrom(['a'], [])).toEqual([['a']]);
  });
});

describe('pageSignature', () => {
  it('changes with text, template and width', () => {
    const base = pageSignature('hi', 'modern', 600);
    expect(pageSignature('hi', 'modern', 600)).toBe(base);
    expect(pageSignature('ho', 'modern', 600)).not.toBe(base);
    expect(pageSignature('hi', 'classic', 600)).not.toBe(base);
    expect(pageSignature('hi', 'modern', 601)).not.toBe(base);
  });
});
