import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setBackendForTests } from '../../lib/backend';
import type { MockBackend } from '../../lib/backend/mock';
import { setPlatformForTests } from '../../platform';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { loadLibrary, resetStores } from '../../test/stores';
import { archiveName, exportLibraryArchive, restoreLibraryArchive } from './libraryArchive';

let backend: MockBackend;
const NOV_7 = new Date(2026, 10, 7);

describe('library archives', () => {
  beforeEach(async () => {
    backend = resetStores();
    await loadLibrary();
  });
  afterEach(() => {
    setBackendForTests(null);
    setPlatformForTests(null);
  });

  it('names the archive by day', () => {
    expect(archiveName(NOV_7)).toBe('Margin Library 2026-11-07.zip');
  });

  it('the Mac saves it where the writer chooses and says how many files went in', async () => {
    backend.pickSavePath = vi.fn(async (name: string) => `/Users/me/Backups/${name}`);
    const archive = vi.spyOn(backend, 'archiveLibrary');
    await exportLibraryArchive(NOV_7);
    expect(archive).toHaveBeenCalledWith('Margin Library 2026-11-07.zip', '/Users/me/Backups/Margin Library 2026-11-07.zip');
    expect(useView.getState().toast).toMatch(/^Archived \d+ files$/);
  });

  it('a cancelled save panel archives nothing', async () => {
    const archive = vi.spyOn(backend, 'archiveLibrary');
    await exportLibraryArchive(NOV_7);
    expect(archive).not.toHaveBeenCalled();
  });

  it('iPhone and iPad hand it to the share sheet', async () => {
    setPlatformForTests('ios');
    await exportLibraryArchive(NOV_7);
    expect(backend.shared.map((f) => f.name)).toEqual(['Margin Library 2026-11-07.zip']);
  });

  it('restoring adds a new folder and shows it; nothing is overwritten', async () => {
    backend.pickArchive = vi.fn(async () => '/tmp/Margin Library 2026-11-07.zip');
    await restoreLibraryArchive();
    const folder = 'Restored Margin Library 2026-11-07';
    expect(useLibrary.getState().nodes.some((n) => n.id === `${folder}/Restored.md`)).toBe(true);
    expect(useLibrary.getState().cwd).toBe(folder);
    expect(useView.getState().toast).toBe(`Restored into “${folder}”`);
    expect(backend.files.get('Welcome.md')).toBeDefined();
  });

  it('a failed restore says why', async () => {
    backend.pickArchive = vi.fn(async () => '/tmp/notes.zip');
    backend.restoreArchive = vi.fn(async () => { throw new Error('the archive is larger than 2 GB'); });
    await restoreLibraryArchive();
    expect(useView.getState().toast).toBe('Couldn’t restore the archive: the archive is larger than 2 GB');
  });
});
