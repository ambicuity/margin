// Frontend-facing shapes for the Rust backend commands (Task 2), in camelCase.
// Paths (`id`, `parent`, `rel`) are relative to the library root; "" is the root.

export type NodeKind = 'file' | 'folder';

export interface Node {
  id: string;
  kind: NodeKind;
  name: string;
  parent: string;
  modifiedMs: number;
  createdMs: number;
  size: number;
}

export interface TrashEntry {
  tid: string;
  name: string;
  kind: NodeKind;
  parent: string;
  deletedMs: number;
}

export interface Version {
  ms: number;
  words: number;
}

export interface PaperSize {
  width: number;
  height: number;
}

/** A4 in points. */
export const A4_PAPER: PaperSize = { width: 595, height: 842 };

/** A saved search under Smart Folders. */
export interface SmartFolder {
  name: string;
  query: string;
}

export interface Meta {
  favorites: string[];
  tags: Record<string, string[]>;
  goals: Record<string, number>;
  tabs: string[];
  active: string | null;
  cwd: string | null;
  sideW: number;
  listW: number;
  smartFolders: SmartFolder[];
}

export interface Stamped {
  text: string;
  stamp: number;
}

export const CHANGED_ON_DISK = 'changed-on-disk';
export const MISSING_ON_DISK = 'missing-on-disk';

export interface Hit {
  rel: string;
  line: number;
  snippet: string;
}

export interface Backend {
  getRoot(): Promise<string>;
  setRoot(path: string): Promise<string>;
  listTree(): Promise<Node[]>;
  readFile(rel: string): Promise<string>;
  /** Text plus its on-disk stamp (modification time), for conflict-checked saves. */
  readStamped(rel: string): Promise<Stamped>;
  /** The current stamp, or null when the file no longer exists. */
  stat(rel: string): Promise<number | null>;
  /**
   * Writes and returns the new stamp. With `expectedStamp`, rejects with
   * CHANGED_ON_DISK / MISSING_ON_DISK when the file changed or vanished outside Margin.
   */
  writeFile(rel: string, text: string, expectedStamp?: number | null): Promise<number>;
  createFile(parent: string, name: string): Promise<Node>;
  createFolder(parent: string, name: string): Promise<Node>;
  rename(rel: string, newName: string): Promise<Node>;
  moveNode(rel: string, newParent: string): Promise<Node>;
  trashNode(rel: string): Promise<TrashEntry>;
  listTrash(): Promise<TrashEntry[]>;
  restore(tid: string): Promise<Node>;
  purge(tid: string): Promise<void>;
  emptyTrash(): Promise<void>;
  snapshot(rel: string, text: string): Promise<number>;
  listVersions(rel: string): Promise<Version[]>;
  readVersion(rel: string, ms: number): Promise<string>;
  readMeta(): Promise<Meta>;
  writeMeta(meta: Meta): Promise<void>;
  search(query: string, limit: number): Promise<Hit[]>;
  importImage(srcAbs: string, parent: string): Promise<string>;
  saveBytes(absPath: string, bytes: Uint8Array): Promise<void>;
  /**
   * A folder chosen by the writer, or null when cancelled. 'library': it becomes the library
   * and stays reachable across launches (iOS keeps a bookmark); 'import': only read now.
   */
  pickFolder(purpose: 'library' | 'import'): Promise<string | null>;
  pickSavePath(defaultName: string): Promise<string | null>;
  /**
   * Writes the whole library as a .zip named `name`: to `dest` (a save-panel path) or, when null,
   * to the share sheet (iOS). Resolves to the number of files archived.
   */
  archiveLibrary(name: string, dest: string | null): Promise<number>;
  /** Unpacks a library archive into a new "Restored …" folder; resolves to its library-relative id. */
  restoreArchive(path: string): Promise<string>;
  /** A .zip chosen by the writer, or null. */
  pickArchive(): Promise<string | null>;
  /** iPhone and iPad: hands a named file to the share sheet (Save to Files, AirDrop, Mail…). */
  shareFile(name: string, bytes: Uint8Array): Promise<void>;
  pickImport(): Promise<string[]>;
  openExternal(url: string): Promise<void>;
  /** Opens the system print panel for the current page (PDF export). */
  print(title?: string): Promise<void>;
  /** The print panel's paper size in points (A4 or US Letter by region); A4 where unknown. */
  printPaper(): Promise<PaperSize>;
  /** Sets the window title (Window menu, Mission Control, and the name the print panel gives a PDF). */
  setWindowTitle(title: string): Promise<void>;
  /** Native macOS full screen for the window. */
  setFullscreen(on: boolean): Promise<void>;
  /** The authorship sidecar saved for a document (see lib/authors/spans.ts), or null. */
  readAuthors(rel: string): Promise<string | null>;
  writeAuthors(rel: string, json: string): Promise<void>;
  assetUrl(rel: string): string;
  /** Re-creates any welcome document that is missing; existing files are untouched. */
  seed(): Promise<void>;
  /** Custom templates kept in the library (.margin/templates/). */
  listTemplates(): Promise<string[]>;
  readTemplate(name: string): Promise<TemplateFiles>;
  /** Copies a template folder (or iA .iatemplate bundle) in; returns its name. */
  importTemplate(path: string): Promise<string>;
}

export interface TemplateFiles {
  css: string;
  /** document.html for exported HTML, when the template has one with {{body}}. */
  html: string | null;
}

export const DEFAULT_META: Meta = {
  favorites: [],
  tags: {},
  goals: {},
  tabs: [],
  active: null,
  cwd: null,
  sideW: 220,
  listW: 300,
  smartFolders: [],
};

export const MAX_VERSIONS = 40;
