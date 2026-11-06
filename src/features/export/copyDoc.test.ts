import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { setupWelcomeLibrary, WELCOME_ID } from '../document/testSetup';
import { copyDocument, type ClipboardWriter } from './copyDoc';

function recorder() {
  const writes: { html?: string; plain: string }[] = [];
  const writer: ClipboardWriter = {
    text: async (plain) => { writes.push({ plain }); },
    html: async (html, plain) => { writes.push({ html, plain }); },
  };
  return { writes, writer };
}

describe('copyDocument', () => {
  let backend: Awaited<ReturnType<typeof setupWelcomeLibrary>>;
  beforeEach(async () => {
    backend = await setupWelcomeLibrary();
  });

  it('Copy as HTML puts the HTML source of the whole document on the clipboard', async () => {
    const { writes, writer } = recorder();
    await copyDocument('html', writer, '');
    expect(writes).toHaveLength(1);
    expect(writes[0]!.html).toBeUndefined();
    expect(writes[0]!.plain).toContain('<h1>Welcome to Margin</h1>');
    expect(writes[0]!.plain).not.toContain('data-line');
    expect(useView.getState().toast).toBe('Copied the document as HTML');
  });

  it('copies only the selection when there is one', async () => {
    const { writes, writer } = recorder();
    await copyDocument('html', writer, '**Bold** words');
    expect(writes[0]!.plain.trim()).toBe('<p><strong>Bold</strong> words</p>');
    expect(useView.getState().toast).toBe('Copied the selection as HTML');
  });

  it('Copy as Rich Text puts formatted HTML with the Markdown as the plain fallback', async () => {
    const { writes, writer } = recorder();
    await copyDocument('rich', writer, '## Title\n\nText with *emphasis*.');
    expect(writes[0]!.html).toContain('<h2>Title</h2>');
    expect(writes[0]!.html).toContain('<em>emphasis</em>');
    expect(writes[0]!.plain).toBe('## Title\n\nText with *emphasis*.');
    expect(useView.getState().toast).toBe('Copied the selection as rich text');
  });

  it('images keep their library path, not the app-internal asset URL', async () => {
    await backend.createFile('Research', 'shot.png');
    await useLibrary.getState().refresh();
    act(() => useEditor.getState().setText(WELCOME_ID, 'Look:\n\n/shot.png\n'));
    const { writes, writer } = recorder();
    await copyDocument('html', writer, '');
    expect(writes[0]!.plain).toMatch(/src="Research\/shot\.png"/);
    expect(writes[0]!.plain).not.toMatch(/asset|localhost/);
  });

  it('reports a clipboard failure instead of failing silently', async () => {
    const writer: ClipboardWriter = { text: async () => { throw new Error('denied'); }, html: async () => undefined };
    await copyDocument('html', writer, '');
    expect(useView.getState().toast).toBe('Couldn’t copy to the clipboard');
  });
});
