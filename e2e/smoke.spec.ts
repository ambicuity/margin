import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  // Everything that is not the local test server is blocked: the app must still work.
  await page.route((url) => !url.href.startsWith(baseURL!), (route) => route.abort('internetdisconnected'));
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
});

test('loads offline with the welcome library', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Recents' })).toBeVisible();
  await expect(page.locator('.cm-content')).toContainText('Welcome to Margin');
  // The app opens ready to type.
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('typing updates the word count and the preview renders headings', async ({ page }) => {
  await page.keyboard.press('Meta+n');
  // A new document puts the caret in the editor, so typing works without a click.
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.type('# Smoke heading\n\nSome ~~gone~~ text here.');
  await expect(page.getByText(/^\d+ words/)).toBeVisible();
  await page.keyboard.press('Meta+r');
  await expect(page.locator('[data-pv-article] h1')).toHaveText('Smoke heading');
  await expect(page.locator('[data-pv-article] del')).toHaveText('gone');
  await page.keyboard.press('Meta+r');
});

test('command palette opens and runs a command', async ({ page }) => {
  await page.keyboard.press('Meta+Shift+p');
  const input = page.getByPlaceholder('Search commands, documents and text…');
  await expect(input).toBeVisible();
  await input.fill('sidebar');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('sidebar')).toBeHidden();
  await page.keyboard.press('Meta+1');
  await expect(page.getByTestId('sidebar')).toBeVisible();
});

test('Open Quickly leaves the caret in the chosen document', async ({ page }) => {
  await page.keyboard.press('Meta+o');
  await page.keyboard.type('Typography');
  await page.keyboard.press('Enter');
  await expect(page.locator('.cm-content')).toContainText('Most of what we read');
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('after a full-page preview, new documents and leaving the preview return to the editor', async ({ page }) => {
  await page.keyboard.press('Meta+r');
  await expect(page.locator('[data-pv-article]').first()).toBeVisible();
  await page.keyboard.press('Meta+n');
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.type('Typed straight away');
  await page.keyboard.press('Meta+r');
  await page.keyboard.press('Meta+r');
  await expect(page.locator('.cm-content')).toBeFocused();
  await expect(page.locator('.cm-content')).toContainText('Typed straight away');
});

/**
 * A primary click at page coordinates. Playwright's WebKit mouse lands at skewed
 * coordinates on this Mac (see README), so in WebKit the same DOM events are
 * dispatched on the element under the point: Margin's real handlers still run.
 */
async function clickAt(page: Page, browserName: string, x: number, y: number): Promise<void> {
  if (browserName !== 'webkit') {
    await page.mouse.click(x, y);
    return;
  }
  await page.evaluate(([px, py]) => {
    const target = document.elementFromPoint(px, py);
    if (!target) throw new Error(`nothing at ${px},${py}`);
    for (const type of ['mousedown', 'mouseup', 'click']) {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: px, clientY: py }));
    }
  }, [x, y] as const);
}

test('clicking the empty space below a short document puts the caret in it', async ({ page, browserName }) => {
  await page.keyboard.press('Meta+n');
  // Take focus out of the editor, so only the click can put it back.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await expect(page.locator('.cm-content')).not.toBeFocused();
  const box = await page.locator('.editor-pane').boundingBox();
  await clickAt(page, browserName, box!.x + box!.width / 2, box!.y + box!.height - 40);
  await page.keyboard.type('from a click');
  await expect(page.locator('.cm-content')).toContainText('from a click');
});

test('floating panels hide the text behind them even without background blur', async ({ page }) => {
  // WebKit can leave separately composited layers (the blinking cursor, spelling marks)
  // out of backdrop blur, so panels must be nearly opaque on their own.
  for (const theme of ['light', 'dark']) {
    await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
    await page.keyboard.press('Meta+,');
    const dialog = page.getByRole('dialog', { name: 'Settings' });
    await expect(dialog).toBeVisible();
    const alpha = await dialog.evaluate((el) => {
      const m = getComputedStyle(el).backgroundColor.match(/rgba?\(([^)]+)\)/);
      const parts = m ? m[1].split(',').map(Number) : [];
      return parts.length === 4 ? parts[3] : 1;
    });
    expect(alpha, theme).toBeGreaterThanOrEqual(0.9);
    await page.keyboard.press('Escape');
  }
});

test('Settings takes keyboard focus and gives it back to the editor on close', async ({ page }) => {
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+,');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cm-content')).toBeFocused();
});

test('distraction free shows only the text and Esc restores the layout', async ({ page }) => {
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Meta+Shift+Enter');
  await expect(page.getByTestId('sidebar')).toBeHidden();
  await expect(page.getByTestId('list')).toBeHidden();
  await expect(page.getByTestId('doc-header')).toBeHidden();
  await expect(page.locator('.cm-content')).toBeFocused();
  await page.keyboard.type(' Still writing.');
  await expect(page.locator('.cm-content')).toContainText('Still writing.');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('sidebar')).toBeVisible();
  await expect(page.getByTestId('list')).toBeVisible();
  await expect(page.getByTestId('doc-header')).toBeVisible();
});

test('a file dropped beside the text is imported and the app stays put', async ({ page }) => {
  await page.locator('.cm-content').focus();
  const url = page.url();
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'drop-test.png', { type: 'image/png' }));
    const target = document.querySelector('.doc-pane') as HTMLElement;
    const at = { bubbles: true, cancelable: true, dataTransfer: data, clientX: 20, clientY: 300 };
    target.dispatchEvent(new DragEvent('dragover', at));
    target.dispatchEvent(new DragEvent('drop', at));
  });
  await expect(page.locator('.cm-content')).toContainText('/drop-test.png');
  expect(page.url()).toBe(url);
});

/** Drops a file with the given name on the middle of the editor line containing `lineText`. */
async function dropOnLine(page: Page, lineText: string, fileName: string): Promise<void> {
  const box = await page.locator('.cm-line', { hasText: lineText }).first().boundingBox();
  await page.evaluate(([name, x, y]) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array([71, 73, 70, 56])], name, { type: 'image/gif' }));
    const target = document.elementFromPoint(x, y)!;
    const at = { bubbles: true, cancelable: true, dataTransfer: data, clientX: x, clientY: y };
    target.dispatchEvent(new DragEvent('dragover', at));
    target.dispatchEvent(new DragEvent('drop', at));
  }, [fileName, box!.x + box!.width / 2, box!.y + box!.height / 2] as const);
}

test('an image dropped on the text goes where it was dropped, every time', async ({ page }) => {
  // The caret starts at the top: the drop point, not the caret, decides.
  await page.keyboard.press('Meta+ArrowUp');
  const lines = () => page.locator('.cm-line').allTextContents();

  await dropOnLine(page, 'Press ⌘D to dim', 'first.gif');
  await expect(page.locator('.cm-content')).toContainText('/first.gif');
  let text = await lines();
  const focusLine = text.findIndex((l) => l.startsWith('Press ⌘D to dim'));
  expect(text[focusLine + 1]).toBe('/first.gif');

  // A second drop elsewhere lands there too (it used to go to the top).
  await dropOnLine(page, 'Don’t worry about format', 'second.gif');
  await expect(page.locator('.cm-content')).toContainText('/second.gif');
  text = await lines();
  const startLine = text.findIndex((l) => l.startsWith('Don’t worry about format'));
  expect(text[startLine + 1]).toBe('/second.gif');
  expect(text[0]).not.toContain('.gif');

  // Typing continues right after the last image, not at the top.
  await page.keyboard.type('caption');
  text = await lines();
  expect(text[text.indexOf('/second.gif') + 1]).toBe('caption');
});

/** Fires a file drag event of `type` at the middle of the editor line containing `lineText`. */
async function dragEventOnLine(page: Page, type: 'dragover' | 'dragleave', lineText: string): Promise<void> {
  const box = await page.locator('.cm-line', { hasText: lineText }).first().boundingBox();
  await page.evaluate(([kind, x, y]) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array([71, 73, 70, 56])], 'x.gif', { type: 'image/gif' }));
    const target = document.elementFromPoint(x, y)!;
    target.dispatchEvent(new DragEvent(kind, { bubbles: true, cancelable: true, dataTransfer: data, clientX: x, clientY: y, relatedTarget: kind === 'dragleave' ? document.body : null }));
  }, [type, box!.x + box!.width / 2, box!.y + box!.height / 2] as const);
}

test('while an image is dragged over the text, a line shows where it will go', async ({ page }) => {
  const marker = page.locator('.cm-drop-before, .cm-drop-after');
  await dragEventOnLine(page, 'dragover', 'Press ⌘D to dim');
  await expect(marker).toHaveCount(1);
  const lines = await page.locator('.cm-line').allTextContents();
  const next = lines[lines.findIndex((l) => l.startsWith('Press ⌘D to dim')) + 1];
  await expect(page.locator('.cm-drop-before')).toHaveText(next!);

  await dragEventOnLine(page, 'dragleave', 'Press ⌘D to dim');
  await expect(marker).toHaveCount(0);

  await dragEventOnLine(page, 'dragover', 'Press ⌘D to dim');
  await expect(marker).toHaveCount(1);
  await dropOnLine(page, 'Press ⌘D to dim', 'marked.gif');
  await expect(page.locator('.cm-content')).toContainText('/marked.gif');
  await expect(marker).toHaveCount(0);
});

test('library menus open just below their button and nothing shows through them', async ({ page }) => {
  await page.getByRole('button', { name: 'New…' }).focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'New' });
  await expect(menu).toBeVisible();
  const trigger = await page.getByRole('button', { name: 'New…' }).boundingBox();
  const box = (await menu.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(trigger!.y + trigger!.height);
  expect(box.y).toBeLessThan(trigger!.y + trigger!.height + 20);
  expect(box.width).toBeGreaterThanOrEqual(200);
  const topIsMenu = await page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    return !!el?.closest('[role="menu"]');
  }, [box.x + box.width / 2, box.y + box.height / 2]);
  expect(topIsMenu).toBe(true);
});

test('the Commands hint fades while typing and returns when the pointer moves', async ({ page }) => {
  const hint = page.getByRole('button', { name: '⇧⌘P Commands' });
  await page.mouse.move(400, 400);
  await expect(hint).toHaveCSS('opacity', '1');
  await page.locator('.cm-content').focus();
  await page.keyboard.press('End');
  await page.keyboard.type('x');
  await expect(hint).toHaveCSS('opacity', '0');
  await page.mouse.move(420, 430);
  await expect(hint).toHaveCSS('opacity', '1');
  await page.keyboard.press('Backspace');
});
