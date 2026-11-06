/**
 * One-shot intents handed from the command layer to popovers that other
 * modules own (TitlePopover, SearchPopover, the library list). A popover
 * reads and clears its intent when it opens.
 */

export type TitleIntent = 'rename' | 'goal' | 'move';

export interface SearchIntent {
  replace?: boolean;
  query?: string;
}

let titleIntent: TitleIntent | null = null;
let searchIntent: SearchIntent | null = null;
const renameListeners = new Set<(id: string) => void>();

export function setTitleIntent(intent: TitleIntent): void {
  titleIntent = intent;
}

/** Returns the pending title intent (rename / goal / move) and clears it. */
export function consumeTitleIntent(): TitleIntent | null {
  const out = titleIntent;
  titleIntent = null;
  return out;
}

export function setSearchIntent(intent: SearchIntent): void {
  searchIntent = { ...(searchIntent ?? {}), ...intent };
}

export function consumeSearchIntent(): SearchIntent | null {
  const out = searchIntent;
  searchIntent = null;
  return out;
}

/** Asks the library list to start an inline rename of a folder row. */
export function requestRename(id: string): void {
  renameListeners.forEach((cb) => cb(id));
}

export function onRenameRequest(cb: (id: string) => void): () => void {
  renameListeners.add(cb);
  return () => renameListeners.delete(cb);
}
