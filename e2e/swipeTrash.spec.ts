import { test, expect } from '@playwright/test';

test('two-finger swipe left on a file shows the red Trash button; clicking it trashes the file', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  const row = page.locator('.lib-row--file', { hasText: 'Typography is the interface' });
  await row.hover();
  // A trackpad swipe: a run of horizontal wheel events, then the fingers stop.
  for (let i = 0; i < 6; i++) await page.mouse.wheel(10, 0);
  const button = page.getByRole('button', { name: /Move “Typography is the interface\.md” to Trash/ });
  await expect(button).toBeVisible();
  await expect.poll(() => row.evaluate((el) => getComputedStyle(el).transform)).not.toBe('none');
  // It asks first (the browser's confirm here; a macOS alert in the app).
  const question = new Promise<string>((resolve) => page.once('dialog', (d) => { resolve(d.message()); void d.accept(); }));
  await button.click();
  expect(await question).toContain('Move “Typography is the interface.md” to the Trash?');
  await expect(page.locator('.lib-row--file', { hasText: 'Typography is the interface' })).toHaveCount(0);
  await expect(page.getByText('Moved “Typography is the interface.md” to Trash')).toBeVisible();
});

test('scrolling the list up and down never opens a row', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.locator('.lib-row--file').first().hover();
  for (let i = 0; i < 6; i++) await page.mouse.wheel(1, 30);
  await page.waitForTimeout(300);
  await expect(page.locator('.lib-swipe__trash')).toHaveCount(0);
});

test('a gentle swipe of tiny steps opens the button', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.locator('.lib-row--file', { hasText: 'Content blocks' }).hover();
  for (let i = 0; i < 14; i++) await page.mouse.wheel(2, 0);
  await page.waitForTimeout(300);
  await expect(page.getByRole('button', { name: /Move “Content blocks\.md” to Trash/ })).toBeVisible();
});

test('a quick flick that coasts on momentum opens the button but never trashes the file', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.locator('.lib-row--file', { hasText: 'Content blocks' }).hover();
  // Fingers flick, then the trackpad coasts: ever smaller steps.
  const steps = [15, 25, 30, 26, 22, 18, 15, 12, 10, 8, 7, 6, 5, 4, 4, 3, 3, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1];
  for (const dx of steps) await page.mouse.wheel(dx, 0);
  await page.waitForTimeout(400);
  await expect(page.locator('.lib-row--file', { hasText: 'Content blocks' })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /Move “Content blocks\.md” to Trash/ })).toBeVisible();
});

test('answering Cancel keeps the document and closes the row', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.locator('.lib-row--file', { hasText: 'Content blocks' }).hover();
  for (let i = 0; i < 6; i++) await page.mouse.wheel(10, 0);
  page.once('dialog', (d) => void d.dismiss());
  await page.getByRole('button', { name: /Move “Content blocks\.md” to Trash/ }).click();
  await expect(page.locator('.lib-swipe__trash')).toHaveCount(0);
  await expect(page.locator('.lib-row--file', { hasText: 'Content blocks' })).toHaveCount(1);
});
