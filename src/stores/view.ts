// Transient UI state: panels, popovers, the context menu and the toast.

import { create } from 'zustand';

export type Layout = 'full' | 'split';
export type PreviewKind = 'web' | 'pdf';
export type FocusMode = 'off' | 'sentence' | 'paragraph';
export type PanelKey = 'sidebar' | 'list' | 'preview';

export interface CtxMenu {
  kind: string;
  id: string | null;
  x: number;
  y: number;
}

export interface ViewState {
  sidebar: boolean;
  list: boolean;
  preview: boolean;
  layout: Layout;
  pkind: PreviewKind;
  focus: FocusMode;
  pop: string | null;
  ctx: CtxMenu | null;
  toast: string;
  sideW: number;
  listW: number;
  listFocus: boolean;
  /** Distraction free: only the text, full screen. */
  zen: boolean;
  /** The panels as they were before distraction free, put back on exit. */
  zenRestore: Pick<ViewState, PanelKey> | null;
}

export interface ViewActions {
  set(partial: Partial<ViewState>): void;
  toggle(key: PanelKey): void;
  openPop(name: string): void;
  closePop(): void;
  openCtx(ctx: CtxMenu): void;
  closeCtx(): void;
  flash(msg: string): void;
  setFocus(mode: FocusMode): void;
  setLayout(layout: Layout): void;
  setPkind(kind: PreviewKind): void;
  setZen(on: boolean): void;
}

export const TOAST_MS = 2600;

export const initialViewState: ViewState = {
  sidebar: true,
  list: true,
  preview: false,
  layout: 'full',
  pkind: 'web',
  focus: 'off',
  pop: null,
  ctx: null,
  toast: '',
  sideW: 220,
  listW: 300,
  listFocus: false,
  zen: false,
  zenRestore: null,
};

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useView = create<ViewState & ViewActions>()((update, get) => ({
  ...initialViewState,
  set: (partial) => update(partial),
  toggle: (key) => update({ [key]: !get()[key] }),
  openPop: (name) => update({ pop: name, ctx: null }),
  closePop: () => update({ pop: null }),
  openCtx: (ctx) => update({ ctx, pop: null }),
  closeCtx: () => update({ ctx: null }),
  flash: (msg) => {
    if (toastTimer) clearTimeout(toastTimer);
    update({ toast: msg });
    toastTimer = setTimeout(() => {
      toastTimer = null;
      update({ toast: '' });
    }, TOAST_MS);
  },
  setFocus: (mode) => update({ focus: mode }),
  setLayout: (layout) => update({ layout }),
  setPkind: (kind) => update({ pkind: kind }),
  setZen: (on) => {
    const s = get();
    if (on === s.zen) return;
    if (on) {
      update({ zen: true, zenRestore: { sidebar: s.sidebar, list: s.list, preview: s.preview }, sidebar: false, list: false, preview: false, pop: null, ctx: null });
      return;
    }
    update({ zen: false, zenRestore: null, ...(s.zenRestore ?? {}) });
  },
}));
