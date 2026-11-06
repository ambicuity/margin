import type { Node, SmartFolder, TrashEntry } from '../lib/backend';

export interface LibraryState {
  root: string;
  nodes: Node[];
  cwd: string;
  favorites: string[];
  tagsMeta: Record<string, string[]>;
  goals: Record<string, number>;
  trash: TrashEntry[];
  smartFolders: SmartFolder[];
  selection: string[];
  filter: string;
  loaded: boolean;
}

export interface LibraryActions {
  load(): Promise<void>;
  refresh(): Promise<void>;
  setCwd(id: string): void;
  setFilter(filter: string): void;
  setSelection(ids: string[]): void;
  newDoc(): Promise<string>;
  newFolder(): Promise<string>;
  rename(id: string, name: string): Promise<void>;
  moveNode(id: string, parent: string): Promise<void>;
  trashNode(id: string): Promise<void>;
  restore(tid: string): Promise<void>;
  purge(tid: string): Promise<void>;
  emptyTrash(): Promise<void>;
  toggleFav(id: string): void;
  setGoal(id: string, words: number): void;
  setTags(id: string, tags: string[]): void;
  /** Saves a search under Smart Folders and shows it; returns the name used. */
  saveSmartFolder(name: string, query: string): string;
  removeSmartFolder(name: string): void;
  saveMeta(): Promise<void>;
}

export type LibraryStore = LibraryState & LibraryActions;

export interface LibraryCtx {
  set: (partial: Partial<LibraryState>) => void;
  get: () => LibraryStore;
}

export const UNTITLED_NAME = 'Untitled.md';
/** Opened when no document was active, so a new library starts on the guide. */
export const WELCOME_FILE = 'Welcome.md';
export const NEW_FOLDER_NAME = 'New Folder';

export const initialLibraryState: LibraryState = {
  root: '',
  nodes: [],
  cwd: '',
  favorites: [],
  tagsMeta: {},
  goals: {},
  trash: [],
  smartFolders: [],
  selection: [],
  filter: '',
  loaded: false,
};
