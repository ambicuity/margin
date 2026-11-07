import { test, expect } from '@playwright/test';

test('content blocks: a CSV table and another document appear in the preview; a missing file says so', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.evaluate(async () => {
    const { useEditor } = await import('/src/stores/editor.ts');
    await useEditor.getState().open('Content blocks.md');
    useEditor.getState().setText('Content blocks.md', `${useEditor.getState().texts['Content blocks.md']}\n\n/Nowhere.png\n`);
  });
  await page.keyboard.press('Meta+r');
  const article = page.locator('[data-pv-article]');
  await expect(article).toBeVisible();
  // (Images are checked in render.test.ts: the browser's sample library has no image files.)
  await expect(article.locator('table').first()).toBeVisible();
  // Elements.csv as a table, Earth.md embedded with its own text.
  await expect(article.locator('table')).toHaveCount(2);
  await expect(article).toContainText('four thousand miles');
  await expect(article).toContainText('Oxygen');
  await expect(article.locator('p', { hasText: 'Nowhere.png' })).toContainText(/Nowhere\.png\s*not found in library/);
});
