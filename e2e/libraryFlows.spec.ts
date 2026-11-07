import { test, expect, type Page } from '@playwright/test';

const docText = (page: Page) => page.evaluate(async () => {
  const { getEditorHandle } = await import('/src/features/document/editorRef.ts');
  return getEditorHandle()!.view!.state.doc.toString();
});

test('Trash: move a document there, put it back, then empty the Trash after confirming', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  const row = page.locator('.lib-row--file', { hasText: 'Content blocks' });
  await row.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Move to Trash' }).click();
  await expect(row).toHaveCount(0);

  await page.getByRole('navigation', { name: 'Sidebar' }).getByRole('button', { name: 'Trash' }).click();
  const trashed = page.locator('.lib-row', { hasText: 'Content blocks' });
  await trashed.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Put Back' }).click();
  await expect(page.getByText('Restored “Content blocks.md”')).toBeVisible();
  await expect(trashed).toHaveCount(0);

  // Trash it again and empty the Trash: it asks first (a browser confirm here, a macOS alert in the app).
  await page.getByRole('navigation', { name: 'Sidebar' }).getByRole('button', { name: 'mock' }).click();
  await page.locator('.lib-row--file', { hasText: 'Content blocks' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Move to Trash' }).click();
  await page.getByRole('navigation', { name: 'Sidebar' }).getByRole('button', { name: 'Trash' }).click();
  const question = new Promise<string>((resolve) => page.once('dialog', (d) => { resolve(d.message()); void d.accept(); }));
  await page.getByRole('button', { name: 'Empty Trash' }).click();
  expect(await question).toContain('Permanently delete 1 item in the Trash?');
  await expect(page.locator('.lib-row', { hasText: 'Content blocks' })).toHaveCount(0);
});

test('Version History: an earlier version can be restored', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.evaluate(async () => {
    const { useEditor } = await import('/src/stores/editor.ts');
    const id = useEditor.getState().activeId!;
    useEditor.getState().setText(id, 'The first draft.');
    await useEditor.getState().saveNow(id);
    useEditor.getState().setText(id, 'A rewrite that went wrong.');
    await useEditor.getState().saveNow(id);
  });
  await page.keyboard.press('Meta+Shift+p');
  await page.keyboard.type('Version History');
  await page.keyboard.press('Enter');
  const history = page.getByRole('dialog', { name: 'Version History' });
  await expect(history).toBeVisible();
  const versions = history.getByRole('listbox', { name: 'Versions' }).getByRole('option');
  await expect(versions.first()).toBeVisible();
  // Newest first: the current text, the rewrite (5 words), the first draft (3 words), the original.
  await versions.filter({ hasText: '3 words' }).click();
  await expect(history).toContainText('The first draft.');
  await history.getByRole('button', { name: 'Restore' }).click();
  await expect.poll(() => docText(page)).toBe('The first draft.');
});
