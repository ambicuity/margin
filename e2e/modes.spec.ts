import { test, expect, type Page } from '@playwright/test';

const DOC = [
  '# Field notes',
  '',
  'The first sentence is short. The second sentence is very, very long and it rambles on. The third one ends here.',
  '',
  'A paragraph with a hard break',
  'continues on this line. And then a new sentence',
  'runs over the break.',
  '',
  '- A list item that is basically fine.',
  '- Another item at the end of the day.',
  '',
  'Last paragraph, quickly and quietly written.',
].join('\n');

const set = (page: Page, patch: Record<string, unknown>) => page.evaluate(async (p) => {
  const { useSettings } = await import('/src/stores/settings.ts');
  useSettings.getState().set(p);
}, patch);

const reset = { focusOn: false, typewriter: false, syntaxOn: false, styleCheck: false, authorsHidden: false,
  syntaxKinds: ['adj', 'noun', 'adv', 'verb', 'conj'], styleKinds: ['fillers', 'cliches', 'redundancies', 'custom'],
  hiddenAuthors: ['reference'], focusUnit: 'sentence' };

/** Text of lines/marks NOT dimmed. */
const undimmed = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  for (const line of Array.from(document.querySelectorAll('.cm-line'))) {
    if (line.classList.contains('cm-dim')) continue;
    let text = '';
    const walk = (n: Node, dim: boolean) => {
      if (n.nodeType === 3) { if (!dim) text += n.nodeValue; return; }
      const el = n as HTMLElement;
      const d = dim || el.classList?.contains('cm-dim');
      n.childNodes.forEach((c) => walk(c, d));
    };
    walk(line, false);
    if (text.trim()) out.push(text.trim());
  }
  return out;
});
const marks = (page: Page, cls: string) => page.locator(`.${cls}`).allTextContents();

async function place(page: Page, text: string) {
  const pos = DOC.indexOf(text);
  await page.evaluate(async (p) => {
    const { getEditorHandle } = await import('/src/features/document/editorRef.ts');
    const view = getEditorHandle()!.view!;
    view.dispatch({ selection: { anchor: p } });
    view.focus();
  }, pos);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.evaluate(async (t) => {
    const { useEditor } = await import('/src/stores/editor.ts');
    useEditor.getState().setText(useEditor.getState().activeId!, t);
  }, DOC);
  await set(page, reset);
});

test('Focus: sentence and paragraph follow Markdown blocks, line breaks and selections', async ({ page }) => {
  await set(page, { focusOn: true, focusUnit: 'sentence' });
  await place(page, 'second sentence');
  await expect.poll(() => undimmed(page)).toEqual(['The second sentence is very, very long and it rambles on.']);
  await place(page, 'And then a new');
  await expect.poll(() => undimmed(page)).toEqual(['And then a new sentence', 'runs over the break.']);
  await place(page, 'basically');
  await expect.poll(() => undimmed(page)).toEqual(['- A list item that is basically fine.']);

  await set(page, { focusUnit: 'paragraph' });
  await place(page, 'continues on');
  await expect.poll(() => undimmed(page)).toEqual(['A paragraph with a hard break', 'continues on this line. And then a new sentence', 'runs over the break.']);

  await page.locator('.cm-line', { hasText: 'Last paragraph' }).click();
  await expect.poll(() => undimmed(page)).toEqual(['Last paragraph, quickly and quietly written.']);
  await set(page, { focusOn: false });
  await expect(page.locator('.cm-dim')).toHaveCount(0);
});

test('Show Syntax colours words, never Markdown signs, and each class switches on its own', async ({ page }) => {
  await set(page, { syntaxOn: true });
  await expect.poll(() => marks(page, 'cm-pos-adv')).toEqual(expect.arrayContaining(['quickly', 'quietly', 'basically']));
  const all = (await page.locator('[class*="cm-pos-"]').allTextContents()).join(' ');
  expect(all).not.toMatch(/#|(^|\s)-(\s|$)/);
  await set(page, { syntaxKinds: ['adv'] });
  await expect(page.locator('.cm-pos-noun')).toHaveCount(0);
  await set(page, { syntaxOn: false });
  await expect(page.locator('[class*="cm-pos-"]')).toHaveCount(0);
});

test('Style Check marks each category and the writer’s own words', async ({ page }) => {
  await set(page, { styleCheck: true, styleCustom: ['rambles'] });
  await expect.poll(() => marks(page, 'cm-style-filler')).toEqual(['very', 'very', 'basically']);
  expect(await marks(page, 'cm-style-cliche')).toEqual(['at the end of the day']);
  expect(await marks(page, 'cm-style-custom')).toEqual(['rambles']);
  await set(page, { styleCheck: false });
  await expect(page.locator('[class*="cm-style-"]')).toHaveCount(0);
});

test('all modes together: one sentence lit and settled dim, the rest still marked', async ({ page }) => {
  await set(page, { focusOn: true, syntaxOn: true, styleCheck: true, typewriter: true });
  await place(page, 'second sentence');
  await expect.poll(() => undimmed(page)).toEqual(['The second sentence is very, very long and it rambles on.']);
  const line = page.locator('.cm-line', { hasText: 'continues on this line' });
  await expect.poll(() => line.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(0.5);
  await expect(page.locator('.cm-style-filler').first()).toBeAttached();
});

test('Zen (⇧⌘↩) hides the panels and brings them back', async ({ page }) => {
  const view = () => page.evaluate(async () => {
    const { useView } = await import('/src/stores/view.ts');
    const s = useView.getState();
    return { zen: s.zen, sidebar: s.sidebar, list: s.list };
  });
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+Shift+Enter');
  await expect.poll(view).toEqual({ zen: true, sidebar: false, list: false });
  await page.keyboard.press('Meta+Shift+Enter');
  await expect.poll(view).toEqual({ zen: false, sidebar: true, list: true });
});
