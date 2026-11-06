import type { MouseEvent } from 'react';
import type { Node } from '../../lib/backend/types';
import { useDragSource } from '../../hooks/useDragMove';
import { useView } from '../../stores/view';
import { FileIcon } from '../shared/icons';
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
  const classes = ['lib-row', 'lib-row--file', active ? 'lib-row--active' : '', selected ? 'lib-row--selected' : '',
    cursor ? 'lib-row--cursor' : ''].filter(Boolean).join(' ');

  const onContextMenu = (e: MouseEvent<HTMLDivElement>): void => {
    e.preventDefault();
    useView.getState().openCtx({ kind: 'file', id: node.id, x: e.clientX, y: e.clientY });
  };

  return (
    <div
      id={rowId}
      role="option"
      aria-selected={selected || active}
      data-name={node.name}
      data-row={node.id}
      className={classes}
      onClick={onClick}
      onContextMenu={onContextMenu}
      {...drag}
    >
      {active && <span className="lib-row__bar" aria-hidden="true" />}
      <FileIcon className="lib-row__file-icon" />
      <div className="lib-row__body">
        <div className="lib-row__head">
          <span className="lib-row__name">{node.name}</span>
          <span className="lib-row__time">{time}</span>
        </div>
        <div className="lib-row__excerpt">{excerpt}</div>
        <div className="lib-row__rule" aria-hidden="true" />
      </div>
    </div>
  );
}
