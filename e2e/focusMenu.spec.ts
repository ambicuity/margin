import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  // Everything that is not the local test server is blocked: the app must still work.
  await page.route((url) => !url.href.startsWith(baseURL!), (route) => route.abort('internetdisconnected'));
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
});

const run = (page: Page, id: string) =>
  page.evaluate(async (cmd) => {
    const { runCommand } = await import('/src/features/palette/commands.ts');
    await runCommand(cmd);
  }, id);

test('⌘D focus, ⇧⌘D syntax with a chosen word class', async ({ page }) => {
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+d');
  await expect(page.locator('.cm-dim').first()).toBeAttached();
  await page.keyboard.press('Meta+d');
  await expect(page.locator('.cm-dim')).toHaveCount(0);

  await page.keyboard.press('Meta+Shift+d');
  await expect(page.locator('.cm-pos-noun').first()).toBeAttached();
  await run(page, 'syntaxNoun');
  await expect(page.locator('.cm-pos-noun')).toHaveCount(0);
  await expect(page.locator('.cm-pos-verb').first()).toBeAttached();
});

test('pasted text is marked Reference and Hide Authors fades it', async ({ page }) => {
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+ArrowDown');
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', ' Words from a book.');
    document.querySelector('.cm-content')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.cm-author-reference')).toContainText('Words from a book.');
  await page.keyboard.type(' My own words.');
  await expect(page.locator('.cm-author-reference')).not.toContainText('My own words');

  await page.keyboard.press('Meta+Shift+a');
  await expect(page.locator('.margin-editor')).toHaveClass(/margin-editor--hide-reference/);
  // The fade is a short transition; wait for it to settle.
  await expect.poll(() => page.locator('.cm-author-reference').first().evaluate((el) => Number(getComputedStyle(el).opacity)))
    .toBeLessThan(0.5);
});
