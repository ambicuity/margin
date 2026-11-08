// In-memory Backend with the same semantics as the Rust commands. Used by
// tests and by `vite dev` in a plain browser. Folders are implied by keys that
// contain "/" plus an explicit `folders` set so empty folders exist.

import type { Backend, Meta, Node, TemplateFiles, TrashEntry, Version } from './types';
import { A4_PAPER, CHANGED_ON_DISK, DEFAULT_META, MAX_VERSIONS, MISSING_ON_DISK } from './types';
import type { MockState } from './mockState';
import {
  collect, countWords, createState, ensureFolders, insertSubtree, isWithin, joinPath, listTree,
  nameOf, nodeFor, parentOf, relocate, remove, requireExists, search, uniquify,
} from './mockState';
import { t } from '../../i18n';

const CYCLE_ERROR = t('Can’t move a folder into itself');
const BLANK_GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

interface VersionRecord extends Version {
  text: string;
}

export type MockBackend = Backend & {
  files: Map<string, string>;
  meta: Meta;
  templates: Map<string, TemplateFiles>;
  /** What was handed to the share sheet, oldest first. */
  shared: { name: string; bytes: Uint8Array }[];
};

const cloneMeta = (meta: Meta): Meta => JSON.parse(JSON.stringify(meta)) as Meta;

function moveNode(s: MockState, rel: string, newParent: string): Node {
  requireExists(s, rel);
  if (s.folders.has(rel) && isWithin(newParent, rel)) throw new Error(CYCLE_ERROR);
  return relocate(s, rel, joinPath(newParent, uniquify(s, newParent, nameOf(rel))));
}

function trashNode(s: MockState, rel: string): TrashEntry {
  requireExists(s, rel);
  s.tidCounter += 1;
  const entry: TrashEntry = {
    tid: `t${s.tidCounter}-${Date.now()}`,
    name: nameOf(rel),
    kind: s.files.has(rel) ? 'file' : 'folder',
    parent: parentOf(rel),
    deletedMs: Date.now(),
  };
  s.trash.set(entry.tid, { entry, ...collect(s, rel) });
  remove(s, rel);
  return entry;
}

function restore(s: MockState, tid: string): Node {
  const item = s.trash.get(tid);
  if (!item) throw new Error('missing');
  s.trash.delete(tid);
  const { parent, name } = item.entry;
  return insertSubtree(s, item, joinPath(parent, name), joinPath(parent, uniquify(s, parent, name)));
}

function createEntry(s: MockState, parent: string, name: string, kind: 'file' | 'folder'): Node {
  const rel = joinPath(parent, uniquify(s, parent, name));
  ensureFolders(s, rel);
  if (kind === 'file') s.files.set(rel, '');
  else s.folders.add(rel);
  return nodeFor(s, rel);
}

function snapshot(versions: Map<string, VersionRecord[]>, rel: string, text: string): number {
  const prior = versions.get(rel) ?? [];
  const ms = Math.max(Date.now(), prior[0] ? prior[0].ms + 1 : 0);
  versions.set(rel, [{ ms, words: countWords(text), text }, ...prior].slice(0, MAX_VERSIONS));
  return ms;
}

/** Re-adds every seed file that no longer exists; edited files keep their text. */
function reseed(s: MockState, seed: Record<string, string>): void {
  for (const [rel, text] of Object.entries(seed)) {
    if (s.files.has(rel)) continue;
    ensureFolders(s, rel);
    s.files.set(rel, text);
  }
}

function readVersion(versions: Map<string, VersionRecord[]>, rel: string, ms: number): string {
  const found = (versions.get(rel) ?? []).find((v) => v.ms === ms);
  if (!found) throw new Error('missing');
  return found.text;
}

/**
 * The mock's stand-in for a modification time: a hash of the content, so an
 * edit made "outside" (tests writing `files` directly) changes it, while
 * renames and moves keep it, as they keep mtime on disk.
 */
export function stampOf(text: string): number {
  let hash = 7;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return hash >>> 0;
}

function fileOps(s: MockState): Pick<Backend,
  'listTree' | 'readFile' | 'readStamped' | 'stat' | 'writeFile' | 'createFile' | 'createFolder' | 'rename' | 'moveNode' |
  'trashNode' | 'listTrash' | 'restore' | 'purge' | 'emptyTrash' | 'search' | 'importImage'
> {
  return {
    listTree: async () => listTree(s),
    readFile: async (rel) => {
      requireExists(s, rel);
      return s.files.get(rel) ?? '';
    },
    readStamped: async (rel) => {
      requireExists(s, rel);
      const text = s.files.get(rel) ?? '';
      return { text, stamp: stampOf(text) };
    },
    stat: async (rel) => (s.files.has(rel) ? stampOf(s.files.get(rel) ?? '') : null),
    writeFile: async (rel, text, expectedStamp = null) => {
      if (expectedStamp !== null) {
        const current = s.files.get(rel);
        if (current === undefined) throw MISSING_ON_DISK;
        if (stampOf(current) !== expectedStamp) throw CHANGED_ON_DISK;
      }
      ensureFolders(s, rel);
      s.files.set(rel, text);
      return stampOf(text);
    },
    createFile: async (parent, name) => createEntry(s, parent, name, 'file'),
    createFolder: async (parent, name) => createEntry(s, parent, name, 'folder'),
    rename: async (rel, newName) => {
      requireExists(s, rel);
      const parent = parentOf(rel);
      return relocate(s, rel, joinPath(parent, uniquify(s, parent, newName)));
    },
    moveNode: async (rel, newParent) => moveNode(s, rel, newParent),
    trashNode: async (rel) => trashNode(s, rel),
    listTrash: async () => [...s.trash.values()].map((t) => ({ ...t.entry })),
    restore: async (tid) => restore(s, tid),
    purge: async (tid) => {
      s.trash.delete(tid);
    },
    emptyTrash: async () => s.trash.clear(),
    search: async (query, limit) => search(s, query, limit),
    importImage: async (srcAbs, parent) => createEntry(s, parent, nameOf(srcAbs), 'file').id,
  };
}

export function createMockBackend(seed: Record<string, string> = {}): MockBackend {
  const s = createState(seed);
  const versions = new Map<string, VersionRecord[]>();
  const meta: Meta = cloneMeta(DEFAULT_META);
  let root = '/mock';
  const templates = new Map<string, TemplateFiles>();
  const shared: { name: string; bytes: Uint8Array }[] = [];

  return {
    files: s.files,
    meta,
    templates,
    shared,
    shareFile: async (name, bytes) => { shared.push({ name, bytes }); },
    archiveLibrary: async (name, dest) => {
      if (dest === null) shared.push({ name, bytes: new Uint8Array() });
      return s.files.size;
    },
    restoreArchive: async (path) => {
      const stem = nameOf(path).replace(/\.zip$/i, '');
      const folder = uniquify(s, '', `Restored ${stem}`);
      ensureFolders(s, `${folder}/x`);
      s.files.set(`${folder}/Restored.md`, 'from the archive');
      return folder;
    },
    pickArchive: async () => null,
    listTemplates: async () => [...templates.keys()].sort((a, b) => a.localeCompare(b)),
    readTemplate: async (name) => {
      const found = templates.get(name);
      if (!found) throw new Error(t('The template “{name}” is missing', { name }));
      return found;
    },
    importTemplate: async () => {
      throw new Error(t('Adding templates needs the desktop app'));
    },
    ...fileOps(s),
    getRoot: async () => root,
    setRoot: async (path) => {
      root = path;
      return root;
    },
    snapshot: async (rel, text) => snapshot(versions, rel, text),
    listVersions: async (rel) => (versions.get(rel) ?? []).map(({ ms, words }) => ({ ms, words })),
    readVersion: async (rel, ms) => readVersion(versions, rel, ms),
    readMeta: async () => cloneMeta(meta),
    writeMeta: async (next) => {
      Object.assign(meta, cloneMeta(next));
    },
    // Like the desktop app: bytes saved inside the library become a library file
    // (its text is not kept; only images are saved this way).
    saveBytes: async (absPath) => {
      if (!absPath.startsWith(`${root}/`)) return;
      const rel = absPath.slice(root.length + 1);
      ensureFolders(s, rel);
      s.files.set(rel, '');
    },
    pickFolder: async () => null,
    pickSavePath: async () => null,
    pickImport: async () => [],
    openExternal: async () => undefined,
    print: async () => window.print(),
    printPaper: async () => A4_PAPER,
    setFullscreen: async () => undefined,
    readAuthors: async (rel) => s.authors.get(rel) ?? null,
    writeAuthors: async (rel, json) => {
      s.authors.set(rel, json);
    },
    setWindowTitle: async (title) => {
      document.title = title;
    },
    assetUrl: () => BLANK_GIF,
    seed: async () => reseed(s, seed),
  };
}
