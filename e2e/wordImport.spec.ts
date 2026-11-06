import { expect, test } from '@playwright/test';
import { sampleDocx } from '../src/lib/import/sampleDocx';

test('a Word document dropped on Margin opens as Markdown, images included', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.cm-content')).toBeVisible();
  const bytes = Array.from(new Uint8Array(await sampleDocx('Imported from Word')));
  await page.evaluate((data) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(data)], 'Board memo.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }));
    const at = { bubbles: true, cancelable: true, dataTransfer: transfer, clientX: 20, clientY: 300 };
    const target = document.querySelector('.doc-pane')!;
    target.dispatchEvent(new DragEvent('dragover', at));
    target.dispatchEvent(new DragEvent('drop', at));
  }, bytes);

  await expect(page.getByRole('button', { name: /^Board memo/ }).first()).toBeVisible();
  const content = page.locator('.cm-content');
  await expect(content).toContainText('# Imported from Word');
  await expect(content).toContainText('This is **important** and *subtle*.');
  await expect(content).toContainText('| Name | Words |');
  await expect(content).toContainText('/Board memo-1.png');
  const names = await page.evaluate(async () => (await import('/src/stores/library.ts')).useLibrary.getState().nodes.map((n) => n.name));
  expect(names).toContain('Board memo-1.png');
  expect(names).toContain('Board memo.md');
});
