import { test, expect } from '@playwright/test';

test('fold a section with its button and the keyboard; the text itself is untouched', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  const before = await page.evaluate(async () => {
    const { useEditor } = await import('/src/stores/editor.ts');
    const s = useEditor.getState();
    return s.texts?.[s.activeId!] ?? null;
  });
  const focus = page.locator('.cm-line:has(.cm-fold-toggle)', { hasText: /## Focus$/ });
  await focus.hover();
  const toggle = focus.locator('.cm-fold-toggle');
  await expect(toggle).toHaveCSS('opacity', '1');
  await toggle.click();
  await expect(page.locator('.cm-line', { hasText: 'Press ⌘D to dim' })).toHaveCount(0);
  await expect(page.locator('.cm-foldPlaceholder')).toContainText('1 line');
  await page.locator('.cm-foldPlaceholder').click();
  await expect(page.locator('.cm-line', { hasText: 'Press ⌘D to dim' })).toHaveCount(1);

  // Keyboard: fold everything, then open it all again.
  await page.locator('.cm-line', { hasText: 'Margin is a quiet place' }).click();
  await page.keyboard.press('Meta+Alt+Shift+ArrowLeft');
  await expect(page.locator('.cm-line', { hasText: 'Margin is a quiet place' })).toHaveCount(0);
  await expect(page.locator('.cm-foldPlaceholder')).toHaveCount(1);
  await page.keyboard.press('Meta+Alt+Shift+ArrowRight');
  await expect(page.locator('.cm-foldPlaceholder')).toHaveCount(0);

  // ⌥⌘← folds the section the caret is in; ⌥⌘→ opens it.
  await page.locator('.cm-line', { hasText: 'Press ⌘D to dim' }).click();
  await page.keyboard.press('Meta+Alt+ArrowLeft');
  await expect(page.locator('.cm-line', { hasText: 'Press ⌘D to dim' })).toHaveCount(0);
  await page.keyboard.press('Meta+Alt+ArrowRight');
  await expect(page.locator('.cm-line', { hasText: 'Press ⌘D to dim' })).toHaveCount(1);

  const after = await page.evaluate(async () => {
    const { useEditor } = await import('/src/stores/editor.ts');
    const s = useEditor.getState();
    return s.texts?.[s.activeId!] ?? null;
  });
  expect(after).toBe(before);
});
