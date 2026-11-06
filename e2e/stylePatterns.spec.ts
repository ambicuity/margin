import { expect, test, type Page } from '@playwright/test';

const run = (page: Page, id: string) =>
  page.evaluate(async (cmd) => {
    const { runCommand } = await import('/src/features/palette/commands.ts');
    await runCommand(cmd);
  }, id);

test('Style Check patterns: a regex marks words, an exception silences a built-in filler', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.keyboard.press('Meta+n');
  await page.keyboard.insertText('We utilise tools. They utilize more. It went very well, and it is very big.');

  await page.keyboard.press('Meta+,');
  const words = page.getByRole('textbox', { name: /Style check words/ });
  await words.fill('/utili[sz]e/, -very well, /(broken/');
  await words.blur();
  await expect(page.getByRole('status').filter({ hasText: '/(broken/' })).toBeVisible();
  await page.keyboard.press('Escape');

  await run(page, 'toggleStyleCheck');
  const custom = page.locator('.cm-style-custom');
  await expect(custom).toHaveText(['utilise', 'utilize']);
  // "very" in "very well" is excepted; the second "very" is still a filler.
  await expect(page.locator('.cm-style-filler', { hasText: 'very' })).toHaveCount(1);
});
