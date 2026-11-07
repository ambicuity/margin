// Transient UI state: panels, popovers, the context menu and the toast.

import { create } from 'zustand';
import { LIST_DEFAULT_WIDTH, SIDEBAR_DEFAULT_WIDTH } from '../features/shell/panelWidths';
import { t } from '../i18n';

export type Layout = 'full' | 'split';
export type PreviewKind = 'web' | 'pdf';
export type PanelKey = 'sidebar' | 'list' | 'preview';

/** The document inspector's tab (right edge of the document), or closed. */
export type InspectorTab = 'outline' | 'statistics';

/** A spelling or grammar issue under the pointer, with what macOS suggests. */
export interface CheckAtPointer {
  kind: 'spelling' | 'grammar';
  from: number;
  to: number;
  word: string;
  language: string;
  suggestions: string[];
  /** Grammar: what is wrong. */
  message?: string | null;
}

export interface CtxMenu {
  kind: string;
  id: string | null;
  x: number;
  y: number;
  /** Editor menu: the misspelling or grammar issue that was right-clicked. */
  check?: CheckAtPointer;
}

export interface ViewState {
  sidebar: boolean;
  list: boolean;
  preview: boolean;
  layout: Layout;
  pkind: PreviewKind;
  pop: string | null;
  ctx: CtxMenu | null;
  toast: string;
  sideW: number;
  listW: number;
  listFocus: boolean;
  /** Distraction free: only the text, full screen. */
  zen: boolean;
  inspector: InspectorTab | null;
  /** Text the command palette starts with the next time it opens (a margin://search link). */
  paletteSeed: string;
  /** The panels as they were before distraction free, put back on exit. */
  zenRestore: Pick<ViewState, PanelKey | 'inspector'> | null;
}

export interface ViewActions {
  set(partial: Partial<ViewState>): void;
  toggle(key: PanelKey): void;
  openPop(name: string): void;
  closePop(): void;
  openCtx(ctx: CtxMenu): void;
  closeCtx(): void;
  flash(msg: string): void;
  setLayout(layout: Layout): void;
  setPkind(kind: PreviewKind): void;
  setZen(on: boolean): void;
  /** Opens the inspector on `tab`; the same tab again closes it. */
  toggleInspector(tab: InspectorTab): void;
}

export const TOAST_MS = 2600;

export const initialViewState: ViewState = {
  sidebar: true,
  list: true,
  preview: false,
  layout: 'full',
  pkind: 'web',
  pop: null,
  ctx: null,
  toast: '',
  sideW: SIDEBAR_DEFAULT_WIDTH,
  listW: LIST_DEFAULT_WIDTH,
  listFocus: false,
  zen: false,
  inspector: null,
  paletteSeed: '',
  zenRestore: null,
};

/** Shown on entering Distraction Free; cleared when the mode ends. */
export const ZEN_TOAST = t('Distraction free. Press Esc to return.');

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
  setLayout: (layout) => update({ layout }),
  setPkind: (kind) => update({ pkind: kind }),
  setZen: (on) => {
    const s = get();
    if (on === s.zen) return;
    if (on) {
      update({
        zen: true,
        zenRestore: { sidebar: s.sidebar, list: s.list, preview: s.preview, inspector: s.inspector },
        sidebar: false, list: false, preview: false, inspector: null, pop: null, ctx: null,
      });
      return;
    }
    // The mode's own hint goes with it; any other message stays to be read.
    const isZenHint = s.toast === ZEN_TOAST;
    if (isZenHint && toastTimer) clearTimeout(toastTimer);
    if (isZenHint) toastTimer = null;
    update({ zen: false, zenRestore: null, ...(isZenHint ? { toast: '' } : {}), ...(s.zenRestore ?? {}) });
  },
  toggleInspector: (tab) => update({ inspector: get().inspector === tab ? null : tab }),
}));
