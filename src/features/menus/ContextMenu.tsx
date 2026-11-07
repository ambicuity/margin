/** Right-click menu for files, folders, locations, favorites, trash rows and the editor. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useView, type CtxMenu } from '../../stores/view';
import { MenuItem } from '../shared/MenuItem';
import { Popover } from '../shared/Popover';
import { contextItems } from './contextItems';
import { isSep, type CtxEntry, type CtxItem } from './menuTypes';
import './menus.css';
import { t } from '../../i18n';

export const MENU_WIDTH = 250;
const ROW_H = 28;
const SEP_H = 11;
const PADDING = 10;
const EDGE = 4;
const BOTTOM_GAP = 8;

let itemsOverride: ((ctx: CtxMenu) => CtxEntry[]) | null = null;
/** Tests: show these entries instead of the real ones. */
export function setContextItemsForTests(fn: ((ctx: CtxMenu) => CtxEntry[]) | null): void {
  itemsOverride = fn;
}

const heightOf = (entries: CtxEntry[]): number => entries.reduce((h, e) => h + (isSep(e) ? SEP_H : ROW_H), PADDING);

/** Prototype ctxX/ctxY: keep the whole menu inside the window. */
export function clampMenu(x: number, y: number, entries: CtxEntry[]): { x: number; y: number } {
  return {
    x: Math.max(EDGE, Math.min(x, window.innerWidth - MENU_WIDTH)),
    y: Math.max(EDGE, Math.min(y, window.innerHeight - heightOf(entries) - BOTTOM_GAP)),
  };
}

type Select = (run: CtxItem['run']) => void;

const menuItemsIn = (el: HTMLElement): HTMLElement[] =>
  Array.from(el.querySelectorAll<HTMLElement>(':scope > [role="menuitem"]:not([disabled])'));

/** How long the pointer may be between a row and its submenu before it closes. */
const HOVER_GRACE_MS = 250;
const SUB_GAP = 2;

/** Where the submenu goes: beside its row, inside the window. */
function submenuPosition(row: DOMRect, entries: CtxEntry[], opensLeft: boolean): { left: number; top: number } {
  const left = opensLeft ? row.left - MENU_WIDTH - SUB_GAP : row.right + SUB_GAP;
  const top = Math.min(row.top - 5, window.innerHeight - heightOf(entries) - BOTTOM_GAP);
  return { left: Math.max(EDGE, left), top: Math.max(EDGE, top) };
}

interface SubmenuProps {
  entry: CtxItem;
  select: Select;
  opensLeft: boolean;
  /** The open submenu's element, so a click in it doesn't close the whole menu. */
  subRef: RefObject<HTMLDivElement>;
}

/**
 * A row that opens its own menu beside it: on hover, → or Enter; ← or Esc goes
 * back. The submenu is drawn at the top of the page, not inside the menu: WebKit
 * doesn't paint a child that sticks out of a blurred panel (the text showed through).
 */
function SubmenuRow({ entry, select, opensLeft, subRef }: SubmenuProps) {
  const [open, setOpen] = useState(false);
  const rowRef = useRef<HTMLButtonElement>(null);
  const focusFirst = useRef(false);
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stay = (): void => {
    if (leaving.current) clearTimeout(leaving.current);
    leaving.current = null;
  };
  const leave = (): void => {
    stay();
    leaving.current = setTimeout(() => setOpen(false), HOVER_GRACE_MS);
  };
  useEffect(() => stay, []);
  useLayoutEffect(() => {
    if (!open || !focusFirst.current || !subRef.current) return;
    focusFirst.current = false;
    menuItemsIn(subRef.current)[0]?.focus();
  }, [open, subRef]);
  const openAndFocus = (): void => {
    stay();
    if (open && subRef.current) menuItemsIn(subRef.current)[0]?.focus();
    else focusFirst.current = true;
    setOpen(true);
  };
  const close = (): void => {
    setOpen(false);
    rowRef.current?.focus();
  };
  const onRowKey = (e: KeyboardEvent<HTMLButtonElement>): void => {
    if (entry.disabled || !['ArrowRight', 'Enter', ' '].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    openAndFocus();
  };
  const onPanelKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const panel = subRef.current;
    if (!panel) return;
    if (e.key === 'ArrowLeft' || e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const items = menuItemsIn(panel);
      const index = items.indexOf(document.activeElement as HTMLElement);
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      items[(index + delta + items.length) % items.length]?.focus();
    }
  };
  const row = rowRef.current?.getBoundingClientRect();
  const place = open && row ? submenuPosition(row, entry.submenu ?? [], opensLeft) : null;
  return (
    <div className="ctx-menu__parent" onMouseEnter={() => { stay(); if (!entry.disabled) setOpen(true); }} onMouseLeave={leave}>
      <button ref={rowRef} type="button" role="menuitem" className="menu-item ctx-menu__opener" aria-haspopup="menu" aria-expanded={open}
        disabled={entry.disabled} aria-disabled={entry.disabled} onKeyDown={onRowKey} onClick={(e) => { e.stopPropagation(); if (!entry.disabled) openAndFocus(); }}>
        <span className="menu-item__label">{entry.label}</span>
        <span className="menu-item__kbd" aria-hidden="true">›</span>
      </button>
      {open && createPortal(
        <div ref={subRef} role="menu" aria-label={entry.label} className="popover popover--fixed ctx-menu ctx-menu__sub"
          style={place ?? undefined} onKeyDown={onPanelKey} onMouseEnter={stay} onMouseLeave={leave}
          onMouseOver={(e) => (e.target as HTMLElement).closest<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true })}
          onMouseDown={(e) => e.stopPropagation()}>
          <Entries entries={entry.submenu ?? []} select={select} opensLeft={opensLeft} subRef={subRef} />
        </div>,
        document.body,
      )}
    </div>
  );
}

function Entries({ entries, select, opensLeft, subRef }: Omit<SubmenuProps, 'entry'> & { entries: CtxEntry[] }) {
  return (
    <>
      {entries.map((entry, i) => {
        if (isSep(entry)) return <div key={`sep-${i}`} role="separator" className="ctx-menu__sep" />;
        if (entry.submenu) return <SubmenuRow key={entry.label} entry={entry} select={select} opensLeft={opensLeft} subRef={subRef} />;
        return (
          <MenuItem key={entry.label} label={entry.label} kbd={entry.kbd} checked={entry.checked}
            danger={entry.danger} disabled={entry.disabled} onSelect={() => select(entry.run)} />
        );
      })}
    </>
  );
}

export function ContextMenu() {
  const ctx = useView((s) => s.ctx);
  const closeCtx = useView((s) => s.closeCtx);
  const entries = useMemo(() => (ctx ? (itemsOverride ?? contextItems)(ctx) : []), [ctx]);
  const subRef = useRef<HTMLDivElement>(null);
  if (!ctx || entries.length === 0) return null;
  const { x, y } = clampMenu(ctx.x, ctx.y, entries);
  // A submenu opens to the right unless that would leave the window.
  const opensLeft = x + 2 * MENU_WIDTH > window.innerWidth;

  const select: Select = (run) => {
    closeCtx();
    if (!run) return;
    Promise.resolve(run()).catch((error: unknown) => {
      console.error('Context menu action failed', error);
      useView.getState().flash(t('Something went wrong'));
    });
  };

  return (
    <Popover role="menu" label={t('Context menu')} x={x} y={y} onClose={closeCtx} ignoreRef={subRef} className="ctx-menu">
      <Entries entries={entries} select={select} opensLeft={opensLeft} subRef={subRef} />
    </Popover>
  );
}
