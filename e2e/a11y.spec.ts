import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';

// WCAG 2.2 AA audit of each screen, in light and dark.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function audit(page: Page, label: string) {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = result.violations.map((v) => ({
    id: v.id, impact: v.impact, count: v.nodes.length,
    nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`),
  }));
  console.log(`A11Y ${label} ${JSON.stringify(summary)}`);
  for (const v of result.violations.filter((x) => x.id === 'color-contrast')) {
    for (const n of v.nodes) {
      const d = n.any[0]?.data as { fgColor?: string; bgColor?: string; contrastRatio?: number } | undefined;
      console.log(`PAIR ${label} ${d?.fgColor} on ${d?.bgColor} = ${d?.contrastRatio} :: ${n.target.join(' ')}`);
    }
  }
  return result.violations;
}

const SCREENS: [string, (page: Page) => Promise<void>][] = [
  ['main', async () => {}],
  ['settings', async (page) => { await page.keyboard.press('Meta+,'); await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible(); }],
  ['palette', async (page) => { await page.keyboard.press('Meta+Shift+p'); await expect(page.getByRole('combobox')).toBeVisible(); }],
  ['find', async (page) => { await page.locator('.cm-content').focus(); await page.keyboard.press('Meta+f'); await expect(page.getByRole('dialog', { name: 'Find' })).toBeVisible(); }],
  ['view menu', async (page) => { await page.getByRole('button', { name: 'View options' }).click(); await expect(page.getByRole('menu', { name: 'View options' })).toBeVisible(); }],
  // A highlighted menu item (orange row) and the active Preview button.
  ['highlighted menu item', async (page) => {
    await page.getByRole('button', { name: 'New…' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu', { name: 'New' })).toBeVisible();
    await page.getByRole('menuitem', { name: /New Document/ }).focus();
  }],
  ['preview on', async (page) => { await page.keyboard.press('Meta+r'); await expect(page.locator('[data-pv-article]').first()).toBeVisible(); }],
];

for (const theme of ['light', 'dark']) {
  for (const [name, open] of SCREENS) {
    test(`a11y: ${name} (${theme})`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'axe runs once, in Chromium');
      await page.goto('/');
      await expect(page.locator('.cm-content')).toBeVisible();
      await page.evaluate(async (t) => {
        const { useSettings } = await import('/src/stores/settings.ts');
        useSettings.getState().set({ appearance: t as 'light' | 'dark' });
      }, theme);
      await open(page);
      const violations = await audit(page, `${name} ${theme}`);
      expect(violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
    });
  }
}

test('keyboard users can leave the editor: Esc, then Tab', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'keyboard model is the same in both engines');
  await page.goto('/');
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await expect(page.locator('.cm-content')).not.toBeFocused();
});
