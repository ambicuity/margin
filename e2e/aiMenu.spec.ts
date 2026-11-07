import { test, expect } from '@playwright/test';

test('right-click selected text ▸ AI ▸ Rewrite opens the assistant on the selection', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.evaluate(async () => {
    const { useSettings } = await import('/src/stores/settings.ts');
    useSettings.getState().set({ aiProvider: 'anthropic' });
  });
  const line = page.locator('.cm-line', { hasText: 'Margin is a quiet place' });
  await line.click({ clickCount: 3 });
  await line.click({ button: 'right' });
  const ai = page.getByRole('menuitem', { name: 'AI', exact: true });
  await expect(ai).toBeEnabled();
  await ai.hover();
  const rewrite = page.getByRole('menuitem', { name: 'Rewrite' });
  await expect(rewrite).toBeVisible();
  // The submenu sits beside the menu, fully inside the window.
  const box = (await page.getByRole('menu', { name: 'AI' }).boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  await rewrite.click();
  const dialog = page.getByRole('dialog', { name: 'Assistant' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(/The selection · \d+ words/);
  // The browser build has no AI service; the desktop app sends the request.
  await expect(dialog.getByRole('status')).toContainText('Margin app');
});

test('without a selection the AI item is greyed out', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.locator('.cm-line', { hasText: 'Margin is a quiet place' }).click();
  await page.locator('.cm-line', { hasText: 'Margin is a quiet place' }).click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'AI', exact: true })).toBeDisabled();
});
