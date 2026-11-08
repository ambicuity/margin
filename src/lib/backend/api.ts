// Tauri implementation of Backend. Command names are the Rust snake_case
// names; argument keys are camelCase (Tauri converts them). Response fields
// are converted from snake_case here, in one place.

import { invoke, convertFileSrc } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { openUrl } from '@tauri-apps/plugin-opener';
import type { Backend, Hit, Meta, Node, PaperSize, TrashEntry, Version, TemplateFiles } from './types';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { t } from '../../i18n';
import { can } from '../../platform';

interface RustNode {
  id: string;
  kind: 'file' | 'folder';
  name: string;
  parent: string;
  modified_ms: number;
  created_ms: number;
  size: number;
}

interface RustTrashEntry {
  tid: string;
  name: string;
  kind: 'file' | 'folder';
  parent: string;
  deleted_ms: number;
}

export interface RustMeta {
  favorites: string[];
  tags: Record<string, string[]>;
  goals: Record<string, number>;
  tabs: string[];
  active: string | null;
  cwd: string | null;
  side_w: number;
  list_w: number;
  /** Absent in meta.json written before Smart Folders could be saved. */
  smart_folders?: { name: string; query: string }[];
}

// Word, RTF and OpenDocument become Markdown (features/palette/importDocument.ts): .docx on
// every device, the others where the system converts them (macOS `textutil`).
const SYSTEM_CONVERTED = ['doc', 'rtf', 'odt'];
const IMPORT_EXTENSIONS = ['md', 'markdown', 'txt', 'csv', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'docx', ...(can('officeImport') ? SYSTEM_CONVERTED : [])];

const fromRustNode = (n: RustNode): Node => ({
  id: n.id,
  kind: n.kind,
  name: n.name,
  parent: n.parent,
  modifiedMs: n.modified_ms,
  createdMs: n.created_ms,
  size: n.size,
});

const fromRustTrash = (t: RustTrashEntry): TrashEntry => ({
  tid: t.tid,
  name: t.name,
  kind: t.kind,
  parent: t.parent,
  deletedMs: t.deleted_ms,
});

export const fromRustMeta = (m: RustMeta): Meta => ({
  favorites: m.favorites,
  tags: m.tags,
  goals: m.goals,
  tabs: m.tabs,
  active: m.active,
  cwd: m.cwd,
  sideW: m.side_w,
  listW: m.list_w,
  smartFolders: m.smart_folders ?? [],
});

export const toRustMeta = (m: Meta): RustMeta => ({
  favorites: m.favorites,
  tags: m.tags,
  goals: m.goals,
  tabs: m.tabs,
  active: m.active,
  cwd: m.cwd,
  side_w: m.sideW,
  list_w: m.listW,
  smart_folders: m.smartFolders,
});

const toList = (picked: string | string[] | null): string[] => {
  if (picked === null) return [];
  return Array.isArray(picked) ? picked : [picked];
};

export function createTauriBackend(): Backend {
  let root = '';

  const rememberRoot = (path: string): string => {
    root = path;
    return path;
  };

  return {
    getRoot: () => invoke<string>('get_root').then(rememberRoot),
    setRoot: (path) => invoke<string>('set_root', { path }).then(rememberRoot),
    listTree: () => invoke<RustNode[]>('list_tree').then((nodes) => nodes.map(fromRustNode)),
    readFile: (rel) => invoke<string>('read_file', { rel }),
    readStamped: (rel) =>
      invoke<{ text: string; mtime_ms: number }>('read_file_stamped', { rel }).then((r) => ({ text: r.text, stamp: r.mtime_ms })),
    stat: (rel) => invoke<number | null>('stat_file', { rel }),
    writeFile: (rel, text, expectedStamp = null) => invoke<number>('write_file', { rel, text, expectedMs: expectedStamp }),
    createFile: (parent, name) => invoke<RustNode>('create_file', { parent, name }).then(fromRustNode),
    createFolder: (parent, name) => invoke<RustNode>('create_folder', { parent, name }).then(fromRustNode),
    rename: (rel, newName) => invoke<RustNode>('rename', { rel, newName }).then(fromRustNode),
    moveNode: (rel, newParent) => invoke<RustNode>('move_node', { rel, newParent }).then(fromRustNode),
    trashNode: (rel) => invoke<RustTrashEntry>('trash_node', { rel }).then(fromRustTrash),
    listTrash: () => invoke<RustTrashEntry[]>('list_trash').then((list) => list.map(fromRustTrash)),
    restore: (tid) => invoke<RustNode>('restore', { tid }).then(fromRustNode),
    purge: (tid) => invoke<void>('purge', { tid }),
    emptyTrash: () => invoke<void>('empty_trash'),
    snapshot: (rel, text) => invoke<number>('snapshot', { rel, text }),
    listVersions: (rel) => invoke<Version[]>('list_versions', { rel }),
    readVersion: (rel, ms) => invoke<string>('read_version', { rel, ms }),
    readMeta: () => invoke<RustMeta>('read_meta').then(fromRustMeta),
    writeMeta: (meta) => invoke<void>('write_meta', { meta: toRustMeta(meta) }),
    search: (query, limit) => invoke<Hit[]>('search', { query, limit }),
    importImage: (srcAbs, parent) => invoke<string>('import_image', { srcAbs, parent }),
    listTemplates: () => invoke<string[]>('list_templates'),
    readTemplate: (name) => invoke<TemplateFiles>('read_template', { name }),
    importTemplate: (path) => invoke<string>('import_template', { path }),
    saveBytes: (absPath, bytes) => invoke<void>('save_bytes', { absPath, bytes: Array.from(bytes) }),
    // iOS: the document picker, kept with a bookmark so the library opens again next launch (src-tauri/src/library_folder.rs).
    pickFolder: (purpose) => (can('folderBookmarks')
      ? invoke<string | null>('pick_folder', { keep: purpose === 'library' })
      : open({ directory: true }).then((p) => (typeof p === 'string' ? p : null))),
    pickSavePath: (defaultName) => save({ defaultPath: defaultName }),
    shareFile: (name, bytes) => invoke<void>('share_file', { name, bytes: Array.from(bytes) }),
    archiveLibrary: (name, dest) => invoke<number>('archive_library', { name, dest }),
    restoreArchive: (path) => invoke<string>('restore_archive', { path }),
    pickArchive: () => open({ filters: [{ name: t('Library archive'), extensions: ['zip'] }] }).then((p) => (typeof p === 'string' ? p : null)),
    pickImport: () =>
      open({ multiple: true, filters: [{ name: t('Documents'), extensions: IMPORT_EXTENSIONS }] }).then(toList),
    openExternal: (url) => openUrl(url),
    print: (title) => invoke<void>('print_page', { title: title ?? null }),
    printPaper: () => invoke<PaperSize>('print_paper'),
    // iPhone and iPad have one full-screen window without a title.
    setWindowTitle: (title) => (can('windowChrome') ? getCurrentWindow().setTitle(title) : Promise.resolve()),
    setFullscreen: (on) => (can('windowChrome') ? getCurrentWindow().setFullscreen(on) : Promise.resolve()),
    readAuthors: (rel) => invoke<string | null>('read_authors', { rel }),
    writeAuthors: (rel, json) => invoke<void>('write_authors', { rel, json }),
    assetUrl: (rel) => (root ? convertFileSrc(`${root}/${rel}`) : ''),
    seed: () => invoke<void>('seed'),
  };
}
