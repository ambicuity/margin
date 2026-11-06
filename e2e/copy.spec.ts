import { expect, test } from '@playwright/test';

test('Copy as HTML and Copy as Rich Text put the right formats on the clipboard', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium lets Playwright read the clipboard back');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.locator('.cm-content').focus();

  // Nothing selected: the whole document, as HTML source.
  await page.keyboard.press('Meta+Alt+c');
  await expect(page.getByRole('status')).toHaveText('Copied the document as HTML');
  const source = await page.evaluate(() => navigator.clipboard.readText());
  expect(source).toContain('<h1>Welcome to Margin</h1>');

  // The first line selected: rich text with HTML and the Markdown as plain text.
  await page.keyboard.press('Meta+ArrowUp');
  await page.keyboard.press('Shift+End');
  await page.keyboard.press('Meta+Alt+Shift+c');
  await expect(page.getByRole('status')).toHaveText('Copied the selection as rich text');
  const formats = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read();
    return {
      html: await (await item!.getType('text/html')).text(),
      plain: await (await item!.getType('text/plain')).text(),
    };
  });
  expect(formats.html).toContain('<h1>Welcome to Margin</h1>');
  expect(formats.plain).toBe('# Welcome to Margin');
});
