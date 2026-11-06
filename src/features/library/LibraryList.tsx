// The library pane: toolbar, the keyboard-driven list of folders, files or
// trash entries for the current cwd, the Filter field and the bulk bar.

import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import type { Node, TrashEntry } from '../../lib/backend/types';
import { excerpt } from '../../lib/text/words';
import { useEditor } from '../../stores/editor';
import { filesIn, foldersIn, pathOf, useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { FilterIcon } from '../shared/icons';
import { BulkBar } from './BulkBar';
import { FileRow } from './FileRow';
import { FolderRow } from './FolderRow';
import { fmtTime } from './fmtTime';
import { LibraryToolbar } from './LibraryToolbar';
import { TrashRow } from './TrashRow';
import { useTextIndex } from './textIndex';
import { useListKeys, type ListItem } from './useListKeys';
import { useRowSelection } from './useRowSelection';
import { onRenameRequest } from '../palette/intents';
import './library.css';

const rowDomId = (index: number): string => `lib-row-${index}`;

export function emptyMessage(cwd: string, filter: string): string {
  if (cwd === 'trash' && !filter.trim()) return 'Trash is empty';
  if (filter.trim()) return `No results for “${filter}”`;
  return cwd.startsWith('tag:') ? 'No files with this tag' : 'This folder is empty';
}

function useListData() {
  const lib = useLibrary();
  const sort = useSettings((s) => s.sort);
  const texts = useTextIndex((s) => s.texts);
  const { root, nodes, trash, tagsMeta, cwd, filter } = lib;
  return useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (cwd === 'trash') {
      const entries = [...trash].filter((t) => !needle || t.name.toLowerCase().includes(needle))
        .sort((a, b) => b.deletedMs - a.deletedMs);
      return { folders: [] as Node[], files: [] as Node[], trashRows: entries, texts };
    }
    const folders = foldersIn({ nodes }, cwd).filter((f) => !needle || f.name.toLowerCase().includes(needle));
    const files = filesIn({ root, nodes, trash, tagsMeta }, cwd, sort, filter, texts);
    return { folders, files, trashRows: [] as TrashEntry[], texts };
  }, [root, nodes, trash, tagsMeta, cwd, filter, sort, texts]);
}

function FilterField() {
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
          aria-label="Filter"
          placeholder="Filter"
          spellCheck={false}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={onKeyDown}
        />
      </label>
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
      {trashRows.map((t) => (
        <TrashRow key={t.tid} entry={t} sub={`Deleted ${fmtTime(t.deletedMs)} · from ${pathOf({ root }, t.parent)}`} />
      ))}
    </>
  );
}

export function LibraryList() {
  const model = useListModel();
  const cwd = useLibrary((s) => s.cwd);
  const filter = useLibrary((s) => s.filter);
  const isEmpty = model.order.length === 0 && model.trashRows.length === 0;
  return (
    <div className="lib">
      <LibraryToolbar />
      <div
        role="listbox"
        aria-label="Documents"
        aria-multiselectable="true"
        aria-activedescendant={model.cursorIndex >= 0 ? rowDomId(model.cursorIndex) : undefined}
        tabIndex={0}
        className="lib-list"
        onKeyDown={model.onKeyDown}
        onFocus={(e) => e.target === e.currentTarget && useView.getState().set({ listFocus: true })}
        onBlur={(e) => e.target === e.currentTarget && useView.getState().set({ listFocus: false })}
      >
        <ListRows model={model} />
        {isEmpty && <div className="lib-list__empty">{emptyMessage(cwd, filter)}</div>}
      </div>
      <FilterField />
      <BulkBar />
    </div>
  );
}
