import { test, expect, type Page } from '@playwright/test';

async function setTypewriter(page: Page, text: string) {
  await page.evaluate(async (t) => {
    const { useSettings } = await import('/src/stores/settings.ts');
    const { useEditor } = await import('/src/stores/editor.ts');
    useSettings.getState().set({ typewriter: true });
    const id = useEditor.getState().activeId!;
    useEditor.getState().setText(id, t);
  }, text);
}

const caretRatio = (page: Page) =>
  page.evaluate(() => {
    const caret = document.querySelector('.cm-cursor')!.getBoundingClientRect();
    const pane = document.querySelector('.editor-pane__scroll')!.getBoundingClientRect();
    return (caret.top - pane.top) / pane.height;
  });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
});

test('typewriter: a short document starts at the top, not mid-window', async ({ page }) => {
  await setTypewriter(page, 'A first line.');
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+ArrowDown');
  await expect.poll(() => caretRatio(page)).toBeLessThan(0.25);
});

test('typewriter: in a long document the line being typed stays near the middle', async ({ page }) => {
  await setTypewriter(page, Array.from({ length: 120 }, (_, i) => `Line ${i + 1} of a long draft.`).join('\n\n'));
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+ArrowDown');
  await page.keyboard.type(' More.');
  await expect.poll(() => caretRatio(page)).toBeGreaterThan(0.3);
  await expect.poll(() => caretRatio(page)).toBeLessThan(0.55);
});

test('typewriter: clicking a line places the caret without moving the text; typing brings it back', async ({ page }) => {
  await setTypewriter(page, Array.from({ length: 120 }, (_, i) => `Line ${i + 1} of a long draft.`).join('\n\n'));
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+ArrowDown');
  await page.keyboard.type(' More.');
  await expect.poll(() => caretRatio(page)).toBeGreaterThan(0.3);
  const scrollTop = () => page.evaluate(() => document.querySelector('.editor-pane__scroll')!.scrollTop);
  const before = await scrollTop();
  // A line near the top of the window.
  const pane = await page.locator('.editor-pane__scroll').boundingBox();
  await page.mouse.click(pane!.x + pane!.width / 2, pane!.y + pane!.height * 0.12);
  await page.waitForTimeout(300);
  expect(Math.abs((await scrollTop()) - before)).toBeLessThan(2);
  expect(await caretRatio(page)).toBeLessThan(0.25);
  await page.keyboard.type('x');
  await expect.poll(() => caretRatio(page)).toBeGreaterThan(0.3);
  await expect.poll(() => caretRatio(page)).toBeLessThan(0.55);
});
