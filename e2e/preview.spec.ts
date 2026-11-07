import { test, expect, type Page } from '@playwright/test';

const DOC = `# Preview

See [the tables](#tables) and the note.[^1] Some <u>underlined</u> and H<sub>2</sub>O.

<div>Words in an HTML block.</div>

<script>window.__ran = true</script>

- [ ] A task

## Tables

| Left | Centre | Right |
|:--|:-:|--:|
| a | b | c |

${'Filler paragraph to make the page long enough to scroll. '.repeat(40)}

[^1]: The note at the end.
`;

async function preview(page: Page, scheme: 'light' | 'dark' = 'light') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.evaluate(async (text) => {
    const { useEditor } = await import('/src/stores/editor.ts');
    useEditor.getState().setText(useEditor.getState().activeId!, text);
  }, DOC);
  await page.keyboard.press('Meta+r');
  const article = page.locator('[data-pv-article]');
  await expect(article).toContainText('The note at the end.');
  return article;
}

test('tables keep their alignment; HTML keeps its words and safe tags, never scripts', async ({ page }) => {
  const article = await preview(page);
  const align = await article.locator('th').evaluateAll((cells) => cells.map((c) => getComputedStyle(c).textAlign));
  expect(align).toEqual(['left', 'center', 'right']);
  await expect(article).toContainText('Words in an HTML block.');
  await expect(article.locator('u')).toHaveText('underlined');
  await expect(article.locator('sub')).toHaveText('2');
  expect(await page.evaluate(() => (window as unknown as { __ran?: boolean }).__ran ?? false)).toBe(false);
});

test('links to a heading and to a footnote scroll the preview there', async ({ page }) => {
  const article = await preview(page);
  const desk = page.locator('.preview__desk');
  await article.locator('a[href="#tables"]').click();
  await expect.poll(() => desk.evaluate((d) => d.scrollTop)).toBeGreaterThan(50);
  await desk.evaluate((d) => { d.scrollTop = 0; });
  await article.locator('a[data-footnote-ref], sup a').first().click();
  await expect.poll(() => article.locator('li[id$="fn-1"]').evaluate((li) => {
    const r = li.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight;
  })).toBe(true);
});

test('in Dark Mode the PDF pages are paper: their task boxes draw light', async ({ page }) => {
  await preview(page, 'dark');
  await page.getByRole('radio', { name: 'PDF' }).click();
  await expect.poll(() => page.locator('.preview__desk').evaluate((d) => getComputedStyle(d).colorScheme)).toBe('light');
});

test('Split opens level with the editor: both at the top', async ({ page }) => {
  await preview(page);
  await page.getByRole('radio', { name: 'Split' }).click();
  await page.waitForTimeout(500);
  expect(await page.locator('.preview__desk').evaluate((d) => d.scrollTop)).toBe(0);
});
