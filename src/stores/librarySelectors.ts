// Pure selectors over the library state: what the list shows for a cwd, tag
// counts for the sidebar, breadcrumb paths and backlinks. No store access.

import type { Node, SmartFolder, TrashEntry } from '../lib/backend';
import { compileQuery } from '../lib/search/query';
import { extractHashtags } from '../lib/text/tags';
import { backlinksFor } from '../lib/text/wikilinks';
import type { SortKey } from './settings';
import { SMART_PREFIX } from './smartFolders';
import { t } from '../i18n';

export interface LibrarySnapshot {
  root: string;
  nodes: Node[];
  trash: TrashEntry[];
  tagsMeta: Record<string, string[]>;
  smartFolders?: readonly SmartFolder[];
}

export type Texts = Record<string, string>;

export const RECENTS_MAX = 30;
const PATH_SEPARATOR = ' › ';

type Sorter = (a: Node, b: Node) => number;

const SORTERS: Record<SortKey, Sorter> = {
  modified: (a, b) => b.modifiedMs - a.modifiedMs,
  created: (a, b) => b.createdMs - a.createdMs,
  name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }),
};

export const isSmartCwd = (cwd: string): boolean =>
  cwd === 'recents' || cwd === 'trash' || cwd.startsWith('tag:') || cwd.startsWith(SMART_PREFIX);

export const filesOf = (state: Pick<LibrarySnapshot, 'nodes'>): Node[] =>
  state.nodes.filter((n) => n.kind === 'file');

const IMAGE_FILE_RE = /\.(png|jpe?g|gif|webp|svg|heic|tiff?)$/i;

/** Files you write in. Images stay in the library for `/name.png` embeds but aren't listed as documents. */
export const isDocument = (node: Node): boolean => node.kind === 'file' && !IMAGE_FILE_RE.test(node.name);

/** Hashtags typed in the text plus tags set in the title popover, lower-case and unique. */
export function tagsOf(state: Pick<LibrarySnapshot, 'tagsMeta'>, id: string, texts: Texts): string[] {
  const fromMeta = (state.tagsMeta[id] ?? []).map((t) => t.toLowerCase());
  return [...new Set([...extractHashtags(texts[id] ?? ''), ...fromMeta])];
}

const trashAsNodes = (trash: TrashEntry[]): Node[] =>
  [...trash]
    .sort((a, b) => b.deletedMs - a.deletedMs)
    .map((t) => ({
      id: t.tid, kind: t.kind, name: t.name, parent: t.parent, modifiedMs: t.deletedMs, createdMs: t.deletedMs, size: 0,
    }));

/** The filter in Margin's search language (lib/search/query.ts). */
function matcher(state: Pick<LibrarySnapshot, 'tagsMeta'>, filter: string, texts: Texts): (node: Node) => boolean {
  const query = compileQuery(filter);
  if (query.isEmpty) return () => true;
  return (node) => query.matches({ name: node.name, text: texts[node.id] ?? '', tags: tagsOf(state, node.id, texts) });
}

function unfilteredFilesIn(state: LibrarySnapshot, cwd: string, sort: SortKey, texts: Texts): Node[] {
  if (cwd === 'trash') return trashAsNodes(state.trash);
  const files = state.nodes.filter(isDocument);
  if (cwd === 'recents') return [...files].sort(SORTERS.modified).slice(0, RECENTS_MAX);
  if (cwd.startsWith('tag:')) {
    const tag = cwd.slice('tag:'.length).toLowerCase();
    return files.filter((f) => tagsOf(state, f.id, texts).includes(tag)).sort(SORTERS[sort]);
  }
  if (cwd.startsWith(SMART_PREFIX)) {
    const saved = state.smartFolders?.find((f) => f.name === cwd.slice(SMART_PREFIX.length));
    return saved ? files.filter(matcher(state, saved.query, texts)).sort(SORTERS[sort]) : [];
  }
  return files.filter((f) => f.parent === cwd).sort(SORTERS[sort]);
}

/** Files the list shows for `cwd` (a folder id, 'recents', 'trash' or 'tag:<name>'), filtered and sorted. */
export function filesIn(state: LibrarySnapshot, cwd: string, sort: SortKey, filter: string, texts: Texts): Node[] {
  return unfilteredFilesIn(state, cwd, sort, texts).filter(matcher(state, filter, texts));
}

/** Direct child folders of `cwd`, by name; smart folders have none. */
export function foldersIn(state: Pick<LibrarySnapshot, 'nodes'>, cwd: string): Node[] {
  if (isSmartCwd(cwd)) return [];
  return state.nodes.filter((n) => n.kind === 'folder' && n.parent === cwd).sort(SORTERS.name);
}

/** Number of files carrying each tag, keys sorted alphabetically. */
export function tagCounts(state: Pick<LibrarySnapshot, 'nodes' | 'tagsMeta'>, texts: Texts): Map<string, number> {
  const counts = new Map<string, number>();
  for (const file of filesOf(state)) {
    for (const tag of tagsOf(state, file.id, texts)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return new Map([...counts].sort(([a], [b]) => a.localeCompare(b)));
}

export const rootName = (root: string): string => root.split('/').filter(Boolean).pop() ?? t('Library');

/** Breadcrumb for an id: root basename then each path segment, joined by ' › '. */
export function pathOf(state: Pick<LibrarySnapshot, 'root'>, id: string): string {
  return [rootName(state.root), ...id.split('/').filter(Boolean)].join(PATH_SEPARATOR);
}

/** Ids of files that link to `id` with `[[name]]` or embed it with `/name` on its own line. */
export function backlinks(state: Pick<LibrarySnapshot, 'nodes'>, id: string, texts: Texts): string[] {
  const doc = state.nodes.find((n) => n.id === id);
  if (!doc) return [];
  const files = filesOf(state).map((f) => ({ id: f.id, name: f.name, text: texts[f.id] ?? '' }));
  return backlinksFor({ id: doc.id, name: doc.name }, files);
}
