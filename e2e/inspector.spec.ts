import { expect, test, type Page } from '@playwright/test';

const editorText = (page: Page) => page.evaluate(async () => {
  const { useEditor } = await import('/src/stores/editor.ts');
  const s = useEditor.getState();
  return { text: s.texts[s.activeId!]!, caret: s.caret };
});

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.locator('.cm-content').focus();
});

test('Outline: ⌘3 opens it, a click jumps there, ⌥↓ moves a section and one Undo restores it', async ({ page }) => {
  await page.keyboard.press('Meta+3');
  const outline = page.getByRole('navigation', { name: 'Outline' });
  await expect(outline).toBeVisible();

  await outline.getByRole('button', { name: 'Search' }).click();
  const jumped = await editorText(page);
  expect(jumped.text.slice(jumped.caret).startsWith('## Search')).toBe(true);
  await expect(page.locator('.cm-content')).toBeFocused();

  const before = (await editorText(page)).text;
  await outline.getByRole('button', { name: 'Focus' }).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect.poll(async () => (await editorText(page)).text).not.toBe(before);
  const moved = (await editorText(page)).text;
  expect(moved.indexOf('## Start')).toBeLessThan(moved.indexOf('## Focus'));
  await expect(outline.getByRole('button', { name: 'Focus' })).toBeFocused();

  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+z');
  await expect.poll(async () => (await editorText(page)).text).toBe(before);

  await page.keyboard.press('Meta+3');
  await expect(outline).toBeHidden();
});

test('Statistics: ⌘4 shows the document, and the selection while text is selected', async ({ page }) => {
  await page.keyboard.press('Meta+4');
  const doc = page.getByRole('group', { name: 'Document' });
  await expect(doc).toContainText('Words');
  await expect(doc.locator('dd').first()).toHaveText(/^\d[\d,]*$/);
  await expect(page.getByRole('group', { name: 'Selection' })).toHaveCount(0);
  await page.keyboard.press('Meta+ArrowUp');
  await page.keyboard.press('Shift+End');
  await expect(page.getByRole('group', { name: 'Selection' })).toContainText('3');
});
