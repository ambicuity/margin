import { describe, expect, it } from 'vitest';
import { previewOffsetForLine } from './scrollSync';

const anchors = [
  { line: 1, top: 0 },
  { line: 3, top: 100 },
  { line: 13, top: 300 },
];

describe('previewOffsetForLine', () => {
  it('lands exactly on a block that starts at the line', () => {
    expect(previewOffsetForLine(3, anchors)).toBe(100);
  });

  it('interpolates inside a long block, including fractional lines', () => {
    expect(previewOffsetForLine(8, anchors)).toBe(200);
    expect(previewOffsetForLine(2, anchors)).toBe(50);
    expect(previewOffsetForLine(3.5, anchors)).toBe(110);
  });

  it('holds at the first and last blocks', () => {
    expect(previewOffsetForLine(0, anchors)).toBe(0);
    expect(previewOffsetForLine(40, anchors)).toBe(300);
  });

  it('returns null when there is nothing to follow', () => {
    expect(previewOffsetForLine(5, [])).toBeNull();
  });
});
