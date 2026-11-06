// OS file drops (images, .md/.txt/.csv) onto the editor area. Drags that carry
// library ids are left alone so row drops keep working.

import { useCallback, useState, type DragEvent } from 'react';

export interface FileDropProps {
  isOver: boolean;
  onDragOver(e: DragEvent<HTMLElement>): void;
  onDragLeave(e: DragEvent<HTMLElement>): void;
  onDrop(e: DragEvent<HTMLElement>): void;
}

const hasFiles = (dt: DataTransfer): boolean => Array.from(dt.types ?? []).includes('Files');

export function useFileDrop(onFiles: (files: File[]) => void): FileDropProps {
  const [isOver, setOver] = useState(false);

  const onDragOver = useCallback((e: DragEvent<HTMLElement>) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setOver(true);
  }, []);

  const onDragLeave = useCallback(() => setOver(false), []);

  const onDrop = useCallback((e: DragEvent<HTMLElement>) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    setOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length) onFiles(files);
  }, [onFiles]);

  return { isOver, onDragOver, onDragLeave, onDrop };
}
