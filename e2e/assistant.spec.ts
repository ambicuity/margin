import { expect, test, type Page } from '@playwright/test';

/** A stand-in AI service that streams a fixed answer (no network, no key). */
async function fakeService(page: Page, answer: string[]) {
  await page.evaluate(async (chunks) => {
    const { setAiTransportForTests } = await import('/src/lib/ai/client.ts');
    const { useSettings } = await import('/src/stores/settings.ts');
    useSettings.getState().set({ aiProvider: 'anthropic', aiModel: 'claude-opus-5-5' });
    setAiTransportForTests({
      run: (_config, _system, _prompt, onEvent) => {
        let i = 0;
        const timer = setInterval(() => {
          if (i < chunks.length) onEvent({ kind: 'text', text: chunks[i++]! });
          else { clearInterval(timer); onEvent({ kind: 'done', refused: false, truncated: false }); }
        }, 30);
        return { done: Promise.resolve(), cancel: () => clearInterval(timer) };
      },
      models: async () => ['claude-opus-5-5'],
      setKey: async () => undefined,
      hasKey: async () => true,
      writingTools: async () => false,
    });
  }, answer);
}

test('⌘J on a selection: Proofread streams an answer, Replace puts it in marked as AI, ⌘Z undoes it', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await fakeService(page, ['Margin is a ', 'calm place ', 'to write.']);
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+ArrowUp');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+End');
  const selected = await page.evaluate(() => window.getSelection()?.toString() ?? '');
  expect(selected.length).toBeGreaterThan(10);

  await page.keyboard.press('Meta+j');
  const dialog = page.getByRole('dialog', { name: 'Assistant' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('The selection');
  await dialog.getByRole('button', { name: 'Proofread' }).click();
  await expect(dialog.getByLabel('Answer')).toContainText('Margin is a calm place to write.');
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.cm-author-ai')).toHaveText('Margin is a calm place to write.');

  await page.keyboard.press('Meta+z');
  await expect(page.locator('.cm-author-ai')).toHaveCount(0);
  await expect(page.locator('.cm-content')).toContainText(selected);
});
