// The library pane: toolbar, the keyboard-driven list of folders, files or
// trash entries for the current cwd, the Filter field and the bulk bar.

import { SaveSearchButton } from './SaveSearch';
import { compileQuery } from '../../lib/search/query';
import { SMART_PREFIX } from '../../stores/smartFolders';
import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Node, TrashEntry } from '../../lib/backend/types';
import { excerpt } from '../../lib/text/words';
import { useEditor } from '../../stores/editor';
import { filesIn, foldersIn, pathOf, useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { EmptyState } from '../shared/EmptyState';
import { ComposeIcon, FilterIcon, FolderIcon, TrashIcon } from '../shared/icons';
import { BulkBar } from './BulkBar';
import { FileRow } from './FileRow';
import { FolderRow } from './FolderRow';
import { fmtTime } from './fmtTime';
import { LibraryToolbar, listTitle } from './LibraryToolbar';
import { useLayoutMode } from '../shell/stack';
import { useScrolled } from '../shell/useScrolled';
import { newDocumentAndFocus } from '../palette/goToWhenReady';
import { TrashRow } from './TrashRow';
import { useTextIndex } from './textIndex';
import { useListKeys, type ListItem } from './useListKeys';
import { useRowSelection } from './useRowSelection';
import { onRenameRequest } from '../palette/intents';
import './library.css';
import { t } from '../../i18n';
import { can } from '../../platform';

const rowDomId = (index: number): string => `lib-row-${index}`;

type EmptyKind = 'trash' | 'filter' | 'tag' | 'folder';

export interface EmptyCopy {
  kind: EmptyKind;
  title: string;
  detail: string;
}

/** What an empty list says: what the place is for, and how to fill it. */
export function emptyCopy(cwd: string, filter: string): EmptyCopy {
  if (filter.trim()) {
    return { kind: 'filter', title: t('No results for “{filter}”', { filter }), detail: t('Check the spelling, or try fewer words.') };
  }
  if (cwd === 'trash') {
    return { kind: 'trash', title: t('Trash is empty'), detail: t('Deleted documents stay here until you empty the Trash.') };
  }
  if (cwd.startsWith(SMART_PREFIX)) {
    return { kind: 'filter', title: t('Nothing matches this Smart Folder'), detail: t('Documents that match its search appear here as you write.') };
  }
  if (cwd.startsWith('tag:')) {
    return { kind: 'tag', title: t('No files with this tag'), detail: t('Write the tag anywhere in a document to list it here.') };
  }
  return { kind: 'folder', title: t('This folder is empty'), detail: can('shortcutHints') ? t('Press ⌘N to start a document here.') : t('Tap + to start a document here.') };
}

const EMPTY_ICONS: Record<EmptyKind, ReactNode> = {
  trash: <TrashIcon width={28} height={30} />,
  filter: <FilterIcon width={28} height={28} />,
  tag: <span className="empty-state__hash">#</span>,
  folder: <FolderIcon width={30} height={26} />,
};

function ListEmpty({ cwd, filter }: { cwd: string; filter: string }) {
  const copy = emptyCopy(cwd, filter);
  return <EmptyState icon={EMPTY_ICONS[copy.kind]} title={copy.title} detail={copy.detail} />;
}

function useListData() {
  const lib = useLibrary();
  const sort = useSettings((s) => s.sort);
  const texts = useTextIndex((s) => s.texts);
  const { root, nodes, trash, tagsMeta, smartFolders, cwd, filter } = lib;
  return useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (cwd === 'trash') {
      const entries = [...trash].filter((t) => !needle || t.name.toLowerCase().includes(needle))
        .sort((a, b) => b.deletedMs - a.deletedMs);
      return { folders: [] as Node[], files: [] as Node[], trashRows: entries, texts };
    }
    // Folders have a name only: the search language decides, so `#tag` or `[ ]` hides them.
    const query = compileQuery(filter);
    const folders = foldersIn({ nodes }, cwd).filter((f) => query.matches({ name: f.name, text: '', tags: [] }));
    const files = filesIn({ root, nodes, trash, tagsMeta, smartFolders }, cwd, sort, filter, texts);
    return { folders, files, trashRows: [] as TrashEntry[], texts };
  }, [root, nodes, trash, tagsMeta, smartFolders, cwd, filter, sort, texts]);
}

function FilterField() {
  const isStack = useLayoutMode() === 'stack';
  const filter = useLibrary((s) => s.filter);
  const setFilter = useLibrary((s) => s.setFilter);
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Escape') setFilter('');
  };
  return (
    <div className="lib-filter">
      <label className="lib-filter__field">
        <FilterIcon />
        <input
          aria-label={t('Filter')}
          placeholder={t('Filter')}
          spellCheck={false}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <SaveSearchButton />
      </label>
      {/* The phone layout: New Document is the compose button beside the search field, as in Notes. */}
      {isStack && (
        <button type="button" className="icon-btn lib-compose" aria-label={t('New Document')} title={t('New Document')}
          onClick={() => void newDocumentAndFocus()}>
          <ComposeIcon />
        </button>
      )}
    </div>
  );
}

function useCursorScroll(cursor: string | null) {
  useEffect(() => {
    if (!cursor) return;
    const el = document.querySelector<HTMLElement>(`[data-row="${CSS.escape(cursor)}"]`);
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [cursor]);
}

function useListModel() {
  const data = useListData();
  const selection = useLibrary((s) => s.selection);
  const activeId = useEditor((s) => s.activeId);
  const [cursor, setCursor] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  useEffect(() => onRenameRequest(setRenamingId), []);
  useCursorScroll(cursor);
  const { folders, files } = data;
  const order: ListItem[] = useMemo(() => [
    ...folders.map((f): ListItem => ({ id: f.id, kind: 'folder', name: f.name })),
    ...files.map((f): ListItem => ({ id: f.id, kind: 'file', name: f.name })),
  ], [folders, files]);
  const fileOrder = useMemo(() => files.map((f) => f.id), [files]);
  const onKeyDown = useListKeys({ order, cursor, setCursor });
  const rowClick = useRowSelection(fileOrder, setCursor);
  const cursorIndex = order.findIndex((o) => o.id === (cursor ?? activeId));
  return { ...data, selection, activeId, cursor, renamingId, setRenamingId, onKeyDown, rowClick, cursorIndex, order };
}

type ListModel = ReturnType<typeof useListModel>;

function ListRows({ model }: { model: ListModel }) {
  const nodes = useLibrary((s) => s.nodes);
  const root = useLibrary((s) => s.root);
  const listFocus = useView((s) => s.listFocus);
  const { folders, files, trashRows, texts, selection, activeId, cursor, renamingId, setRenamingId, rowClick } = model;
  const dragIds = (id: string) => (): string[] =>
    selection.length > 1 && selection.includes(id) ? selection : [id];
  const childCount = (id: string): number => nodes.filter((n) => n.parent === id).length;
  const isCursor = (id: string): boolean => listFocus && cursor === id;
  return (
    <>
      {folders.map((f, i) => (
        <FolderRow key={f.id} rowId={rowDomId(i)} node={f} count={childCount(f.id)} cursor={isCursor(f.id)}
          renaming={renamingId === f.id} onStartRename={() => setRenamingId(f.id)} onEndRename={() => setRenamingId(null)} />
      ))}
      {files.map((f, i) => (
        <FileRow key={f.id} rowId={rowDomId(folders.length + i)} node={f} time={fmtTime(f.modifiedMs)}
          excerpt={excerpt(texts[f.id] ?? '', f.name)} active={f.id === activeId} selected={selection.includes(f.id)}
          cursor={isCursor(f.id)} dragIds={dragIds(f.id)} onClick={(e) => rowClick(e, f.id)} />
      ))}
      {trashRows.map((entry) => (
        <TrashRow key={entry.tid} entry={entry} sub={t('Deleted {time} · from {path}', { time: fmtTime(entry.deletedMs), path: pathOf({ root }, entry.parent) })} />
      ))}
    </>
  );
}

export function LibraryList() {
  const model = useListModel();
  const cwd = useLibrary((s) => s.cwd);
  const filter = useLibrary((s) => s.filter);
  const isEmpty = model.order.length === 0 && model.trashRows.length === 0;
  const root = useLibrary((s) => s.root);
  const isStack = useLayoutMode() === 'stack';
  const nav = useScrolled();
  const listbox = <DocumentsListbox model={model} cwd={cwd} filter={filter} isEmpty={isEmpty} />;
  return (
    <div className="lib" data-scrolled={(isStack && nav.scrolled) || undefined}>
      <LibraryToolbar />
      {isStack ? (
        // The phone layout: the large title scrolls with the documents (iOS navigation).
        <div className="lib-scroll" onScroll={nav.onScroll}>
          <h2 className="lib-large-title">{listTitle(root, cwd)}</h2>
          {listbox}
        </div>
      ) : listbox}
      <FilterField />
      <BulkBar />
    </div>
  );
}

function DocumentsListbox({ model, cwd, filter, isEmpty }: { model: ListModel; cwd: string; filter: string; isEmpty: boolean }) {
  return (
      <div
        role="listbox"
        aria-label={t('Documents')}
        aria-multiselectable="true"
        aria-activedescendant={model.cursorIndex >= 0 ? rowDomId(model.cursorIndex) : undefined}
        tabIndex={0}
        className="lib-list"
        onKeyDown={model.onKeyDown}
        onFocus={(e) => e.target === e.currentTarget && useView.getState().set({ listFocus: true })}
        onBlur={(e) => e.target === e.currentTarget && useView.getState().set({ listFocus: false })}
      >
        <ListRows model={model} />
        {isEmpty && <ListEmpty cwd={cwd} filter={filter} />}
      </div>
  );
}
