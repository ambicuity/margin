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
