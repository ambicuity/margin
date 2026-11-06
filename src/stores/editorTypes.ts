import type { Version } from '../lib/backend';

export interface EditorState {
  activeId: string | null;
  texts: Record<string, string>;
  caret: number;
  /** The other end of the selection; equals `caret` when nothing is selected. */
  anchor: number;
  dirty: string[];
  missing: string[];
  tabs: string[];
  hist: string[];
  fwd: string[];
  versions: Record<string, Version[]>;
}

export interface OpenOptions {
  push?: boolean;
  keep?: boolean;
}

export interface EditorActions {
  open(id: string, opts?: OpenOptions): Promise<void>;
  setText(id: string, text: string): void;
  /** Saves, checking for changes made outside Margin; false when the text is not on disk. */
  save(id: string): Promise<boolean>;
  /** ⌘S: saves now, recreating a file that was moved or deleted outside Margin. */
  saveNow(id: string): Promise<boolean>;
  setCaret(n: number): void;
  setSelection(anchor: number, head: number): void;
  closeTab(id: string): Promise<void>;
  cycleTab(delta: number): Promise<void>;
  back(): Promise<void>;
  forward(): Promise<void>;
  openInTab(id: string): Promise<void>;
  loadVersions(id: string): Promise<void>;
  restoreVersion(id: string, ms: number): Promise<void>;
  /** Reloads a clean document that changed on disk, or marks it missing. */
  revalidate(id: string): Promise<void>;
  remapId(oldId: string, newId: string): void;
  forget(ids: string[]): void;
  /** Saves every unsaved document; resolves false if any write failed. */
  flushAll(): Promise<boolean>;
}

export type EditorStore = EditorState & EditorActions;
export type SetEditor = (partial: Partial<EditorState> | ((s: EditorStore) => Partial<EditorState>)) => void;
export type GetEditor = () => EditorStore;

export interface EditorCtx {
  set: SetEditor;
  get: GetEditor;
}

export const SAVE_DELAY_MS = 300;
export const SNAPSHOT_GAP_MS = 120_000;
export const HISTORY_MAX = 50;

export const initialEditorState: EditorState = {
  activeId: null,
  texts: {},
  caret: 0,
  anchor: 0,
  dirty: [],
  missing: [],
  tabs: [],
  hist: [],
  fwd: [],
  versions: {},
};
