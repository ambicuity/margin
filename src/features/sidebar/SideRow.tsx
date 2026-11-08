// One sidebar row: a focusable button with an icon slot, a name and an
// optional trailing count. Drop handling is layered on by the specific rows.

import type { DragEvent, MouseEvent, ReactNode } from 'react';
import { useLayoutMode, useStack } from '../shell/stack';
import { ChevronRightIcon } from '../shared/icons';
import './sidebar.css';

export interface SideRowProps {
  name: string;
  icon: ReactNode;
  iconTone?: 'accent' | 'folder' | 'recents' | 'muted';
  count?: number;
  active: boolean;
  isOver?: boolean;
  onSelect(): void;
  onContextMenu?(e: MouseEvent<HTMLButtonElement>): void;
  onDragOver?(e: DragEvent<HTMLButtonElement>): void;
  onDragLeave?(e: DragEvent<HTMLButtonElement>): void;
  onDrop?(e: DragEvent<HTMLButtonElement>): void;
}

export function SideRow(props: SideRowProps) {
  const { name, icon, iconTone = 'muted', count, active, isOver, onSelect, onContextMenu, onDragOver, onDragLeave, onDrop } = props;
  // The phone layout: every row leads to a screen, so it ends in a disclosure chevron (iOS lists).
  const isStack = useLayoutMode() === 'stack';
  const classes = ['side-row', active ? 'side-row--active' : '', isOver ? 'side-row--over' : ''].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      className={classes}
      aria-current={active ? 'true' : undefined}
      onClick={() => {
        onSelect();
        // The phone layout: a chosen place shows its documents (a document opening shows itself).
        useStack.getState().show('list');
      }}
      onContextMenu={onContextMenu}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <span className={`side-row__icon side-row__icon--${iconTone}`}>{icon}</span>
      <span className="side-row__name">{name}</span>
      {count !== undefined && count > 0 && <span className="side-row__count">{' '}{count}</span>}
      {isStack && <ChevronRightIcon className="side-row__chevron" />}
    </button>
  );
}
