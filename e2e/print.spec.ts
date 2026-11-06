import { test, expect } from '@playwright/test';

// PDF export prints #print-root, not the window: full width, every page.
test('PDF export lays the whole document out across the page width', async ({ page, browserName }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.evaluate(async () => {
    const { getBackend, setBackendForTests } = await import('/src/lib/backend/index.ts');
    setBackendForTests({ ...getBackend(), print: async () => undefined });
    const { useEditor } = await import('/src/stores/editor.ts');
    const id = useEditor.getState().activeId!;
    useEditor.getState().setText(id, `# Long letter\n\n${'A paragraph that fills the page. '.repeat(40)}\n\n`.repeat(8));
    const { exportDoc } = await import('/src/features/export/exportDoc.ts');
    await exportDoc('pdf');
  });
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#root')).toBeHidden();
  const box = await page.locator('#print-root article').boundingBox();
  const width = page.viewportSize()!.width;
  expect(box!.x).toBeLessThan(width * 0.1);
  expect(box!.width).toBeGreaterThan(width * 0.8);
  if (browserName === 'chromium') {
    const pdf = await page.pdf({ format: 'A4' });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(pages).toBeGreaterThan(1);
  }
});

test('PDF with a title page, header and page numbers: one sheet per page, numbered', async ({ page, browserName }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.evaluate(async () => {
    const { getBackend, setBackendForTests } = await import('/src/lib/backend/index.ts');
    setBackendForTests({ ...getBackend(), print: async () => undefined });
    const { useSettings } = await import('/src/stores/settings.ts');
    useSettings.getState().set({ pdfTitlePage: true, pdfHeader: true, pdfPageNumbers: true, template: 'book' });
    const { useEditor } = await import('/src/stores/editor.ts');
    const id = useEditor.getState().activeId!;
    useEditor.getState().setText(id, `# Chapter\n\n${'A paragraph that fills the page with words. '.repeat(30)}\n\n`.repeat(10));
    const { exportDoc } = await import('/src/features/export/exportDoc.ts');
    await exportDoc('pdf');
  });
  await page.emulateMedia({ media: 'print' });
  const sheets = page.locator('#print-root .print-page');
  const count = await sheets.count();
  expect(count).toBeGreaterThan(3);
  await expect(sheets.first()).toHaveClass(/print-page--title/);
  await expect(sheets.first().locator('.print-title__name')).toHaveText('Welcome');
  const footers = page.locator('#print-root .print-page__footer');
  await expect(footers).toHaveCount(count - 1);
  await expect(footers.first()).toHaveText(`1 of ${count - 1}`);
  await expect(footers.last()).toHaveText(`${count - 1} of ${count - 1}`);
  await expect(page.locator('#print-root .print-page__header').first()).toHaveText('Welcome');
  // Book layout reaches the printed text.
  await expect(sheets.nth(1).locator('article p').first()).toHaveCSS('text-align', 'justify');
  // Every block is kept, none cut.
  await expect(page.locator('#print-root h1:not(.print-title__name)')).toHaveCount(10);
  if (browserName === 'chromium') {
    // The sheets are A4 at 96 dpi (793.33 x 1122.67 px); print on exactly that paper.
    const pdf = await page.pdf({ width: '793.34px', height: '1122.67px', margin: { top: '0', right: '0', bottom: '0', left: '0' } });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(pages).toBe(count);
  }
});
