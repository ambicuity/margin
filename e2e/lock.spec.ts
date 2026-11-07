import { test, expect, type Page } from '@playwright/test';

/** The browser has no Touch ID: a stand-in that says yes when told to. */
async function fakeAuth(page: Page) {
  await page.evaluate(async () => {
    const lock = await import('/src/stores/lock.ts');
    const w = window as unknown as { __allow: boolean; __asked: number };
    w.__allow = false;
    w.__asked = 0;
    lock.setLockTransportForTests({
      info: async () => ({ locked: false, available: true, touchId: true }),
      lock: async () => undefined,
      unlock: async () => { w.__asked += 1; return w.__allow; },
    });
    lock.useLock.setState({ available: true, touchId: true });
  });
}

const docText = (page: Page) => page.evaluate(async () => {
  const { getEditorHandle } = await import('/src/features/document/editorRef.ts');
  return getEditorHandle()!.view!.state.doc.toString();
});

test('locked: nothing of the writing is drawn or reachable until the owner unlocks', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await fakeAuth(page);
  await page.locator('.cm-line', { hasText: 'Margin is a quiet place' }).click();
  const before = await docText(page);

  await page.keyboard.press('Meta+Control+l');
  const dialog = page.getByRole('dialog', { name: 'Margin is locked' });
  await expect(dialog).toBeVisible();
  await expect(page.locator('.cm-content')).toBeHidden();
  await expect(page.locator('.workspace')).toHaveAttribute('inert', '');

  // Typing and shortcuts reach nothing.
  await page.keyboard.type('intruder');
  await page.keyboard.press('Meta+1');
  expect(await docText(page)).toBe(before);
  expect(await page.evaluate(async () => (await import('/src/stores/view.ts')).useView.getState().sidebar)).toBe(true);

  // The prompt was cancelled: still locked. Then the owner unlocks.
  expect(await page.evaluate(() => (window as unknown as { __asked: number }).__asked)).toBeGreaterThan(0);
  await page.evaluate(() => { (window as unknown as { __allow: boolean }).__allow = true; });
  await page.getByRole('button', { name: 'Unlock with Touch ID' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.cm-content')).toBeVisible();
  await expect(page.locator('.workspace')).not.toHaveAttribute('inert', '');
});
