import { test, expect, type Page } from '@playwright/test';

const text = (page: Page) => page.evaluate(async () => {
  const { getEditorHandle } = await import('/src/features/document/editorRef.ts');
  return getEditorHandle()!.view!.state.doc.toString();
});

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.evaluate(async () => {
    const { useSettings } = await import('/src/stores/settings.ts');
    useSettings.getState().set({ snippets: [{ abbr: 'sig', text: 'Best,\n{cursor}' }, { abbr: ';addr', text: 'Main Street 1' }] });
    const { useEditor } = await import('/src/stores/editor.ts');
    useEditor.getState().setText(useEditor.getState().activeId!, 'Thanks\n\n- item');
  });
});

test('Tab after an abbreviation expands it; elsewhere Tab still indents', async ({ page }) => {
  await page.locator('.cm-line', { hasText: 'Thanks' }).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' sig');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Ritesh');
  await expect.poll(() => text(page)).toBe('Thanks Best,\nRitesh\n\n- item');

  await page.locator('.cm-line', { hasText: 'item' }).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Tab');
  await expect.poll(() => text(page)).toContain('  - item');
});

test('⇧⌘P finds a snippet by its text and puts it in at the caret', async ({ page }) => {
  await page.locator('.cm-line', { hasText: 'Thanks' }).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Meta+Shift+p');
  await page.keyboard.type('main street');
  await expect(page.getByRole('option', { name: /;addr — Main Street 1/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect.poll(() => text(page)).toBe('ThanksMain Street 1\n\n- item');
});
