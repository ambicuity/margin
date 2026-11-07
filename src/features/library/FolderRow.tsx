import { useEffect, useRef, type MouseEvent } from 'react';
import type { Node } from '../../lib/backend/types';
import { useDragSource, useDropTarget } from '../../hooks/useDragMove';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { moveAll } from '../sidebar/sidebarActions';
import { ChevronRightIcon, FolderIcon } from '../shared/icons';
import { RenameField } from './RenameField';
import './rows.css';
import { t } from '../../i18n';

/** A single click waits this long so a double-click can rename instead of navigating. */
export const FOLDER_CLICK_DELAY_MS = 220;

export interface FolderRowProps {
  rowId: string;
  node: Node;
  count: number;
  cursor: boolean;
  renaming: boolean;
  onStartRename(): void;
  onEndRename(): void;
}

function useDelayedOpen(id: string) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = (): void => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => cancel, []);
  const schedule = (): void => {
    cancel();
    timer.current = setTimeout(() => useLibrary.getState().setCwd(id), FOLDER_CLICK_DELAY_MS);
  };
  return { schedule, cancel };
}

export function FolderRow({ rowId, node, count, cursor, renaming, onStartRename, onEndRename }: FolderRowProps) {
  const drop = useDropTarget((ids) => void moveAll(ids.filter((x) => x !== node.id), node.id));
  const drag = useDragSource(() => [node.id]);
  const open = useDelayedOpen(node.id);
  const classes = ['lib-row', 'lib-row--folder', cursor ? 'lib-row--cursor' : '', drop.isOver ? 'lib-row--over' : '']
    .filter(Boolean).join(' ');

  const onClick = (e: MouseEvent<HTMLDivElement>): void => {
    if (renaming || e.detail > 1) return;
    open.schedule();
  };
  const onDoubleClick = (): void => {
    open.cancel();
    onStartRename();
  };
  const onContextMenu = (e: MouseEvent<HTMLDivElement>): void => {
    e.preventDefault();
    useView.getState().openCtx({ kind: 'folder', id: node.id, x: e.clientX, y: e.clientY });
  };
  const commit = (name: string): void => {
    onEndRename();
    void useLibrary.getState().rename(node.id, name);
  };

  return (
    <div
      id={rowId}
      role="option"
      aria-selected={cursor}
      data-name={node.name}
      data-row={node.id}
      className={classes}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
      onDragOver={drop.onDragOver}
      onDragLeave={drop.onDragLeave}
      onDrop={drop.onDrop}
      {...drag}
    >
      <FolderIcon className="lib-row__folder-icon" />
      {renaming
        ? <RenameField initial={node.name} label={t('Rename folder')} onCommit={commit} onCancel={onEndRename} />
        : <span className="lib-row__name">{node.name}</span>}
      <span className="lib-row__count">{count || ''}</span>
      <ChevronRightIcon className="lib-row__chevron" />
    </div>
  );
}
