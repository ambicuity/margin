import { expect, test, type Page } from '@playwright/test';

const followLink = (page: Page, url: string) =>
  page.evaluate(async (href) => {
    const { parseMarginUrl } = await import('/src/lib/urlScheme.ts');
    const { handleMarginLink } = await import('/src/app/urlLinks.ts');
    const link = parseMarginUrl(href);
    if (link) await handleMarginLink(link);
  }, url);

/** The whole document (CodeMirror only draws what is on screen). */
const docText = (page: Page, id: string) =>
  page.evaluate(async (doc) => {
    const { useEditor } = await import('/src/stores/editor.ts');
    return useEditor.getState().texts[doc] ?? '';
  }, id);

test('margin://write appends to a diary only with the token from Settings, and ⌘Z undoes it', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();

  // Without a token nothing changes.
  await followLink(page, 'margin://write?path=Welcome.md&text=Injected&token=0123456789abcdef0123456789abcdef');
  expect(await docText(page, 'Welcome.md')).not.toContain('Injected');

  await page.keyboard.press('Meta+,');
  const create = page.getByRole('button', { name: 'Create Token' });
  // WebKit's automation doesn't scroll the Settings sheet by itself; a person would.
  await create.scrollIntoViewIfNeeded();
  await create.click();
  const token = (await page.locator('.prefs__token').textContent())!.trim();
  expect(token).toMatch(/^[0-9a-f]{32}$/);
  await page.keyboard.press('Escape');

  // The open document changes through the editor.
  await followLink(page, `margin://write?path=Welcome.md&text=${encodeURIComponent('P.S. from Shortcuts')}&token=${token}`);
  expect(await docText(page, 'Welcome.md')).toMatch(/\nP\.S\. from Shortcuts$/);
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+z');
  await expect.poll(() => docText(page, 'Welcome.md')).not.toContain('P.S. from Shortcuts');

  // A new diary, opened afterwards.
  await followLink(page, `margin://write?path=Diary&text=Day%20one&token=${token}&open=1`);
  await expect(page.locator('.cm-content')).toHaveText('Day one');
  await followLink(page, `margin://write?path=Diary.md&text=Day%20two&token=${token}`);
  await expect(page.locator('.cm-line')).toHaveText(['Day one', 'Day two']);
});
