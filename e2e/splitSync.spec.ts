import { expect, test, type Page } from '@playwright/test';

// Roadmap #11: in Split view the preview follows the editor as it scrolls.
const SECTIONS = 40;
const longDoc = Array.from({ length: SECTIONS }, (_, i) =>
  `## Section ${i + 1}\n\n${'A sentence that wraps across the column. '.repeat(8 + (i % 5) * 4)}`).join('\n\n');

/** The section containing the top edge of `container`: the last "Section n"
 *  heading at or above the first visible item (editor line or preview block). */
function topSection(page: Page, container: string, items: string) {
  return page.evaluate(([c, sel]) => {
    const top = document.querySelector(c)!.getBoundingClientRect().top + 4;
    let section = 0;
    for (const el of document.querySelectorAll(sel)) {
      const n = Number(el.textContent?.match(/^#*\s*Section (\d+)$/)?.[1] ?? NaN);
      if (el.getBoundingClientRect().bottom > top) return Number.isNaN(n) ? section : n;
      if (!Number.isNaN(n)) section = n;
    }
    return section;
  }, [container, items] as const);
}

test('Split view: the preview follows the editor while scrolling', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.keyboard.press('Meta+n');
  await page.keyboard.insertText(longDoc);
  await page.keyboard.press('Meta+Shift+p');
  await page.keyboard.type('Split');
  await page.keyboard.press('Enter');
  await expect(page.locator('.doc-pane__body--split')).toBeVisible();
  await expect(page.locator('[data-pv-article] [data-line]').first()).toBeVisible();

  for (const fraction of [0.25, 0.5, 0.8]) {
    await page.locator('.editor-pane__scroll').evaluate((el, f) => { el.scrollTop = (el.scrollHeight - el.clientHeight) * f; }, fraction);
    // CodeMirror renders the lines near the viewport on the next frame after a scroll.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const editor = await topSection(page, '.editor-pane__scroll', '.cm-line');
    expect(editor, `editor at ${fraction}`).toBeGreaterThan(1);
    // The preview catches up on the next frame; wait for it rather than sleeping.
    await expect.poll(async () => Math.abs(await topSection(page, '.preview__desk', '[data-pv-article] > *') - editor),
      { message: `preview follows editor §${editor} at ${fraction}` }).toBeLessThanOrEqual(1);
  }
});
