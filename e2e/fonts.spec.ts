import { expect, test } from '@playwright/test';

test('Plex Sans and Serif load from the app (offline) and keep the line length', async ({ page, baseURL }) => {
  await page.route((url) => !url.href.startsWith(baseURL!), (route) => route.abort('internetdisconnected'));
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  const monoWidth = await page.locator('.cm-content').evaluate((el) => el.getBoundingClientRect().width);

  await page.keyboard.press('Meta+,');
  const fonts = page.getByRole('radiogroup', { name: 'Editor font' });
  for (const [label, family] of [['Sans', 'IBM Plex Sans'], ['Serif', 'IBM Plex Serif']] as const) {
    await fonts.getByRole('radio', { name: label, exact: true }).click();
    await expect(page.locator('.cm-content')).toHaveCSS('font-family', new RegExp(`^"?${family}"?,`));
    expect(await page.evaluate((f) => document.fonts.load(`16px '${f}'`).then((list) => list.length > 0), family)).toBe(true);
  }
  await page.screenshot({ path: test.info().outputPath('settings-fonts.png') });
  await page.keyboard.press('Escape');
  const serifWidth = await page.locator('.cm-content').evaluate((el) => el.getBoundingClientRect().width);
  expect(serifWidth).toBeLessThan(monoWidth);
});
