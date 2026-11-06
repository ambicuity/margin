// Pure helpers for the library store: session restore, naming, and the
// bookkeeping that follows a rename, move or trash.

import type { Node, SmartFolder } from '../lib/backend';
import { splitExt } from '../lib/text/names';
import type { LibraryState } from './library';
import { isSmartCwd } from './librarySelectors';
import { isWithin, omitWithin, parentOf, remapKeys, remapPath } from './paths';
import { SMART_PREFIX, smartCwd } from './smartFolders';

const DEFAULT_EXT = '.md';
const HAS_EXT_RE = /\.[A-Za-z0-9]+$/;

export const errorMessage = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export const mostRecentFile = (nodes: Node[]): Node | undefined =>
  nodes.filter((n) => n.kind === 'file').sort((a, b) => b.modifiedMs - a.modifiedMs)[0];

export function restoredCwd(saved: string | null, nodes: Node[], smartFolders: readonly SmartFolder[] = []): string {
  if (!saved) return '';
  if (saved === 'recents' || saved === 'trash') return saved;
  if (saved.startsWith(SMART_PREFIX)) return smartFolders.some((f) => smartCwd(f.name) === saved) ? saved : '';
  return nodes.some((n) => n.id === saved && n.kind === 'folder') ? saved : '';
}

/** Where a new document or folder goes: a real folder cwd, else the active document's folder. */
export function targetFolder(state: Pick<LibraryState, 'cwd' | 'nodes'>, activeId: string | null): string {
  const { cwd, nodes } = state;
  if (cwd === '' || (!isSmartCwd(cwd) && nodes.some((n) => n.id === cwd && n.kind === 'folder'))) return cwd;
  return activeId ? parentOf(activeId) : '';
}

/** Files keep their extension when the user types a bare name. */
export function fileNameFor(node: Node, clean: string): string {
  if (node.kind === 'folder' || HAS_EXT_RE.test(clean)) return clean;
  return clean + (splitExt(node.name)[1] || DEFAULT_EXT);
}

export function remapState(state: LibraryState, oldId: string, newId: string): Partial<LibraryState> {
  const map = (id: string): string => remapPath(id, oldId, newId);
  return {
    favorites: state.favorites.map(map),
    tagsMeta: remapKeys(state.tagsMeta, oldId, newId),
    goals: remapKeys(state.goals, oldId, newId),
    selection: state.selection.map(map),
    cwd: map(state.cwd),
  };
}

export function dropState(state: LibraryState, id: string, parent: string): Partial<LibraryState> {
  return {
    favorites: state.favorites.filter((f) => !isWithin(f, id)),
    tagsMeta: omitWithin(state.tagsMeta, id),
    goals: omitWithin(state.goals, id),
    selection: state.selection.filter((s) => !isWithin(s, id)),
    cwd: isWithin(state.cwd, id) ? parent : state.cwd,
  };
}
