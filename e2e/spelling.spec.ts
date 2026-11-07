import { test, expect, type Page } from '@playwright/test';

/** Stands in for macOS's checker (the browser build has none). */
async function fakeChecker(page: Page) {
  await page.evaluate(async () => {
    const tc = await import('/src/lib/text/textCheck.ts');
    const w = window as unknown as { __learned: string[] };
    w.__learned = [];
    tc.setTextCheckForTests({
      check: async (items, grammar) => items.map(({ text }) => {
        const out: { from: number; to: number; kind: 'spelling' | 'grammar'; message: string | null; corrections: string[] }[] = [];
        for (const word of ['sentance', 'Tauri']) {
          const at = text.indexOf(word);
          if (at >= 0 && !w.__learned.includes(word)) out.push({ from: at, to: at + word.length, kind: 'spelling', message: null, corrections: [] });
        }
        const g = text.indexOf('She have');
        if (grammar && g >= 0) out.push({ from: g + 4, to: g + 8, kind: 'grammar', message: 'The verb doesn’t agree with “She”.', corrections: ['has'] });
        return out;
      }),
      guesses: async (word) => (word === 'sentance' ? ['sentence', 'sentience'] : []),
      learn: async (word) => { w.__learned.push(word); },
      ignore: async () => undefined,
    });
    const { useSettings } = await import('/src/stores/settings.ts');
    useSettings.getState().set({ spell: true, grammar: true });
    const { useEditor } = await import('/src/stores/editor.ts');
    useEditor.getState().setText(useEditor.getState().activeId!, 'A sentance about Tauri.\n\nShe have cats.');
  });
}

const docText = (page: Page) => page.evaluate(async () => {
  const { getEditorHandle } = await import('/src/features/document/editorRef.ts');
  return getEditorHandle()!.view!.state.doc.toString();
});

test('right-click a misspelling: pick a suggestion; Learn Spelling clears a name; grammar offers its fix', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await fakeChecker(page);
  const word = page.locator('.cm-spelling', { hasText: 'sentance' });
  await expect(word).toBeVisible();
  await expect(page.locator('.cm-grammar')).toHaveText('have');

  await word.click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'sentence', exact: true })).toBeVisible();
  await page.getByRole('menuitem', { name: 'sentence', exact: true }).click();
  await expect.poll(() => docText(page)).toBe('A sentence about Tauri.\n\nShe have cats.');

  await page.locator('.cm-spelling', { hasText: 'Tauri' }).click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'No Guesses Found' })).toBeDisabled();
  await page.getByRole('menuitem', { name: 'Learn Spelling' }).click();
  await expect(page.locator('.cm-spelling')).toHaveCount(0);

  await page.locator('.cm-grammar').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: /doesn’t agree/ })).toBeDisabled();
  await page.getByRole('menuitem', { name: 'has', exact: true }).click();
  await expect.poll(() => docText(page)).toBe('A sentence about Tauri.\n\nShe has cats.');
});
