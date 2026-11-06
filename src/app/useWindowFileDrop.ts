// Files dropped anywhere on the window. Without this, a file dropped outside
// the text (margins, panels) makes the web view open the file in place of the
// app. Any file drop is caught; drops the editor did not already handle are
// imported like editor drops (images embedded, documents added).

import { useEffect } from 'react';
import { importDroppedFiles } from '../features/document/fileDrop';

interface DropLike {
  dataTransfer: Pick<DataTransfer, 'types' | 'files'> & { dropEffect?: DataTransfer['dropEffect'] } | null;
  defaultPrevented: boolean;
  preventDefault(): void;
}

const carriesFiles = (e: DropLike): boolean => Array.from(e.dataTransfer?.types ?? []).includes('Files');

/** Lets file drops land anywhere (the browser only fires `drop` after a cancelled `dragover`). */
export function onWindowDragOver(e: DropLike): void {
  if (!carriesFiles(e)) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
}

/** Never let the web view open a dropped file; import it unless the editor already did. */
export function onWindowDrop(e: DropLike, importFiles: (files: FileList) => unknown = importDroppedFiles): void {
  if (!carriesFiles(e)) return;
  const handled = e.defaultPrevented;
  e.preventDefault();
  if (!handled && e.dataTransfer?.files.length) void importFiles(e.dataTransfer.files);
}

export function useWindowFileDrop(): void {
  useEffect(() => {
    window.addEventListener('dragover', onWindowDragOver);
    window.addEventListener('drop', onWindowDrop as (e: DragEvent) => void);
    return () => {
      window.removeEventListener('dragover', onWindowDragOver);
      window.removeEventListener('drop', onWindowDrop as (e: DragEvent) => void);
    };
  }, []);
}
