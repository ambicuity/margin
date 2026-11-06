import { describe, expect, it } from 'vitest';
import { docxToMarkdown, type SavedImage } from './docxToMarkdown';
import { sampleDocx } from './sampleDocx';

describe('docxToMarkdown', () => {
  it('converts headings, emphasis, lists, tables and images to Margin Markdown', async () => {
    const saved: SavedImage[] = [];
    const markdown = await docxToMarkdown(await sampleDocx(), {
      saveImage: async (image) => { saved.push(image); return `report-${saved.length}.png`; },
    });
    expect(markdown).toContain('# Quarterly report');
    expect(markdown).toContain('This is **important** and *subtle*.');
    expect(markdown).toContain('## Details');
    expect(markdown).toMatch(/^- First point$/m);
    expect(markdown).toMatch(/^- Second point$/m);
    expect(markdown).toMatch(/\| Name \| Words \|\n\| --- \| --- \|\n\| Alice \| 2,183 \|/);
    expect(saved).toHaveLength(1);
    expect(saved[0]!.contentType).toBe('image/png');
    expect(saved[0]!.bytes.length).toBeGreaterThan(0);
    expect(markdown).toMatch(/^\/report-1\.png$/m);
  });

  it('rejects a file that is not a Word document with a clear error', async () => {
    await expect(docxToMarkdown(new TextEncoder().encode('not a zip').buffer, { saveImage: async () => 'x.png' }))
      .rejects.toThrow(/not a Word document/i);
  });
});
