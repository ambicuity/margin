import { expect, test } from '@playwright/test';

// iPad: the Mac's three columns, dressed for iOS 26 and a finger (features/shell/ipad.css).
// `?platform=ios` makes the development build behave as iOS (src/platform).
test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true });

test.beforeEach(async ({ browserName }) => {
  test.skip(browserName !== 'webkit', 'iPadOS is WebKit');
});

test('iPad: a titled sidebar, iOS’s list controls, touch-sized targets and iOS type', async ({ page }) => {
  await page.goto('/?platform=ios');
  const sidebar = page.getByTestId('sidebar');
  // No Mac window buttons to leave room for: the sidebar is titled, as in Notes and Files.
  await expect(sidebar.getByRole('heading', { name: 'Margin', level: 1 })).toBeVisible();
  const list = page.getByTestId('list');
  // iOS's More menu and compose button replace the Mac's + menu and sort pill.
  await expect(list.getByRole('button', { name: 'More' })).toBeVisible();
  await expect(list.getByRole('button', { name: 'New Document' })).toBeVisible();
  await expect(list.getByRole('button', { name: /^Sort by/ })).toHaveCount(0);
  const more = await list.getByRole('button', { name: 'More' }).boundingBox();
  expect(more!.height).toBeGreaterThanOrEqual(44);
  const rowSize = await sidebar.getByRole('button', { name: 'Recents' }).evaluate((n) => getComputedStyle(n).fontSize);
  expect(rowSize).toBe('17px');
  // No keyboard-shortcut hints on a touch screen.
  await list.locator('[data-row="Welcome.md"]').click();
  await expect(page.getByText('⇧⌘P')).toHaveCount(0);
});

test('iPad: menus are Liquid Glass panels', async ({ page }) => {
  await page.goto('/?platform=ios');
  await page.getByTestId('list').locator('[data-row="Welcome.md"]').click();
  await page.getByRole('button', { name: 'View options' }).click();
  const menu = page.locator('.popover').first();
  await expect(menu).toBeVisible();
  const style = await menu.evaluate((n) => {
    const cs = getComputedStyle(n);
    return { blur: cs.getPropertyValue('-webkit-backdrop-filter') || cs.backdropFilter, radius: cs.borderTopLeftRadius };
  });
  expect(style.blur).toContain('blur(28px)');
  expect(style.radius).toBe('26px');
});

test('the Mac keeps its own look: no iOS title, + menu and sort pill', async ({ page }) => {
  await page.goto('/?platform=macos');
  await expect(page.getByTestId('sidebar').getByRole('heading', { name: 'Margin' })).toHaveCount(0);
  await expect(page.getByTestId('list').getByRole('button', { name: /^Sort by/ })).toBeVisible();
  await expect(page.getByTestId('list').getByRole('button', { name: 'New…' })).toBeVisible();
});
