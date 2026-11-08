import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setPlatformForTests } from '../../platform';

const { invoke, convertFileSrc, open, save, openUrl } = vi.hoisted(() => ({
  invoke: vi.fn(),
  convertFileSrc: vi.fn((p: string) => `asset://localhost/${encodeURIComponent(p)}`),
  open: vi.fn(),
  save: vi.fn(),
  openUrl: vi.fn(),
}));
vi.mock('@tauri-apps/api/core', () => ({ invoke, convertFileSrc }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ open, save }));
vi.mock('@tauri-apps/plugin-opener', () => ({ openUrl }));

import { createTauriBackend, fromRustMeta, toRustMeta } from './api';

describe('createTauriBackend', () => {
  beforeEach(() => {
    invoke.mockReset();
    open.mockReset();
    save.mockReset();
    openUrl.mockReset();
  });

  it('maps list_tree snake_case fields to camelCase', async () => {
    invoke.mockResolvedValueOnce([
      { id: 'A', kind: 'folder', name: 'A', parent: '', modified_ms: 5, created_ms: 4, size: 0 },
      { id: 'A/b.md', kind: 'file', name: 'b.md', parent: 'A', modified_ms: 7, created_ms: 6, size: 3 },
    ]);
    const b = createTauriBackend();
    const tree = await b.listTree();
    expect(invoke).toHaveBeenCalledWith('list_tree');
    expect(tree[1]).toEqual({
      id: 'A/b.md', kind: 'file', name: 'b.md', parent: 'A', modifiedMs: 7, createdMs: 6, size: 3,
    });
    expect(tree[1]).not.toHaveProperty('modified_ms');
  });

  it('passes camelCase argument names to invoke', async () => {
    invoke.mockResolvedValue({ id: 'x', kind: 'file', name: 'x', parent: '', modified_ms: 1, created_ms: 1, size: 0 });
    const b = createTauriBackend();
    await b.readFile('a.md');
    expect(invoke).toHaveBeenCalledWith('read_file', { rel: 'a.md' });
    await b.writeFile('a.md', 'hi');
    expect(invoke).toHaveBeenCalledWith('write_file', { rel: 'a.md', text: 'hi', expectedMs: null });
    await b.createFile('', 'Untitled.md');
    expect(invoke).toHaveBeenCalledWith('create_file', { parent: '', name: 'Untitled.md' });
    await b.rename('a.md', 'b.md');
    expect(invoke).toHaveBeenCalledWith('rename', { rel: 'a.md', newName: 'b.md' });
    await b.moveNode('a.md', 'Dir');
    expect(invoke).toHaveBeenCalledWith('move_node', { rel: 'a.md', newParent: 'Dir' });
    await b.restore('t1');
    expect(invoke).toHaveBeenCalledWith('restore', { tid: 't1' });
    await b.readVersion('a.md', 42);
    expect(invoke).toHaveBeenCalledWith('read_version', { rel: 'a.md', ms: 42 });
    await b.search('q', 20);
    expect(invoke).toHaveBeenCalledWith('search', { query: 'q', limit: 20 });
    await b.importImage('/abs/p.png', 'Dir');
    expect(invoke).toHaveBeenCalledWith('import_image', { srcAbs: '/abs/p.png', parent: 'Dir' });
    await b.setRoot('/r');
    expect(invoke).toHaveBeenCalledWith('set_root', { path: '/r' });
  });

  it('maps trash entries and versions', async () => {
    invoke.mockResolvedValueOnce({ tid: 't', name: 'n', kind: 'file', parent: '', deleted_ms: 9 });
    const b = createTauriBackend();
    expect(await b.trashNode('n')).toEqual({ tid: 't', name: 'n', kind: 'file', parent: '', deletedMs: 9 });
    invoke.mockResolvedValueOnce([{ ms: 1, words: 2 }]);
    expect(await b.listVersions('n')).toEqual([{ ms: 1, words: 2 }]);
  });

  it('converts meta both ways', async () => {
    const smart = [{ name: 'Open', query: '[ ]' }];
    const rust = {
      favorites: ['a'], tags: { a: ['t'] }, goals: { a: 500 }, tabs: ['a'], active: 'a', cwd: null, side_w: 200, list_w: 240,
      smart_folders: smart,
    };
    const meta = fromRustMeta(rust);
    expect(meta).toEqual({
      favorites: ['a'], tags: { a: ['t'] }, goals: { a: 500 }, tabs: ['a'], active: 'a', cwd: null, sideW: 200, listW: 240,
      smartFolders: smart,
    });
    expect(toRustMeta(meta)).toEqual(rust);
    // meta.json written before Smart Folders could be saved has no such field.
    const { smart_folders: _unused, ...older } = rust;
    expect(fromRustMeta(older).smartFolders).toEqual([]);

    invoke.mockResolvedValueOnce(rust);
    const b = createTauriBackend();
    expect(await b.readMeta()).toEqual(meta);
    await b.writeMeta(meta);
    expect(invoke).toHaveBeenCalledWith('write_meta', { meta: rust });
  });

  it('sends bytes as a plain array for save_bytes', async () => {
    invoke.mockResolvedValueOnce(undefined);
    const b = createTauriBackend();
    await b.saveBytes('/abs/out.docx', new Uint8Array([1, 2, 3]));
    expect(invoke).toHaveBeenCalledWith('save_bytes', { absPath: '/abs/out.docx', bytes: [1, 2, 3] });
  });

  it('uses the dialog and opener plugins', async () => {
    open.mockResolvedValueOnce('/picked');
    save.mockResolvedValueOnce(null);
    open.mockResolvedValueOnce(['/a.md', '/b.png']);
    const b = createTauriBackend();
    expect(await b.pickFolder('library')).toBe('/picked');
    expect(open).toHaveBeenCalledWith({ directory: true });
    expect(await b.pickSavePath('Export.html')).toBeNull();
    expect(save).toHaveBeenCalledWith({ defaultPath: 'Export.html' });
    expect(await b.pickImport()).toEqual(['/a.md', '/b.png']);
    expect(open).toHaveBeenLastCalledWith({
      multiple: true,
      filters: [{ name: 'Documents', extensions: ['md', 'markdown', 'txt', 'csv', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'docx', 'doc', 'rtf', 'odt'] }],
    });
    await b.openExternal('https://example.com');
    expect(openUrl).toHaveBeenCalledWith('https://example.com');
  });

  it('pickImport normalises a single string or null to an array', async () => {
    open.mockResolvedValueOnce(null);
    const b = createTauriBackend();
    expect(await b.pickImport()).toEqual([]);
    open.mockResolvedValueOnce('/one.md');
    expect(await b.pickImport()).toEqual(['/one.md']);
  });

  it('assetUrl joins the cached root with the relative path', async () => {
    invoke.mockResolvedValueOnce('/Users/me/Documents/Margin');
    const b = createTauriBackend();
    expect(b.assetUrl('a.png')).toBe('');
    await b.getRoot();
    expect(b.assetUrl('Research/alice.jpg')).toBe(
      convertFileSrc('/Users/me/Documents/Margin/Research/alice.jpg'),
    );
  });
  it('seed invokes the Rust seed command', async () => {
    invoke.mockResolvedValueOnce(undefined);
    const b = createTauriBackend();
    await b.seed();
    expect(invoke).toHaveBeenCalledWith('seed');
  });

  describe('on iPhone and iPad', () => {
    afterEach(() => setPlatformForTests(null));

    it('chooses folders with the bookmarked document picker; only the library is remembered', async () => {
      setPlatformForTests('ios');
      invoke.mockResolvedValueOnce('/private/var/mobile/Library/Mobile Documents/com~apple~CloudDocs/Writing');
      invoke.mockResolvedValueOnce(null);
      const b = createTauriBackend();
      expect(await b.pickFolder('library')).toBe('/private/var/mobile/Library/Mobile Documents/com~apple~CloudDocs/Writing');
      expect(invoke).toHaveBeenLastCalledWith('pick_folder', { keep: true });
      expect(await b.pickFolder('import')).toBeNull();
      expect(invoke).toHaveBeenLastCalledWith('pick_folder', { keep: false });
    });

    it('shares exports through the share sheet and leaves window chrome alone', async () => {
      setPlatformForTests('ios');
      invoke.mockResolvedValueOnce(undefined);
      const b = createTauriBackend();
      await b.shareFile('Essay.md', new Uint8Array([104, 105]));
      expect(invoke).toHaveBeenLastCalledWith('share_file', { name: 'Essay.md', bytes: [104, 105] });
      await expect(b.setFullscreen(true)).resolves.toBeUndefined();
      await expect(b.setWindowTitle('x')).resolves.toBeUndefined();
    });
  });
});
