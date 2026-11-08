/** Settings actions that touch the library: switch the root folder, restore the samples. */
import { t } from '../../i18n';
import { getBackend } from '../../lib/backend';
import { initialEditorState, useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { useTextIndex } from '../library/textIndex';
import { useAuthors } from '../../stores/authors';

const flash = (msg: string) => useView.getState().flash(msg);

/** The native folder picker; `null` when cancelled. */
export function pickLibraryFolder(): Promise<string | null> {
  return getBackend().pickFolder('library');
}

/** Picks a folder, then switches the library to it. */
export async function changeLibraryRoot(): Promise<void> {
  const picked = await pickLibraryFolder();
  if (picked) await switchLibraryRoot(picked);
}

/** Saves open documents, then reloads everything from the new root folder. */
export async function switchLibraryRoot(picked: string): Promise<void> {
  const backend = getBackend();
  try {
    // Documents and their authorship marks are written to this library before leaving it.
    const marksSaved = await useAuthors.getState().flush();
    if (!(await useEditor.getState().flushAll()) || !marksSaved) {
      flash(t('Your changes couldn’t be saved, so the library wasn’t switched'));
      return;
    }
    await backend.setRoot(picked);
    useEditor.setState({ ...initialEditorState });
    useTextIndex.setState({ texts: {} });
    await useLibrary.getState().load();
    await useTextIndex.getState().loadAll(useLibrary.getState().nodes, true);
  } catch (error) {
    console.error('Could not change the library folder', error);
    flash(t('Couldn’t open that folder'));
  }
}

export async function restoreSampleDocuments(): Promise<void> {
  try {
    await getBackend().seed();
    await useLibrary.getState().refresh();
    await useTextIndex.getState().loadAll(useLibrary.getState().nodes);
    flash(t('Sample documents restored'));
  } catch (error) {
    console.error('Could not restore the sample documents', error);
    flash(t('Couldn’t restore the sample documents'));
  }
}
