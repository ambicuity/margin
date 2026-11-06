import { expect, test } from '@playwright/test';

test('tables: Tab moves between cells, Return adds a row, formulas compute in the preview', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.keyboard.press('Meta+n');
  await page.keyboard.insertText('| Item | Words |\n|---|--:|\n| A | 10 |');
  await page.keyboard.press('Meta+ArrowUp');

  // Tab from "Item" selects "Words" in the aligned table; typing replaces it.
  await page.keyboard.press('Tab');
  await page.keyboard.type('Count');
  const lines = () => page.locator('.cm-line').allTextContents();
  expect((await lines())[0]).toBe('| Item | Count |');
  expect((await lines())[1]).toBe('| ---- | ----: |');

  // Return at the end of the last row adds one; fill it in with a total.
  await page.keyboard.press('Meta+ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Total');
  await page.keyboard.press('Tab');
  await page.keyboard.type('=SUM(above)');
  expect((await lines()).length).toBe(4);

  await page.keyboard.press('Meta+r');
  const total = page.locator('[data-pv-article] tbody tr').last().locator('td');
  await expect(total.nth(0)).toHaveText('Total');
  await expect(total.nth(1)).toHaveText('10');
});
