import { expect, test } from '@playwright/test';

// The phone layout (src/features/shell/stack.ts): Places → Documents → Document,
// one screen at a time, on an iPhone-sized, touch screen.
test.use({ viewport: { width: 393, height: 852 }, hasTouch: true });

test('iPhone: one screen at a time, Places → Documents → Document and back', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'iOS is WebKit');
  await page.goto('/');
  const list = page.getByTestId('list');
  const main = page.getByTestId('main');
  const sidebar = page.getByTestId('sidebar');

  // Opening a document shows it, alone and full width.
  await list.getByText('Typography is the interface').tap();
  await expect(main).toBeVisible();
  await expect(list).toBeHidden();
  await expect(sidebar).toBeHidden();
  const box = await main.boundingBox();
  expect(box!.width).toBeGreaterThan(380);

  // Back goes to the documents…
  await main.getByRole('button', { name: /^Back to / }).tap();
  await expect(list).toBeVisible();
  await expect(main).toBeHidden();

  // …and from the top of the library, back again shows the places.
  await list.getByRole('button', { name: 'Back to Locations' }).tap();
  await expect(sidebar).toBeVisible();
  await expect(list).toBeHidden();
  // No sidebar to hide on a phone.
  await expect(sidebar.getByRole('button', { name: 'Hide sidebar' })).toHaveCount(0);

  // Choosing a place shows its documents.
  await sidebar.getByRole('button', { name: 'Recents' }).tap();
  await expect(list).toBeVisible();
  await expect(list.getByRole('heading', { name: 'Recents' })).toBeVisible();
});

test('iPhone: tapping the document that is already open shows it too', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'iOS is WebKit');
  await page.goto('/');
  const list = page.getByTestId('list');
  await list.locator('[data-row="Welcome.md"]').tap();
  await expect(page.getByTestId('main')).toBeVisible();
  await page.getByTestId('main').getByRole('button', { name: /^Back to / }).tap();
  await list.locator('[data-row="Welcome.md"]').tap();
  await expect(page.getByTestId('main')).toBeVisible();
});

test('iPhone: inside a folder, back climbs to the enclosing folder first', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'iOS is WebKit');
  await page.goto('/');
  const list = page.getByTestId('list');
  await list.getByText('Research', { exact: true }).tap();
  await expect(list.getByRole('heading', { name: 'Research' })).toBeVisible();
  // Back names the folder it climbs to, as in Files.
  await list.getByRole('button', { name: 'Back to mock' }).tap();
  await expect(list.getByRole('button', { name: 'Back to Locations' })).toBeVisible();
});

test('a wide window keeps the Mac’s columns', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'one engine is enough');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('sidebar')).toBeVisible();
  await expect(page.getByTestId('list')).toBeVisible();
  await expect(page.getByTestId('main')).toBeVisible();
});

test.describe('iPhone: touch and keyboard', () => {
  test.skip(({ browserName }) => browserName !== 'webkit', 'iOS is WebKit');

  test('opens without the keyboard: nothing is focused at launch', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('list')).toBeVisible();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.activeElement?.closest('.cm-content') !== null)).toBe(false);
  });

  test('with the keyboard up, the markup bar replaces the toolbar and formats without taking focus', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('list').locator('[data-row="Welcome.md"]').tap();
    await page.locator('.cm-content').tap();
    await page.evaluate(async () => {
      const { useKeyboard } = await import('/src/features/shell/keyboard.ts');
      useKeyboard.setState({ open: true, inset: 336 });
    });
    const bar = page.getByRole('toolbar', { name: 'Format' });
    await expect(bar).toBeVisible();
    await expect(page.getByRole('toolbar', { name: 'Document' })).toHaveCount(0);
    // Select a word and make it bold from the bar.
    await page.evaluate(async () => {
      const { getEditorHandle } = await import('/src/features/document/editorRef.ts');
      const view = getEditorHandle()!.view!;
      const at = view.state.doc.toString().indexOf('quiet');
      view.dispatch({ selection: { anchor: at, head: at + 'quiet'.length } });
      view.focus();
    });
    await bar.getByRole('button', { name: 'Bold' }).tap();
    expect(await page.evaluate(async () => {
      const { getEditorHandle } = await import('/src/features/document/editorRef.ts');
      return getEditorHandle()!.view!.state.doc.toString().includes('**quiet**');
    })).toBe(true);
    expect(await page.evaluate(() => document.activeElement?.closest('.cm-content') !== null)).toBe(true);
    await bar.getByRole('button', { name: 'Undo' }).tap();
    expect(await page.evaluate(async () => {
      const { getEditorHandle } = await import('/src/features/document/editorRef.ts');
      return getEditorHandle()!.view!.state.doc.toString().includes('**quiet**');
    })).toBe(false);
  });

  test('a long press on a document opens its menu', async ({ page }) => {
    await page.goto('/');
    const row = page.getByTestId('list').locator('[data-row="Welcome.md"]');
    const box = (await row.boundingBox())!;
    const at = { clientX: box.x + 40, clientY: box.y + 20, pointerType: 'touch', bubbles: true };
    await row.dispatchEvent('pointerdown', at);
    await page.waitForTimeout(650);
    await row.dispatchEvent('pointerup', at);
    await expect(page.getByRole('menuitem', { name: 'Move to Trash' })).toBeVisible();
  });

  test('swiping a document left with a finger shows the Trash button', async ({ page }) => {
    await page.goto('/');
    const wrap = page.getByTestId('list').locator('.lib-swipe', { has: page.locator('[data-row="Welcome.md"]') });
    const box = (await wrap.boundingBox())!;
    const y = box.y + 20;
    await wrap.dispatchEvent('pointerdown', { clientX: box.x + 300, clientY: y, pointerType: 'touch', pointerId: 1, bubbles: true });
    for (const x of [290, 270, 240, 210]) {
      await wrap.dispatchEvent('pointermove', { clientX: box.x + x, clientY: y, pointerType: 'touch', pointerId: 1, bubbles: true });
    }
    await wrap.dispatchEvent('pointerup', { clientX: box.x + 210, clientY: y, pointerType: 'touch', pointerId: 1, bubbles: true });
    await expect(wrap.getByRole('button', { name: 'Move “Welcome.md” to Trash' })).toBeVisible();
    // The lift that ended the swipe didn't open the document.
    await expect(page.getByTestId('list')).toBeVisible();
  });

  test('the toolbar’s menus open fully on screen (Export sits near the left edge)', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('list').locator('[data-row="Welcome.md"]').tap();
    await page.getByRole('toolbar', { name: 'Document' }).getByRole('button', { name: 'Export' }).tap();
    const menu = page.locator('.popover').filter({ hasText: 'Markdown' });
    await expect(menu).toBeVisible();
    const box = (await menu.boundingBox())!;
    const width = page.viewportSize()!.width;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    // Each export is reachable with a tap.
    await expect(menu.getByRole('menuitem', { name: /Word/ })).toBeInViewport();
  });

  test('Settings fill the screen and nothing in them runs off the edge', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('list').getByRole('button', { name: 'Back to Locations' }).tap();
    await page.getByTestId('sidebar').getByRole('button', { name: 'Settings' }).tap();
    const sheet = page.getByRole('dialog', { name: 'Settings' });
    await expect(sheet).toBeVisible();
    const width = page.viewportSize()!.width;
    // Layout width (the sheet's pop-in animation scales it for a moment).
    expect(await sheet.evaluate((el) => (el as HTMLElement).offsetWidth)).toBe(width);
    // Every row's controls fit inside the sheet (long choices scroll inside their own row).
    const overflowing = await sheet.evaluate((el) => {
      const right = el.getBoundingClientRect().right;
      return [...el.querySelectorAll('.prefs__row')]
        .filter((row) => row.getBoundingClientRect().right > right + 0.5 || row.scrollWidth > row.clientWidth + 1)
        .map((row) => row.textContent?.slice(0, 30));
    });
    expect(overflowing).toEqual([]);
    // No label is squeezed beside a wide control: it keeps a readable width (or the control wraps under it).
    const squeezed = await sheet.evaluate((el) => [...el.querySelectorAll('.prefs__row > .prefs__text, .prefs__row > .prefs__label')]
      .filter((text) => text.getBoundingClientRect().width < 150)
      .map((text) => text.textContent?.slice(0, 30)));
    expect(squeezed).toEqual([]);
  });

  test('Find and Replace are a tap away in the toolbar', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('list').locator('[data-row="Welcome.md"]').tap();
    await page.getByRole('toolbar', { name: 'Document' }).getByRole('button', { name: 'Search' }).tap();
    const find = page.getByRole('dialog', { name: 'Find' });
    await expect(find).toBeVisible();
    await expect(find.getByRole('button', { name: /Replace/ }).first()).toBeAttached();
  });

  test('hashtag and Smart Folder lists keep their sort options (in the More menu) on the phone; Recents stays newest first', async ({ page }) => {
    await page.goto('/');
    const list = page.getByTestId('list');
    await list.getByRole('button', { name: 'Back to Locations' }).tap();
    await page.getByTestId('sidebar').getByRole('button', { name: /^draft/ }).tap();
    await list.getByRole('button', { name: 'More' }).tap();
    await expect(page.getByRole('menuitem', { name: 'Date Modified' })).toBeVisible();
    await page.keyboard.press('Escape');
    await list.getByRole('button', { name: 'Back to Locations' }).tap();
    await page.getByTestId('sidebar').getByRole('button', { name: 'Recents' }).tap();
    // Recents means "most recently edited": there is nothing else to sort it by.
    await expect(list.getByRole('heading', { name: 'Recents' })).toBeVisible();
    await expect(list.getByRole('button', { name: 'More' })).toHaveCount(0);
  });
});

test('iPhone lists look like iOS: large title, compose button, titles without .md', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'iOS is WebKit');
  await page.goto('/');
  const list = page.getByTestId('list');
  await expect(list.getByRole('heading', { name: 'mock', level: 2 })).toBeVisible();
  await expect(list.locator('[data-row="Welcome.md"] .lib-row__name')).toHaveText('Welcome');
  // New Document is the compose button at the bottom; it opens a new document.
  await list.getByRole('button', { name: 'New Document' }).tap();
  await expect(page.getByTestId('main')).toBeVisible();
});

test('iPhone: glass buttons answer the finger like a droplet, and still work', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'iOS is WebKit');
  await page.goto('/');
  const more = page.getByTestId('list').getByRole('button', { name: 'More' });
  const box = (await more.boundingBox())!;
  await more.dispatchEvent('pointerdown', { pointerType: 'touch', bubbles: true, clientX: box.x + 10, clientY: box.y + 10 });
  await expect(more).toHaveAttribute('data-pressed', '');
  await expect.poll(() => more.evaluate((n) => new DOMMatrix(getComputedStyle(n).transform).a)).toBeGreaterThan(1.1);
  await more.dispatchEvent('pointerup', { pointerType: 'touch', bubbles: true });
  await expect(more).not.toHaveAttribute('data-pressed');
  // A real tap opens its menu.
  await more.tap();
  await expect(page.getByRole('menuitem', { name: 'New Folder' })).toBeVisible();
});
