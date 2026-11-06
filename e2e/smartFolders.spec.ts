import { expect, test } from '@playwright/test';

test('search operators narrow the library, and the search saves as a Smart Folder', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  const filter = page.getByRole('textbox', { name: 'Filter' });
  const rows = page.getByRole('listbox').getByRole('option');

  // "content" is in the text of Welcome and Content blocks, but only one name.
  await filter.fill('content');
  await expect(rows).toHaveCount(2);
  await filter.fill('name:content');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-name', 'Content blocks.md');

  await filter.fill('blocks -name:blocks');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAttribute('data-name', 'Welcome.md');

  await filter.fill('name:welcome OR name:typography');
  await expect(rows).toHaveCount(2);

  await page.getByRole('button', { name: 'Save as Smart Folder' }).click();
  const name = page.getByRole('textbox', { name: 'Smart Folder name' });
  await name.fill('Guides');
  await name.press('Enter');

  const smart = page.getByRole('group', { name: 'Smart Folders' });
  await expect(smart.getByRole('button', { name: 'Guides' })).toHaveAttribute('aria-current', 'true');
  await expect(filter).toHaveValue('');
  await expect(rows).toHaveCount(2);

  // Leaving and coming back shows the same saved search.
  await smart.getByRole('button', { name: 'Recents' }).click();
  await smart.getByRole('button', { name: 'Guides' }).click();
  await expect(rows).toHaveCount(2);
});
