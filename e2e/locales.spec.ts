import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

// French, Spanish and Italian, like german.spec.ts: the words come from the
// catalogues themselves, so the test follows any change to a translation.
const HERE = dirname(fileURLToPath(import.meta.url));
const catalogue = (lang: string): Record<string, string> =>
  JSON.parse(readFileSync(resolve(HERE, `../src/i18n/${lang}.json`), 'utf8'));

for (const [lang, locale] of [
  ['fr', 'fr-FR'], ['es', 'es-ES'], ['it', 'it-IT'],
  // Other scripts, and picking by region: zh-CN is Simplified, pt-BR Brazilian.
  ['ja', 'ja-JP'], ['ru', 'ru-RU'], ['zh-Hans', 'zh-CN'], ['pt-BR', 'pt-BR'],
] as const) {
  test.describe(lang, () => {
    test.use({ locale });
    const tr = catalogue(lang);
    const say = (english: string): string => tr[english] ?? english;

    test(`Margin speaks ${lang} when the Mac does: sidebar, settings, palette, assistant`, async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('.cm-content')).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      const sidebar = page.getByRole('navigation', { name: say('Sidebar') });
      await expect(sidebar.getByRole('button', { name: say('Trash') })).toBeVisible();
      await expect(sidebar.getByText(say('Smart Folders'))).toBeVisible();

      await page.keyboard.press('Meta+,');
      const settings = page.getByRole('dialog', { name: say('Settings') });
      await expect(settings).toBeVisible();
      await expect(settings.getByText(say('Appearance')).first()).toBeVisible();
      await page.keyboard.press('Escape');

      await page.keyboard.press('Meta+Shift+p');
      const newDoc = say('New Document');
      await page.keyboard.type(newDoc.slice(0, 7));
      await expect(page.locator('.palette').getByRole('option').filter({ hasText: newDoc }).first()).toBeVisible();
      await page.keyboard.press('Escape');

      await page.locator('.cm-content').focus();
      await page.keyboard.press('Meta+j');
      // The last plural form: one in Japanese and Chinese, three in Russian, two elsewhere.
      const whole = say('The whole document · {n} word|The whole document · {n} words').split('|').pop()!.split('·')[0]!.trim();
      await expect(page.getByRole('dialog', { name: say('Assistant') })).toContainText(whole);
    });
  });
}
