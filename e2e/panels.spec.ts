import { test, expect } from '@playwright/test';
test('hidden panels come back from a button on screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.getByRole('button', { name: 'Hide sidebar' }).click();
  await page.getByRole('button', { name: 'Show sidebar' }).click();
  await expect(page.getByRole('button', { name: 'Hide sidebar' })).toBeVisible();
  await page.keyboard.press('Meta+1');
  await page.keyboard.press('Meta+2');
  await page.getByRole('button', { name: 'Show sidebar' }).click();
  await expect(page.getByRole('button', { name: 'Hide sidebar' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'mock' })).toBeVisible();
});
