import { test, expect, type Page } from '@playwright/test';

// Keystroke latency at the spec's 100,000-word target, measured from keydown
// to the second animation frame after it (the frame that shows the change).
const WORDS = 100_000;
const KEYS = 100;
const P95_BUDGET_MS = 50;

function bigDocument(words: number): string {
  const sentence = 'The quiet river ran past the old mill while [[Earth]] notes and #draft ideas gathered slowly. ';
  const perSentence = sentence.split(/\s+/).filter(Boolean).length;
  const paragraphs: string[] = [];
  let count = 0;
  for (let p = 0; count < words; p += 1) {
    if (p % 20 === 0) paragraphs.push(`## Chapter ${p / 20 + 1}`);
    paragraphs.push(sentence.repeat(6).trim());
    count += perSentence * 6;
  }
  return `# A very long manuscript\n\n${paragraphs.join('\n\n')}\n`;
}

async function openDoc(page: Page, words: number): Promise<void> {
  await page.evaluate(async (text) => {
    const { getBackend } = await import('/src/lib/backend/index.ts');
    const { useLibrary } = await import('/src/stores/library.ts');
    const { useEditor } = await import('/src/stores/editor.ts');
    const node = await getBackend().createFile('', 'Manuscript.md');
    await getBackend().writeFile(node.id, text);
    await useLibrary.getState().refresh();
    await useEditor.getState().open(node.id);
  }, bigDocument(words));
  await expect(page.locator('.cm-content')).toContainText('A very long manuscript');
}

async function setMode(page: Page, mode: string): Promise<void> {
  await page.evaluate(async (m) => {
    const { useSettings } = await import('/src/stores/settings.ts');
    const { useView } = await import('/src/stores/view.ts');
    if (m === 'preview') useView.getState().set({ preview: true, layout: 'split' });
    if (m === 'style') useSettings.getState().set({ styleCheck: true, syntaxOn: true });
    if (m === 'focus') useSettings.getState().set({ focusOn: true, focusUnit: 'sentence', typewriter: true });
    if (m === 'outline') useView.getState().set({ inspector: 'outline' });
    if (m === 'statistics') useView.getState().set({ inspector: 'statistics' });
  }, mode);
}

async function measureTyping(page: Page): Promise<number[]> {
  await page.keyboard.press('Meta+ArrowDown');
  await page.evaluate(() => {
    const w = window as unknown as { __lat: number[] };
    w.__lat = [];
    window.addEventListener('keydown', () => {
      const t0 = performance.now();
      requestAnimationFrame(() => requestAnimationFrame(() => w.__lat.push(performance.now() - t0)));
    }, { capture: true });
  });
  for (let i = 0; i < KEYS; i += 1) {
    await page.keyboard.press(i % 6 === 5 ? 'Space' : 'KeyA');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
  return page.evaluate(() => (window as unknown as { __lat: number[] }).__lat);
}

const pct = (xs: number[], p: number): number => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];

const CASES: [number, string][] = [[100, 'baseline'], [WORDS, 'plain'], [WORDS, 'preview'], [WORDS, 'style'], [WORDS, 'focus'], [WORDS, 'outline'], [WORDS, 'statistics']];

for (const [words, mode] of CASES) {
  test(`typing at ${words.toLocaleString()} words stays responsive (${mode})`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/');
    await expect(page.locator('.cm-content')).toBeVisible();
    await openDoc(page, words);
    await setMode(page, mode);
    await page.locator('.cm-content').focus();
    const lat = await measureTyping(page);
    const summary = { words, mode, p50: pct(lat, 0.5).toFixed(1), p95: pct(lat, 0.95).toFixed(1), max: Math.max(...lat).toFixed(1) };
    console.log(`PERF ${JSON.stringify(summary)}`);
    expect(lat.length).toBe(KEYS);
    expect(pct(lat, 0.95)).toBeLessThan(P95_BUDGET_MS);
    if (mode === 'preview') {
      // The worker-rendered preview catches up with the typing.
      await expect(page.locator('[data-pv-article] h1').first()).toHaveText('A very long manuscript', { timeout: 20_000 });
      await expect(page.locator('[data-pv-article]').last()).toContainText('aaaaa', { timeout: 20_000 });
    }
  });
}
