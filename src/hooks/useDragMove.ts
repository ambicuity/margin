// HTML5 drag-and-drop between library rows and sidebar targets. The payload
// is the dragged ids joined by commas in `text/plain`, as in the prototype.

import { useCallback, useState, type DragEvent } from 'react';

export const DRAG_MIME = 'text/plain';

export const parseDragIds = (data: string): string[] =>
  data.split(',').map((id) => id.trim()).filter(Boolean);

/** True unless the browser says the drag carries something other than our ids (OS files). */
function carriesIds(dt: DataTransfer): boolean {
  const types = dt.types ? Array.from(dt.types) : [];
  return types.length === 0 || types.includes(DRAG_MIME);
}

export interface DragSourceProps {
  draggable: true;
  onDragStart(e: DragEvent<HTMLElement>): void;
}

export function useDragSource(ids: () => string[]): DragSourceProps {
  const onDragStart = useCallback((e: DragEvent<HTMLElement>) => {
    e.dataTransfer.setData(DRAG_MIME, ids().join(','));
    e.dataTransfer.effectAllowed = 'move';
  }, [ids]);
  return { draggable: true, onDragStart };
}

export interface DropTargetProps {
  isOver: boolean;
  onDragOver(e: DragEvent<HTMLElement>): void;
  onDragLeave(e: DragEvent<HTMLElement>): void;
  onDrop(e: DragEvent<HTMLElement>): void;
}

export function useDropTarget(onDropIds: (ids: string[]) => void): DropTargetProps {
  const [isOver, setOver] = useState(false);

  const onDragOver = useCallback((e: DragEvent<HTMLElement>) => {
    if (!carriesIds(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setOver(true);
  }, []);

  const onDragLeave = useCallback(() => setOver(false), []);

  const onDrop = useCallback((e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setOver(false);
    const ids = parseDragIds(e.dataTransfer.getData(DRAG_MIME));
    if (ids.length) onDropIds(ids);
  }, [onDropIds]);

  return { isOver, onDragOver, onDragLeave, onDrop };
}
