import type { MarginEditorHandle } from '../../editor';

let handle: MarginEditorHandle | null = null;

/** Registers the mounted editor so commands outside React (menu, palette) can reach it. */
export function setEditorHandle(next: MarginEditorHandle | null): void {
  handle = next;
}

export function getEditorHandle(): MarginEditorHandle | null {
  return handle;
}
