import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';

// WCAG 2.2 AA audit of each screen, in light and dark.
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function audit(page: Page, label: string) {
  // Measure what users see: let entrance animations settle before sampling colours.
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
    .map((a) => a.finished.catch(() => undefined))));
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = result.violations.map((v) => ({
    id: v.id, impact: v.impact, count: v.nodes.length,
    nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} :: ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`),
  }));
  console.log(`A11Y ${label} ${JSON.stringify(summary)}`);
  for (const v of result.violations.filter((x) => x.id === 'color-contrast')) {
    for (const n of v.nodes) {
      const d = n.any[0]?.data as { fgColor?: string; bgColor?: string; contrastRatio?: number } | undefined;
      console.log(`PAIR ${label} ${d?.fgColor} on ${d?.bgColor} = ${d?.contrastRatio} :: ${n.target.join(' ')}`);
    }
  }
  return result.violations;
}

const SCREENS: [string, (page: Page) => Promise<void>][] = [
  ['main', async () => {}],
  ['settings', async (page) => { await page.keyboard.press('Meta+,'); await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible(); }],
  ['palette', async (page) => { await page.keyboard.press('Meta+Shift+p'); await expect(page.getByRole('combobox')).toBeVisible(); }],
  ['find', async (page) => { await page.locator('.cm-content').focus(); await page.keyboard.press('Meta+f'); await expect(page.getByRole('dialog', { name: 'Find' })).toBeVisible(); }],
  ['view menu', async (page) => { await page.getByRole('button', { name: 'View options' }).click(); await expect(page.getByRole('menu', { name: 'View options' })).toBeVisible(); }],
  // A highlighted menu item (orange row) and the active Preview button.
  ['highlighted menu item', async (page) => {
    await page.getByRole('button', { name: 'New…' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu', { name: 'New' })).toBeVisible();
    await page.getByRole('menuitem', { name: /New Document/ }).focus();
  }],
  ['preview on', async (page) => { await page.keyboard.press('Meta+r'); await expect(page.locator('[data-pv-article]').first()).toBeVisible(); }],
  ['outline', async (page) => { await page.keyboard.press('Meta+3'); await expect(page.getByRole('navigation', { name: 'Outline' })).toBeVisible(); }],
  ['statistics', async (page) => { await page.keyboard.press('Meta+4'); await expect(page.getByRole('group', { name: 'Document' })).toBeVisible(); }],
  ['save smart folder', async (page) => {
    await page.getByRole('textbox', { name: 'Filter' }).fill('#draft');
    await page.getByRole('button', { name: 'Save as Smart Folder' }).click();
    await expect(page.getByRole('dialog', { name: 'Save as Smart Folder' })).toBeVisible();
  }],
  ['assistant', async (page) => {
    await page.evaluate(async () => {
      const { useSettings } = await import('/src/stores/settings.ts');
      useSettings.getState().set({ aiProvider: 'anthropic', aiModel: 'claude-opus-5-5' });
    });
    await page.locator('.cm-content').focus();
    await page.keyboard.press('Meta+j');
    await expect(page.getByRole('dialog', { name: 'Assistant' })).toBeVisible();
  }],
  ['assistant off', async (page) => {
    await page.locator('.cm-content').focus();
    await page.keyboard.press('Meta+j');
    await expect(page.getByRole('button', { name: 'Settings ▸ AI' })).toBeVisible();
  }],
  ['settings ai', async (page) => {
    await page.evaluate(async () => {
      const { useSettings } = await import('/src/stores/settings.ts');
      useSettings.getState().set({ aiProvider: 'custom' });
    });
    await page.keyboard.press('Meta+,');
    await expect(page.getByRole('textbox', { name: 'Service address' })).toBeVisible();
  }],
  ['version history', async (page) => {
    await page.evaluate(async () => {
      const { useEditor } = await import('/src/stores/editor.ts');
      const id = useEditor.getState().activeId!;
      useEditor.getState().setText(id, 'The first draft.');
      await useEditor.getState().saveNow(id);
      useEditor.getState().setText(id, 'A second draft.');
      await useEditor.getState().saveNow(id);
    });
    await page.keyboard.press('Meta+Shift+p');
    await page.keyboard.type('Version History');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Version History' })).toBeVisible();
  }],
  ['export menu', async (page) => {
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Export as' }).or(page.getByRole('menu', { name: 'Export as' }))).toBeVisible();
  }],
  ['lock screen', async (page) => {
    await page.evaluate(async () => {
      const { useLock } = await import('/src/stores/lock.ts');
      useLock.setState({ locked: true, unlocking: true, touchId: true });
    });
    await expect(page.getByRole('dialog').filter({ has: page.locator('#lock-title') })).toBeVisible();
  }],
  ['toast', async (page) => {
    await page.evaluate(async () => {
      const { useView } = await import('/src/stores/view.ts');
      useView.getState().flash('Saved');
    });
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  }],
  ['style pattern error', async (page) => {
    await page.keyboard.press('Meta+,');
    const words = page.getByRole('textbox', { name: /Style check words/ });
    await words.fill('/(broken/');
    await words.blur();
    await expect(page.getByRole('status').filter({ hasText: '/(broken/' })).toBeVisible();
  }],
];

for (const theme of ['light', 'dark']) {
  for (const [name, open] of SCREENS) {
    // Both engines: WebKit is what Margin ships in, Chromium is axe's reference.
    test(`a11y: ${name} (${theme})`, async ({ page }) => {
      await page.goto('/');
      await expect(page.locator('.cm-content')).toBeVisible();
      await page.evaluate(async (t) => {
        const { useSettings } = await import('/src/stores/settings.ts');
        useSettings.getState().set({ appearance: t as 'light' | 'dark' });
      }, theme);
      await open(page);
      const violations = await audit(page, `${name} ${theme}`);
      expect(violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
    });
  }
}

test('keyboard users can leave the editor: Esc, then Tab', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'keyboard model is the same in both engines');
  await page.goto('/');
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await expect(page.locator('.cm-content')).not.toBeFocused();
});

test('Increase Contrast strengthens hairlines and secondary ink', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'media emulation is the same in both engines');
  const read = () => page.evaluate(() => {
    const css = getComputedStyle(document.documentElement);
    return { line: css.getPropertyValue('--line').trim(), muted: css.getPropertyValue('--muted').trim() };
  });
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  const normal = await read();
  await page.emulateMedia({ contrast: 'more' });
  const more = await read();
  expect(more.line).not.toBe(normal.line);
  expect(more.muted).not.toBe(normal.muted);
});

test('Reduce Motion removes movement from sheets', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'media emulation is the same in both engines');
  const sheetMoves = () => page.getByRole('dialog', { name: 'Settings' }).evaluate((el) =>
    el.getAnimations().some((a) => (a.effect as KeyframeEffect).getKeyframes().some((k) => 'transform' in k)));
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.keyboard.press('Meta+,');
  expect(await sheetMoves()).toBe(true);
  await page.keyboard.press('Escape');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('Meta+,');
  expect(await sheetMoves()).toBe(false);
});

// Every macOS accent colour (hue, chroma as Margin caps it), applied the way
// src/app/systemAccent.ts does. Contrast must hold for all of them.
const SYSTEM_ACCENTS: [string, number, number][] = [
  ['red', 25, 0.16], ['orange', 55, 0.16], ['yellow', 95, 0.16], ['green', 145, 0.16],
  ['blue', 255, 0.16], ['purple', 305, 0.16], ['pink', 350, 0.16], ['graphite', 260, 0.005],
];

for (const scheme of ['light', 'dark'] as const) {
  test(`a11y: every system accent keeps contrast (${scheme})`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'axe runs once, in Chromium');
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/');
    await expect(page.locator('.cm-content')).toBeVisible();
    const failures: string[] = [];
    for (const [name, h, c] of SYSTEM_ACCENTS) {
      await page.evaluate(([hue, chroma]) => {
        const root = document.documentElement;
        root.style.setProperty('--sys-accent-h', String(hue));
        root.style.setProperty('--sys-accent-c', String(chroma));
        root.dataset.systemAccent = 'true';
      }, [h, c] as const);
      for (const [screen, open] of [['main', async () => {}], ['palette', async () => {
        await page.keyboard.press('Meta+Shift+p');
        await expect(page.getByRole('combobox')).toBeVisible();
      }]] as const) {
        await open();
        const violations = await audit(page, `${name} ${screen} ${scheme}`);
        if (violations.some((v) => v.impact === 'critical' || v.impact === 'serious')) failures.push(`${name} ${screen}`);
        if (screen === 'palette') await page.keyboard.press('Escape');
      }
    }
    expect(failures).toEqual([]);
  });
}

test('a control without its own focus style gets the accent ring, not the browser default', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'computed styles are the same in both engines');
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  await page.keyboard.press('Meta+,');
  const bigger = page.getByRole('button', { name: 'Bigger text' });
  await bigger.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  const outline = await bigger.evaluate((el) => {
    const css = getComputedStyle(el);
    return { style: css.outlineStyle, color: css.outlineColor, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() };
  });
  expect(outline.style).toBe('solid');
  const probe = await page.evaluate((accent) => {
    const el = document.createElement('div');
    el.style.color = accent;
    document.body.append(el);
    const value = getComputedStyle(el).color;
    el.remove();
    return value;
  }, outline.accent);
  expect(outline.color).toBe(probe);
});
