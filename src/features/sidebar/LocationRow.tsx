import type { MouseEvent } from 'react';
import { useDropTarget } from '../../hooks/useDragMove';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { DesktopIcon, DocumentsIcon, MacIcon } from '../shared/icons';
import { moveAll } from './sidebarActions';
import { SideRow } from './SideRow';

export type LocationKind = 'root' | 'documents' | 'desktop';

export interface LocationRowProps {
  id: string;
  name: string;
  kind: LocationKind;
  active: boolean;
}

const ICONS: Record<LocationKind, typeof MacIcon> = {
  root: MacIcon,
  documents: DocumentsIcon,
  desktop: DesktopIcon,
};

export function LocationRow({ id, name, kind, active }: LocationRowProps) {
  const setCwd = useLibrary((s) => s.setCwd);
  const drop = useDropTarget((ids) => moveAll(ids, id));
  const Icon = ICONS[kind];

  const onContextMenu = (e: MouseEvent<HTMLButtonElement>): void => {
    e.preventDefault();
    useView.getState().openCtx({ kind: 'location', id, x: e.clientX, y: e.clientY });
  };

  return (
    <SideRow
      name={name}
      icon={<Icon />}
      iconTone="accent"
      active={active}
      isOver={drop.isOver}
      onSelect={() => setCwd(id)}
      onContextMenu={onContextMenu}
      onDragOver={drop.onDragOver}
      onDragLeave={drop.onDragLeave}
      onDrop={drop.onDrop}
    />
  );
}
