/** Settings actions that touch the library: switch the root folder, restore the samples. */
import { getBackend } from '../../lib/backend';
import { initialEditorState, useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { useTextIndex } from '../library/textIndex';

const flash = (msg: string) => useView.getState().flash(msg);

export async function changeLibraryRoot(): Promise<void> {
  const backend = getBackend();
  const picked = await backend.pickFolder();
  if (!picked) return;
  try {
    if (!(await useEditor.getState().flushAll())) {
      flash('Your changes couldn’t be saved, so the library wasn’t switched');
      return;
    }
    await backend.setRoot(picked);
    useEditor.setState({ ...initialEditorState });
    useTextIndex.setState({ texts: {} });
    await useLibrary.getState().load();
    await useTextIndex.getState().loadAll(useLibrary.getState().nodes, true);
  } catch (error) {
    console.error('Could not change the library folder', error);
    flash('Couldn’t open that folder');
  }
}

export async function restoreSampleDocuments(): Promise<void> {
  try {
    await getBackend().seed();
    await useLibrary.getState().refresh();
    await useTextIndex.getState().loadAll(useLibrary.getState().nodes);
    flash('Sample documents restored');
  } catch (error) {
    console.error('Could not restore the sample documents', error);
    flash('Couldn’t restore the sample documents');
  }
}
