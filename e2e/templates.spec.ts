import { expect, test } from '@playwright/test';

test('a custom template restyles the document, and only the document', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  const backgroundBefore = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.evaluate(async () => {
    const { getBackend } = await import('/src/lib/backend/index.ts');
    const backend = getBackend() as unknown as { templates: Map<string, { css: string; html: null }> };
    // A hostile template: it tries to hide the app and repaint its background.
    backend.templates.set('Loud', { css: 'body { background: rgb(255, 0, 0) } .shell, [data-testid="sidebar"] { display: none } h1 { color: rgb(10, 20, 30) }', html: null });
    const { useCustomTemplates } = await import('/src/features/preview/customTemplates.ts');
    await useCustomTemplates.getState().load();
    const { useSettings } = await import('/src/stores/settings.ts');
    useSettings.getState().set({ template: 'custom:Loud' });
  });
  await page.keyboard.press('Meta+r');
  const heading = page.locator('[data-pv-article] h1').first();
  await expect(heading).toHaveCSS('color', 'rgb(10, 20, 30)');
  await expect(page.locator('[data-testid="sidebar"]')).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(backgroundBefore);
  await expect(page.locator('.pv-bar__tpl')).toContainText('Loud');
});

test('the template menu opens above the preview bar and fits in the window', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 640 });
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.keyboard.press('Meta+r');
  const pill = page.locator('.pv-bar__tpl');
  await pill.click();
  const add = page.getByRole('menuitem', { name: 'Add Template…' });
  await expect(add).toBeVisible();
  const menu = await page.getByRole('menu', { name: 'Template' }).boundingBox();
  const bar = await pill.boundingBox();
  expect(menu!.y + menu!.height).toBeLessThanOrEqual(bar!.y);
  expect(menu!.y).toBeGreaterThanOrEqual(0);
});

test('Book, Report and Docs change the preview layout, not just the font', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.keyboard.press('Meta+r');
  const firstPara = page.locator('[data-pv-article] p').nth(1);
  await expect(firstPara).toHaveCSS('text-align', 'start');
  await page.locator('.pv-bar__tpl').click();
  await page.getByRole('menuitem', { name: 'Book (Serif)' }).click();
  await expect(page.locator('.pv-bar__tpl')).toContainText('Book (Serif)');
  await expect(firstPara).toHaveCSS('text-align', 'justify');
  await expect(page.locator('[data-pv-article] h1').first()).toHaveCSS('text-align', 'center');
  await page.locator('.pv-bar__tpl').click();
  await page.getByRole('menuitem', { name: 'Docs (Plain)' }).click();
  await expect(firstPara).toHaveCSS('text-align', 'start');
  await expect(page.locator('[data-pv-article] h1').first()).toHaveCSS('border-bottom-style', 'solid');
});
