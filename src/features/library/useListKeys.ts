// Keyboard handling for the library list, ported from the prototype `listKey`.

import { useRef, type KeyboardEvent } from 'react';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { getEditorHandle } from '../document/editorRef';
import { trashAll } from '../sidebar/sidebarActions';
import { parentCwd } from './LibraryToolbar';

export interface ListItem {
  id: string;
  kind: 'file' | 'folder';
  name: string;
}

export interface ListKeyContext {
  order: ListItem[];
  cursor: string | null;
  setCursor(id: string | null): void;
}

export const TYPE_AHEAD_MS = 800;

type Handler = (e: KeyboardEvent<HTMLElement>, i: number) => boolean;

function makeGo(ctx: ListKeyContext) {
  return (j: number): void => {
    const item = ctx.order[Math.max(0, Math.min(ctx.order.length - 1, j))];
    if (!item) return;
    ctx.setCursor(item.id);
    useLibrary.getState().setSelection([]);
    if (item.kind === 'file') void useEditor.getState().open(item.id, { keep: true });
  };
}

function goUp(ctx: ListKeyContext): boolean {
  const { cwd, setCwd } = useLibrary.getState();
  const parent = parentCwd(cwd);
  if (parent === null) return false;
  ctx.setCursor(cwd);
  setCwd(parent);
  return true;
}

function enter(ctx: ListKeyContext, e: KeyboardEvent<HTMLElement>, i: number): boolean {
  const item = ctx.order[i];
  if (!item) return false;
  if (item.kind === 'folder') {
    ctx.setCursor(null);
    useLibrary.getState().setCwd(item.id);
  } else if (e.key === 'Enter') {
    void useEditor.getState().open(item.id).then(() => getEditorHandle()?.focus());
  }
  return true;
}

function commandKeys(ctx: ListKeyContext): Handler {
  return (e, i) => {
    const meta = e.metaKey || e.ctrlKey;
    if ((e.key === 'Backspace' && meta) || e.key === 'Delete') {
      const { selection } = useLibrary.getState();
      const item = ctx.order[i];
      void trashAll(selection.length ? selection : item ? [item.id] : []);
      return true;
    }
    if (meta && e.key.toLowerCase() === 'a') {
      e.stopPropagation();
      useLibrary.getState().setSelection(ctx.order.filter((o) => o.kind === 'file').map((o) => o.id));
      return true;
    }
    return false;
  };
}

function navKeys(ctx: ListKeyContext): Handler {
  const go = makeGo(ctx);
  return (e, i) => {
    if (e.key === 'ArrowUp' && e.metaKey) return goUp(ctx);
    if (e.key === 'ArrowDown') return go(i < 0 ? 0 : i + 1), true;
    if (e.key === 'ArrowUp') return go(i < 0 ? 0 : i - 1), true;
    if (e.key === 'Home') return go(0), true;
    if (e.key === 'End') return go(ctx.order.length - 1), true;
    if (e.key === 'Enter' || e.key === 'ArrowRight') return enter(ctx, e, i);
    if (e.key === 'ArrowLeft') return goUp(ctx);
    return false;
  };
}

export function useListKeys(ctx: ListKeyContext) {
  const typed = useRef({ text: '', at: 0 });

  const typeAhead = (key: string): void => {
    const now = Date.now();
    const text = (now - typed.current.at < TYPE_AHEAD_MS ? typed.current.text : '') + key.toLowerCase();
    typed.current = { text, at: now };
    const j = ctx.order.findIndex((o) => o.name.toLowerCase().startsWith(text));
    if (j >= 0) makeGo(ctx)(j);
  };

  return (e: KeyboardEvent<HTMLElement>): void => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Escape') {
      if (useLibrary.getState().selection.length) {
        e.stopPropagation();
        useLibrary.getState().setSelection([]);
      }
      return;
    }
    if (!ctx.order.length) return;
    const activeId = useEditor.getState().activeId;
    const cur = ctx.order.some((o) => o.id === ctx.cursor) ? ctx.cursor : activeId;
    const i = ctx.order.findIndex((o) => o.id === cur);
    if (navKeys(ctx)(e, i) || commandKeys(ctx)(e, i)) {
      e.preventDefault();
      return;
    }
    if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey) typeAhead(e.key);
  };
}
