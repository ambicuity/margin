import { expect, test, type Page } from '@playwright/test';

const run = (page: Page, id: string) =>
  page.evaluate(async (cmd) => {
    const { runCommand } = await import('/src/features/palette/commands.ts');
    await runCommand(cmd);
  }, id);

const GERMAN =
  'Das Haus ist eigentlich sehr groß. Die Katze schläft in dem Garten, und der Hund läuft mit dem Kind nach Hause. ' +
  'Wir haben ein Buch über die Stadt geschrieben, aber es ist nicht fertig.';

test('a German document gets German style check, spelling language and syntax', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.keyboard.press('Meta+n');
  await page.keyboard.insertText(GERMAN);

  // Language is detected from the text and handed to the spell checker.
  await expect(page.locator('.cm-content')).toHaveAttribute('lang', 'de');

  // Style Check uses the German rules: "eigentlich" is a filler.
  await run(page, 'toggleStyleCheck');
  await expect(page.locator('.cm-style-filler', { hasText: 'eigentlich' })).toBeAttached();

  // Syntax uses the German tagger, loaded on demand: "Haus" is a noun.
  await page.keyboard.press('Meta+Shift+d');
  const nouns = page.locator('.cm-pos-noun');
  await expect(nouns.getByText('Haus', { exact: true })).toBeAttached({ timeout: 10_000 });
  await expect(nouns.getByText('Katze', { exact: true })).toBeAttached();
  // Function words are not nouns.
  await expect(nouns.getByText('und', { exact: true })).toHaveCount(0);
});

test('English text keeps English rules and an English spelling language', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.keyboard.press('Meta+n');
  await page.keyboard.insertText('The house is basically very big. The cat sleeps in the garden and the dog runs home.');
  await expect(page.locator('.cm-content')).toHaveAttribute('lang', 'en');
  await run(page, 'toggleStyleCheck');
  await expect(page.locator('.cm-style-filler', { hasText: 'basically' })).toBeAttached();
});
