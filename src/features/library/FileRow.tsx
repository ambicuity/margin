import { useCallback, useRef, type MouseEvent } from 'react';
import type { Node } from '../../lib/backend/types';
import { useDragSource } from '../../hooks/useDragMove';
import { useView } from '../../stores/view';
import { FileIcon, TrashIcon } from '../shared/icons';
import { useLibrary } from '../../stores/library';
import { t } from '../../i18n';
import { useSwipeRow } from './swipe';
import { confirmAction } from '../../lib/confirm';
import { stripExt } from '../../lib/text/names';
import { useLayoutMode } from '../shell/stack';
import './rows.css';

export interface FileRowProps {
  rowId: string;
  node: Node;
  time: string;
  excerpt: string;
  active: boolean;
  selected: boolean;
  cursor: boolean;
  dragIds(): string[];
  onClick(e: MouseEvent<HTMLDivElement>): void;
}

export function FileRow({ rowId, node, time, excerpt, active, selected, cursor, dragIds, onClick }: FileRowProps) {
  const drag = useDragSource(dragIds);
  const rowRef = useRef<HTMLDivElement>(null);
  // A swipe can go further than meant: ask first (the menu's Move to Trash doesn't).
  const trash = useCallback(async (): Promise<boolean> => {
    const ok = await confirmAction({
      message: t('Move “{name}” to the Trash?', { name: node.name }),
      detail: t('You can put it back from the Trash in the sidebar.'),
      okLabel: t('Move to Trash'),
    });
    if (ok) await useLibrary.getState().trashNode(node.id);
    return ok;
  }, [node.id, node.name]);
  const swipe = useSwipeRow(node.id, rowRef, trash);
  // The phone shows a document's title, as Notes and Files do; the Mac shows the file name.
  const name = useLayoutMode() === 'stack' ? stripExt(node.name) : node.name;
  const classes = ['lib-row', 'lib-row--file', active ? 'lib-row--active' : '', selected ? 'lib-row--selected' : '',
    cursor ? 'lib-row--cursor' : '', swipe.moving ? '' : 'lib-row--settling'].filter(Boolean).join(' ');
  const click = (e: MouseEvent<HTMLDivElement>): void => {
    if (swipe.consumeSwipeClick()) return;
    if (!swipe.closeIfOpen()) onClick(e);
  };

  const onContextMenu = (e: MouseEvent<HTMLDivElement>): void => {
    e.preventDefault();
    useView.getState().openCtx({ kind: 'file', id: node.id, x: e.clientX, y: e.clientY });
  };

  const label = t('Move “{name}” to Trash', { name: node.name });
  return (
    // Swipe left to show the Trash button behind the row (swipe.ts). Keyboard and
    // VoiceOver users have the same action in the row's menu and with ⌘⌫.
    <div className="lib-swipe" onWheel={swipe.onWheel} {...swipe.touch}>
      {swipe.offset < 0 && (
        <button type="button" className={swipe.armed ? 'lib-swipe__trash lib-swipe__trash--armed' : 'lib-swipe__trash'} style={{ width: -swipe.offset }} tabIndex={-1} aria-label={label} title={label}
          onMouseDown={(e) => e.stopPropagation()} onClick={(e) => {
            e.stopPropagation();
            void trash().then((done) => { if (!done) swipe.closeIfOpen(); });
          }}>
          <TrashIcon />
          <span className="lib-swipe__label">{swipe.armed ? t('Release to Trash') : t('Trash')}</span>
        </button>
      )}
    <div
      ref={rowRef}
      id={rowId}
      role="option"
      aria-selected={selected || active}
      data-name={node.name}
      data-row={node.id}
      className={classes}
      style={swipe.offset ? { transform: `translateX(${swipe.offset}px)` } : undefined}
      onClick={click}
      onContextMenu={onContextMenu}
      {...drag}
    >
      <FileIcon className="lib-row__file-icon" />
      <div className="lib-row__body">
        <div className="lib-row__head">
          <span className="lib-row__name">{name}</span>
          <span className="lib-row__time">{time}</span>
        </div>
        <div className="lib-row__excerpt">{excerpt}</div>
        <div className="lib-row__rule" aria-hidden="true" />
      </div>
    </div>
    </div>
  );
}
