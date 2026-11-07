// Library pane header: back, title, new (+ dropdown), sort pill, Empty Trash.

import { SMART_PREFIX } from '../../stores/smartFolders';
import { useRef } from 'react';
import { isSmartCwd, pathOf, useLibrary } from '../../stores/library';
import { parentOf } from '../../stores/paths';
import { useSettings, type SortKey } from '../../stores/settings';
import { useView } from '../../stores/view';
import { MenuItem } from '../shared/MenuItem';
import { Popover } from '../shared/Popover';
import { ChevronDownIcon, ChevronLeftIcon, ClockIcon, FolderIcon, PlusIcon } from '../shared/icons';
import './library.css';
import { newDocumentAndFocus } from '../palette/goToWhenReady';
import { anchorOf } from '../document/anchor';
import { t, tn } from '../../i18n';
import { useLayoutMode, useStack } from '../shell/stack';
import { BackButton } from '../shell/BackButton';
import { confirmAction } from '../../lib/confirm';

export const SORT_LABELS: Record<SortKey, string> = {
  modified: t('Date Modified'),
  created: t('Date Created'),
  name: t('Name'),
};

const SORT_KEYS: SortKey[] = ['modified', 'created', 'name'];

export function listTitle(root: string, cwd: string): string {
  if (cwd === 'trash') return t('Trash');
  if (cwd === 'recents') return t('Recents');
  if (cwd.startsWith('tag:')) return `#${cwd.slice('tag:'.length)}`;
  if (cwd.startsWith(SMART_PREFIX)) return cwd.slice(SMART_PREFIX.length);
  if (cwd === '') return pathOf({ root }, '');
  return cwd.slice(cwd.lastIndexOf('/') + 1);
}

/** Parent of a real folder cwd, or null at the root and in smart folders. */
export const parentCwd = (cwd: string): string | null => (cwd === '' || isSmartCwd(cwd) ? null : parentOf(cwd));

/** Empty Trash deletes for good: ask first, as the Finder does. */
async function emptyTrashAfterAsking(): Promise<void> {
  const count = useLibrary.getState().trash.length;
  const ok = await confirmAction({
    message: tn('Permanently delete {n} item in the Trash?', 'Permanently delete {n} items in the Trash?', count),
    detail: t('You can’t undo this.'),
    okLabel: t('Empty Trash'),
  });
  if (ok) await useLibrary.getState().emptyTrash();
}

function useTogglePop(name: string) {
  const pop = useView((s) => s.pop);
  const toggle = (): void => {
    const view = useView.getState();
    if (view.pop === name) view.closePop();
    else view.openPop(name);
  };
  return { open: pop === name, toggle, close: () => useView.getState().closePop() };
}

function NewButton() {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const pop = useTogglePop('new');
  const run = (action: 'newDoc' | 'newFolder') => (): void => {
    pop.close();
    void (action === 'newDoc' ? newDocumentAndFocus() : useLibrary.getState().newFolder());
  };
  return (
    <div className="lib-new">
      <button type="button" className="lib-new__main" aria-label={t('New document')} title={`${t('New document')}  ⌘N`} onClick={run('newDoc')}>
        <PlusIcon />
      </button>
      <span className="lib-new__sep" aria-hidden="true" />
      <button ref={triggerRef} type="button" className="lib-new__more" aria-label={t('New…')} aria-haspopup="menu" aria-expanded={pop.open} onClick={pop.toggle}>
        <ChevronDownIcon />
      </button>
      {pop.open && (
        <Popover role="menu" label={t('New')} onClose={pop.close} ignoreRef={triggerRef} anchor={anchorOf(triggerRef)} align="right" className="lib-pop lib-pop--new">
          <MenuItem label={t('New Document')} kbd="⌘N" onSelect={run('newDoc')} />
          <MenuItem label={t('New Folder')} kbd="⇧⌘N" onSelect={run('newFolder')} />
        </Popover>
      )}
    </div>
  );
}

function SortRow() {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sort = useSettings((s) => s.sort);
  const cwd = useLibrary((s) => s.cwd);
  const trashCount = useLibrary((s) => s.trash.length);
  const pop = useTogglePop('sort');
  const choose = (key: SortKey) => (): void => {
    useSettings.getState().set({ sort: key });
    pop.close();
  };
  // Trash is ordered by deletion and Recents by last edit, so sorting does nothing there.
  const isSortable = cwd !== 'trash' && cwd !== 'recents';
  return (
    <div className="lib-sortbar">
      {isSortable && (
        <button ref={triggerRef} type="button" className="pill pill--muted" aria-haspopup="menu" aria-expanded={pop.open} onClick={pop.toggle}>
          <span>{t('Sort by {key}', { key: SORT_LABELS[sort] })}</span>
          <ChevronDownIcon />
        </button>
      )}
      {cwd === 'trash' && trashCount > 0 && (
        <button type="button" className="pill pill--danger lib-sortbar__empty" onClick={() => void emptyTrashAfterAsking()}>
          {t('Empty Trash')}
        </button>
      )}
      {isSortable && pop.open && (
        <Popover role="menu" label={t('Sort by')} onClose={pop.close} ignoreRef={triggerRef} anchor={anchorOf(triggerRef)} className="lib-pop lib-pop--sort">
          {SORT_KEYS.map((key) => (
            <MenuItem key={key} label={SORT_LABELS[key]} checked={sort === key} onSelect={choose(key)} />
          ))}
        </Popover>
      )}
    </div>
  );
}

export function LibraryToolbar() {
  const root = useLibrary((s) => s.root);
  const cwd = useLibrary((s) => s.cwd);
  const parent = parentCwd(cwd);
  const isFolder = !isSmartCwd(cwd);
  // The phone layout: at the top of a place, back goes to the places (the sidebar).
  const toPlaces = useLayoutMode() === 'stack' && parent === null;
  return (
    <>
      <div className="lib-toolbar">
        {toPlaces ? (
          <BackButton to={t('Locations')} onPress={() => useStack.getState().show('places')} />
        ) : (
        <button
          type="button"
          className="lib-glass-btn"
          aria-label={t('Enclosing folder')}
          title={t('Enclosing folder')}
          disabled={parent === null}
          onClick={() => parent !== null && useLibrary.getState().setCwd(parent)}
        >
          <ChevronLeftIcon />
        </button>
        )}
        <h2 className="lib-toolbar__title">
          {isFolder && <FolderIcon className="lib-toolbar__folder" />}
          {cwd === 'recents' && <ClockIcon className="lib-toolbar__recents" />}
          <span className="lib-toolbar__name">{listTitle(root, cwd)}</span>
        </h2>
        <NewButton />
      </div>
      <SortRow />
    </>
  );
}
