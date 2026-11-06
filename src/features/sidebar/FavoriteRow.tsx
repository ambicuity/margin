import type { MouseEvent } from 'react';
import type { Node } from '../../lib/backend/types';
import { useDropTarget } from '../../hooks/useDragMove';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { FileIcon, FolderIcon } from '../shared/icons';
import { moveAll } from './sidebarActions';
import { SideRow } from './SideRow';

export interface FavoriteRowProps {
  node: Node;
  active: boolean;
}

export function FavoriteRow({ node, active }: FavoriteRowProps) {
  const isFolder = node.kind === 'folder';
  const drop = useDropTarget((ids) => moveAll(ids, node.id));

  const onSelect = (): void => {
    if (isFolder) useLibrary.getState().setCwd(node.id);
    else void useEditor.getState().open(node.id);
  };

  const onContextMenu = (e: MouseEvent<HTMLButtonElement>): void => {
    e.preventDefault();
    useView.getState().openCtx({ kind: 'favorite', id: node.id, x: e.clientX, y: e.clientY });
  };

  return (
    <SideRow
      name={node.name}
      icon={isFolder ? <FolderIcon /> : <FileIcon />}
      iconTone={isFolder ? 'folder' : 'muted'}
      active={active}
      isOver={isFolder && drop.isOver}
      onSelect={onSelect}
      onContextMenu={onContextMenu}
      onDragOver={isFolder ? drop.onDragOver : undefined}
      onDragLeave={isFolder ? drop.onDragLeave : undefined}
      onDrop={isFolder ? drop.onDrop : undefined}
    />
  );
}
