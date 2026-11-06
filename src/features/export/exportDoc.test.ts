import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportDoc } from './exportDoc';
import { useView } from '../../stores/view';
import { loadLibrary, resetStores } from '../../test/stores';
import { getBackend, setBackendForTests, WELCOME_LIBRARY } from '../../lib/backend';
import type { MockBackend } from '../../lib/backend/mock';

let backend: MockBackend;
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe('exportDoc', () => {
  beforeEach(async () => {
    backend = resetStores();
    backend.pickSavePath = vi.fn(async (name: string) => `/tmp/${name}`);
    backend.saveBytes = vi.fn(async () => undefined);
    await loadLibrary();
  });
  afterEach(() => setBackendForTests(null));

  it('html: renders the document and saves it under <name>.html', async () => {
    await exportDoc('html');
    expect(backend.pickSavePath).toHaveBeenCalledWith('Welcome.html');
    const [path, bytes] = (backend.saveBytes as ReturnType<typeof vi.fn>).mock.calls[0] as [string, Uint8Array];
    expect(path).toBe('/tmp/Welcome.html');
    expect(decode(bytes)).toMatch(/^<!doctype html>/);
    expect(decode(bytes)).toMatch(/<h1[^>]*>Welcome to Margin<\/h1>/);
    expect(useView.getState().toast).toBe('Exported Welcome.html');
  });

  it('md: saves the raw text under the document name', async () => {
    await exportDoc('md');
    expect(backend.pickSavePath).toHaveBeenCalledWith('Welcome.md');
    const [, bytes] = (backend.saveBytes as ReturnType<typeof vi.fn>).mock.calls[0] as [string, Uint8Array];
    expect(decode(bytes)).toBe(WELCOME_LIBRARY['Welcome.md']);
    expect(useView.getState().toast).toBe('Exported Welcome.md');
  });

  it('docx: saves a zip (PK) under <name>.docx', async () => {
    await exportDoc('docx');
    expect(backend.pickSavePath).toHaveBeenCalledWith('Welcome.docx');
    const [, bytes] = (backend.saveBytes as ReturnType<typeof vi.fn>).mock.calls[0] as [string, Uint8Array];
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(useView.getState().toast).toBe('Exported Welcome.docx');
  });

  it('a cancelled dialog saves nothing and shows no toast', async () => {
    backend.pickSavePath = vi.fn(async () => null);
    await exportDoc('html');
    expect(backend.saveBytes).not.toHaveBeenCalled();
    expect(useView.getState().toast).toBe('');
  });

  it('pdf: shows the web preview, waits for it to render, then opens the print panel', async () => {
    const print = vi.fn(async () => undefined);
    setBackendForTests({ ...getBackend(), print });
    const article = document.createElement('article');
    article.setAttribute('data-pv-article', '');
    setTimeout(() => document.body.appendChild(article), 30);
    await exportDoc('pdf');
    expect(print).toHaveBeenCalledOnce();
    expect(useView.getState().preview).toBe(true);
    expect(useView.getState().pkind).toBe('web');
    article.remove();
  });

  it('pdf: tells the user when the print panel cannot open', async () => {
    setBackendForTests({ ...getBackend(), print: () => Promise.reject(new Error('no printing')) });
    const article = document.createElement('article');
    article.setAttribute('data-pv-article', '');
    document.body.appendChild(article);
    await exportDoc('pdf');
    expect(useView.getState().toast).toBe('Couldn’t open the print panel');
    article.remove();
  });
});
