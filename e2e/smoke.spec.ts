import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Everything that is not the local dev server is blocked: the app must still work.
  await page.route(/^(?!http:\/\/localhost:1420)/, (route) => route.abort('internetdisconnected'));
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
});

test('loads offline with the welcome library', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Recents' })).toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('Welcome to Margin');
  // The app opens ready to type.
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('typing updates the word count and the preview renders headings', async ({ page }) => {
  await page.keyboard.press('Meta+n');
  // A new document puts the caret in the editor, so typing works without a click.
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.type('# Smoke heading\n\nSome ~~gone~~ text here.');
  await expect(page.getByText(/^\d+ words/)).toBeVisible();
  await page.keyboard.press('Meta+r');
  await expect(page.locator('[data-pv-article] h1')).toHaveText('Smoke heading');
  await expect(page.locator('[data-pv-article] del')).toHaveText('gone');
  await page.keyboard.press('Meta+r');
});

test('command palette opens and runs a command', async ({ page }) => {
  await page.keyboard.press('Meta+Shift+p');
  const input = page.getByPlaceholder('Search commands, documents and text…');
  await expect(input).toBeVisible();
  await input.fill('sidebar');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('sidebar')).toBeHidden();
  await page.keyboard.press('Meta+1');
  await expect(page.getByTestId('sidebar')).toBeVisible();
});
