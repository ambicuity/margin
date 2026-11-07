import { expect, test } from '@playwright/test';

// The phone layout (src/features/shell/stack.ts): Places → Documents → Document,
// one screen at a time, on an iPhone-sized, touch screen.
test.use({ viewport: { width: 393, height: 852 }, hasTouch: true });

test('iPhone: one screen at a time, Places → Documents → Document and back', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'iOS is WebKit');
  await page.goto('/');
  const list = page.getByTestId('list');
  const main = page.getByTestId('main');
  const sidebar = page.getByTestId('sidebar');

  // Opening a document shows it, alone and full width.
  await list.getByText('Typography is the interface').tap();
  await expect(main).toBeVisible();
  await expect(list).toBeHidden();
  await expect(sidebar).toBeHidden();
  const box = await main.boundingBox();
  expect(box!.width).toBeGreaterThan(380);

  // Back goes to the documents…
  await main.getByRole('button', { name: /^Back to / }).tap();
  await expect(list).toBeVisible();
  await expect(main).toBeHidden();

  // …and from the top of the library, back again shows the places.
  await list.getByRole('button', { name: 'Back to Locations' }).tap();
  await expect(sidebar).toBeVisible();
  await expect(list).toBeHidden();
  // No sidebar to hide on a phone.
  await expect(sidebar.getByRole('button', { name: 'Hide sidebar' })).toHaveCount(0);

  // Choosing a place shows its documents.
  await sidebar.getByRole('button', { name: 'Recents' }).tap();
  await expect(list).toBeVisible();
  await expect(list.getByRole('heading', { name: 'Recents' })).toBeVisible();
});

test('iPhone: tapping the document that is already open shows it too', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'iOS is WebKit');
  await page.goto('/');
  const list = page.getByTestId('list');
  await list.getByText('Welcome.md').tap();
  await expect(page.getByTestId('main')).toBeVisible();
  await page.getByTestId('main').getByRole('button', { name: /^Back to / }).tap();
  await list.getByText('Welcome.md').tap();
  await expect(page.getByTestId('main')).toBeVisible();
});

test('iPhone: inside a folder, back climbs to the enclosing folder first', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'iOS is WebKit');
  await page.goto('/');
  const list = page.getByTestId('list');
  await list.getByText('Research', { exact: true }).tap();
  await expect(list.getByRole('heading', { name: 'Research' })).toBeVisible();
  await list.getByRole('button', { name: 'Enclosing folder' }).tap();
  await expect(list.getByRole('button', { name: 'Back to Locations' })).toBeVisible();
});

test('a wide window keeps the Mac’s columns', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'one engine is enough');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('sidebar')).toBeVisible();
  await expect(page.getByTestId('list')).toBeVisible();
  await expect(page.getByTestId('main')).toBeVisible();
});
