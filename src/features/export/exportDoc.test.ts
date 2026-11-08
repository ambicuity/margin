import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportDoc } from './exportDoc';
import { useView } from '../../stores/view';
import { loadLibrary, resetStores } from '../../test/stores';
import { getBackend, setBackendForTests, WELCOME_LIBRARY } from '../../lib/backend';
import type { MockBackend } from '../../lib/backend/mock';
import { setPlatformForTests } from '../../platform';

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

  it('pdf: renders the document into the print container and opens the print panel', async () => {
    const print = vi.fn(async () => undefined);
    setBackendForTests({ ...getBackend(), print });
    await exportDoc('pdf');
    expect(print).toHaveBeenCalledWith('Welcome');
    const root = document.getElementById('print-root');
    expect(root?.querySelector('h1')?.textContent).toBe('Welcome to Margin');
    expect(useView.getState().preview).toBe(false);
  });

  it('pdf: tells the user when the print panel cannot open', async () => {
    setBackendForTests({ ...getBackend(), print: () => Promise.reject(new Error('no printing')) });
    await exportDoc('pdf');
    expect(useView.getState().toast).toBe('Couldn’t open the print panel');
  });

  it('a failed save says so, with the reason, instead of failing silently', async () => {
    backend.saveBytes = vi.fn(async () => { throw new Error('The disk is full'); });
    await expect(exportDoc('html')).resolves.toBeUndefined();
    expect(useView.getState().toast).toBe('Couldn’t export Welcome.html: The disk is full');
  });

  it('a failed conversion says so too', async () => {
    backend.pickSavePath = vi.fn(async () => { throw new Error('dialog broke'); });
    await expect(exportDoc('docx')).resolves.toBeUndefined();
    expect(useView.getState().toast).toBe('Couldn’t export Welcome.docx: dialog broke');
  });

  describe('on iPhone and iPad', () => {
    afterEach(() => setPlatformForTests(null));

    it('hands the named file to the share sheet instead of a save dialog', async () => {
      setPlatformForTests('ios');
      await exportDoc('docx');
      expect(backend.pickSavePath).not.toHaveBeenCalled();
      expect(backend.saveBytes).not.toHaveBeenCalled();
      expect(backend.shared.map((f) => f.name)).toEqual(['Welcome.docx']);
      expect(backend.shared[0]!.bytes[0]).toBe(0x50);
    });

    it('a failed share says so, with the reason', async () => {
      setPlatformForTests('ios');
      backend.shareFile = vi.fn(async () => { throw new Error('Margin is locked.'); });
      await exportDoc('html');
      expect(useView.getState().toast).toBe('Couldn’t export Welcome.html: Margin is locked.');
    });
  });
});
