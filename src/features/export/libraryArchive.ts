// File ▸ Export Library Archive… and Restore Library Archive…: the whole
// library as one .zip (documents, images and Margin's data), for a backup or
// for moving to another device. The Mac saves it where the writer chooses;
// iPhone and iPad hand it to the share sheet. Restoring never overwrites: the
// archive arrives as a new "Restored …" folder (src-tauri/src/commands/archive.rs).

import { t, tn } from '../../i18n';
import { getBackend } from '../../lib/backend';
import { can } from '../../platform';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';

const flash = (message: string): void => useView.getState().flash(message);
const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** "Margin Library 2026-11-07.zip": dated, so archives sort and never collide by day. */
export function archiveName(now: Date = new Date()): string {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return `Margin Library ${day}.zip`;
}

export async function exportLibraryArchive(now: Date = new Date()): Promise<void> {
  const name = archiveName(now);
  const backend = getBackend();
  try {
    if (can('shareSheet')) {
      await backend.archiveLibrary(name, null);
      return;
    }
    const dest = await backend.pickSavePath(name);
    if (!dest) return;
    const count = await backend.archiveLibrary(name, dest);
    flash(tn('Archived {n} file', 'Archived {n} files', count));
  } catch (error) {
    console.error('Could not archive the library', error);
    flash(t('Couldn’t archive the library: {reason}', { reason: reason(error) }));
  }
}

export async function restoreLibraryArchive(): Promise<void> {
  const backend = getBackend();
  try {
    const path = await backend.pickArchive();
    if (!path) return;
    const folder = await backend.restoreArchive(path);
    await useLibrary.getState().refresh();
    useLibrary.getState().setCwd(folder);
    flash(t('Restored into “{name}”', { name: folder }));
  } catch (error) {
    console.error('Could not restore the archive', error);
    flash(t('Couldn’t restore the archive: {reason}', { reason: reason(error) }));
  }
}
