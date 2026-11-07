import { describe, expect, it } from 'vitest';
import { buildPaletteItems, type PaletteInput } from './paletteItems';

const input = (query: string, extra: Partial<PaletteInput> = {}): PaletteInput => ({
  mode: 'palette', query, root: '/lib', files: [], texts: {}, commands: [], groupLabels: {},
  snippets: [{ abbr: 'sig', text: 'Best,\nRitesh' }, { abbr: ';addr', text: 'Main Street 1, Springfield' }],
  ...extra,
});

describe('snippets in the palette', () => {
  it('are found by abbreviation or by their text, shown with the first line', () => {
    const bySig = buildPaletteItems(input('sig')).filter((i) => i.kind === 'snippet');
    expect(bySig.map((i) => [i.label, i.target])).toEqual([['sig — Best,', 'sig']]);
    expect(buildPaletteItems(input('springfield')).filter((i) => i.kind === 'snippet').map((i) => i.target)).toEqual([';addr']);
  });

  it('only in the full palette, and not without a query', () => {
    expect(buildPaletteItems(input('sig', { mode: 'palette:files' })).some((i) => i.kind === 'snippet')).toBe(false);
    expect(buildPaletteItems(input('')).some((i) => i.kind === 'snippet')).toBe(false);
  });
});
