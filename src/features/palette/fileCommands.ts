/** File and Margin menu commands. */
import { t } from '../../i18n';
import { pathOf } from '../../stores/librarySelectors';
import { openSettings } from '../settings/windowBridge';
import { parentOf } from '../../stores/paths';
import { exportDoc } from '../export/exportDoc';
import { exportLibraryArchive, restoreLibraryArchive } from '../export/libraryArchive';
import { restoreSampleDocuments } from '../settings/libraryRoot';
import type { Behaviors } from './commandTypes';
import { activeId, ed, flash, isTauri, lib, view, withDoc } from './commandContext';
import { newDocumentAndFocus } from './goToWhenReady';
import { importFiles } from './importFiles';
import { setSearchIntent, setTitleIntent, type TitleIntent } from './intents';

const openTitle = (intent: TitleIntent) => async () => {
  if (activeId() === null) return;
  setTitleIntent(intent);
  view().set({ pop: 'title', ctx: null });
};

const isFavorite = (): boolean => {
  const id = activeId();
  return id !== null && lib().favorites.includes(id);
};

async function save(id: string): Promise<void> {
  await ed().saveNow(id);
  flash(t('Saved to {folder}', { folder: pathOf(lib(), parentOf(id)) }));
}

async function revealInFinder(id: string): Promise<void> {
  if (!isTauri()) {
    flash(t('Reveal in Finder needs the desktop app'));
    return;
  }
  const { revealItemInDir } = await import('@tauri-apps/plugin-opener');
  await revealItemInDir(`${lib().root}/${id}`);
}

export const FILE_COMMANDS: Behaviors = {
  about: { run: () => flash(t('Margin: a quiet place to write')) },
  settings: { run: () => openSettings() },
  restoreSamples: { run: restoreSampleDocuments },
  newDoc: { run: async () => { await newDocumentAndFocus(); } },
  newFolder: { run: async () => { await lib().newFolder(); } },
  import: { run: importFiles },
  openQuickly: { run: () => view().openPop('palette:files') },
  save: { run: withDoc(save), disabled: () => activeId() === null },
  versionHistory: {
    run: withDoc(async (id) => {
      await ed().loadVersions(id);
      view().openPop('history');
    }),
    disabled: () => activeId() === null,
  },
  setWordGoal: { run: openTitle('goal') },
  rename: { run: openTitle('rename') },
  moveTo: { run: openTitle('move') },
  newTab: { run: () => view().openPop('palette:tab') },
  closeTab: { run: withDoc((id) => ed().closeTab(id)), disabled: () => ed().tabs.length < 2 },
  toggleFavorite: {
    run: withDoc((id) => lib().toggleFav(id)),
    checked: isFavorite,
    dynamicLabel: () => (isFavorite() ? t('Remove from Favorites') : t('Add to Favorites')),
  },
  revealInFinder: { run: withDoc(revealInFinder) },
  exportHtml: { run: () => exportDoc('html') },
  exportMarkdown: { run: () => exportDoc('md') },
  exportWord: { run: () => exportDoc('docx') },
  exportPdf: { run: () => exportDoc('pdf') },
  exportArchive: { run: () => exportLibraryArchive() },
  restoreArchive: { run: () => restoreLibraryArchive() },
  moveToTrash: { run: withDoc((id) => lib().trashNode(id)), disabled: () => activeId() === null },
  find: {
    run: () => {
      setSearchIntent({ replace: false });
      view().openPop('search');
    },
  },
  findReplace: {
    run: () => {
      setSearchIntent({ replace: true });
      view().openPop('search');
    },
  },
};
