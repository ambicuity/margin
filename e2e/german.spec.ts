import { expect, test } from '@playwright/test';

test.use({ locale: 'de-DE' });

test('Margin speaks German when the Mac does: sidebar, settings, palette, assistant', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  const sidebar = page.getByRole('navigation', { name: 'Seitenleiste' });
  await expect(sidebar.getByRole('button', { name: 'Papierkorb' })).toBeVisible();
  await expect(sidebar.getByText('Intelligente Ordner')).toBeVisible();

  await page.keyboard.press('Meta+,');
  const settings = page.getByRole('dialog', { name: 'Einstellungen' });
  await expect(settings).toBeVisible();
  await expect(settings.getByText('Erscheinungsbild').first()).toBeVisible();
  await page.keyboard.press('Escape');

  await page.keyboard.press('Meta+Shift+p');
  await page.keyboard.type('Neues Dok');
  await expect(page.locator('.palette').getByRole('option').first()).toContainText('Neues Dokument');
  await page.keyboard.press('Escape');

  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+j');
  await expect(page.getByRole('dialog', { name: 'Assistent' })).toContainText('Das ganze Dokument');
});
