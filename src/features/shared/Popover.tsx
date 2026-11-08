// Glass panel floating over the UI: closes on Escape and on a mousedown
// outside, keeps Tab inside, and (for menus) moves between items with arrows.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import './shared.css';
import { createPortal } from 'react-dom';

export interface AnchorRect {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

export interface PopoverProps {
  role?: 'menu' | 'dialog';
  label: string;
  onClose(): void;
  /** Viewport rect of the control the panel hangs below. */
  anchor?: AnchorRect;
  /** Viewport point to place the top-left corner at (context menus). */
  x?: number;
  y?: number;
  /** Which edge of `anchor` the panel aligns to. */
  align?: 'left' | 'right';
  /** Elements whose mousedown must not close the panel (the trigger button). */
  ignoreRef?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
}

const ANCHOR_GAP = 6;
const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusables(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
}

function positionStyle(props: PopoverProps, above: boolean): CSSProperties | undefined {
  const { anchor, x, y, align = 'left' } = props;
  if (x !== undefined && y !== undefined) return { left: x, top: y };
  if (!anchor) return undefined;
  const vertical = above
    ? { bottom: window.innerHeight - anchor.top + ANCHOR_GAP }
    : { top: anchor.bottom + ANCHOR_GAP };
  if (align === 'right') return { ...vertical, right: window.innerWidth - anchor.right };
  return { ...vertical, left: anchor.left };
}

/** Space kept between a panel and the window's edge. */
export const EDGE_MARGIN = 8;

/**
 * How far to slide an anchored panel sideways so all of it is on screen: a
 * right-aligned menu under a button near the left edge of a phone would
 * otherwise start off the screen. 0 when it already fits.
 */
export function fitShift(left: number, width: number, viewportWidth: number, margin = EDGE_MARGIN): number {
  if (width + 2 * margin >= viewportWidth) return margin - left;
  if (left < margin) return margin - left;
  const overflow = left + width - (viewportWidth - margin);
  return overflow > 0 ? -overflow : 0;
}

/** The sideways shift that keeps an anchored panel inside the window (see fitShift). */
function useFitShift(panelRef: RefObject<HTMLDivElement | null>, props: PopoverProps): number {
  const [shift, setShift] = useState(0);
  const { anchor, align = 'left' } = props;
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || !anchor) return;
    // Layout width: the pop-in animation scales the panel, which shrinks its bounding box for a moment.
    const width = panel.offsetWidth || panel.getBoundingClientRect().width;
    // Where positionStyle puts it, from the anchor alone (not from the shifted panel: no feedback loop).
    const left = align === 'right' ? anchor.right - width : anchor.left;
    setShift(fitShift(left, width, window.innerWidth));
    // Callers build a new anchor object each render; only its edges matter.
  }, [panelRef, anchor?.left, anchor?.right, align]); // eslint-disable-line react-hooks/exhaustive-deps
  return shift;
}

/**
 * Whether an anchored panel should open above its control: when hanging below
 * would run past the bottom of the window and there is more room above (a
 * control at the bottom of the window, like the preview bar).
 */
function useOpensAbove(panelRef: RefObject<HTMLDivElement | null>, anchor: AnchorRect | undefined): boolean {
  const [above, setAbove] = useState(false);
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || !anchor) return;
    const height = panel.getBoundingClientRect().height;
    const roomBelow = window.innerHeight - anchor.bottom - ANCHOR_GAP;
    const roomAbove = anchor.top - ANCHOR_GAP;
    setAbove(height > roomBelow && roomAbove > roomBelow);
    // Callers build a new anchor object each render; only its edges matter.
  }, [panelRef, anchor?.top, anchor?.bottom]);
  return above;
}

function cycleFocus(panel: HTMLElement, backwards: boolean): void {
  const items = focusables(panel);
  if (!items.length) return;
  const index = items.indexOf(document.activeElement as HTMLElement);
  const next = index < 0 ? 0 : (index + (backwards ? -1 : 1) + items.length) % items.length;
  items[next]?.focus();
}

function stepMenu(panel: HTMLElement, delta: number): void {
  // This menu's own items: not those of a submenu open inside it.
  const items = Array.from(panel.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'))
    .filter((item) => item.parentElement?.closest('[role="menu"]') === panel);
  if (!items.length) return;
  const index = items.indexOf(document.activeElement as HTMLElement);
  const next = index < 0 ? (delta > 0 ? 0 : items.length - 1) : (index + delta + items.length) % items.length;
  items[next]?.focus();
}

/** In a menu the row under the pointer takes the focus, so only one row is ever highlighted. */
function followPointer(e: MouseEvent<HTMLDivElement>): void {
  const item = (e.target as HTMLElement).closest<HTMLElement>('[role="menuitem"]:not([disabled])');
  if (item && item !== document.activeElement && e.currentTarget.contains(item)) item.focus({ preventScroll: true });
}

function useDismiss(panelRef: RefObject<HTMLDivElement | null>, onClose: () => void, ignoreRef?: RefObject<HTMLElement | null>) {
  const latest = useRef({ onClose, ignoreRef });
  latest.current = { onClose, ignoreRef };

  useEffect(() => {
    const onMouseDown = (e: globalThis.MouseEvent): void => {
      const target = e.target as Node | null;
      const panel = panelRef.current;
      if (!panel || !target) return;
      if (panel.contains(target) || latest.current.ignoreRef?.current?.contains(target)) return;
      latest.current.onClose();
    };
    const onKeyDown = (e: globalThis.KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      latest.current.onClose();
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [panelRef]);
}

function useInitialFocus(panelRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return undefined;
    const previous = document.activeElement as HTMLElement | null;
    (focusables(panel)[0] ?? panel).focus();
    return () => {
      const active = document.activeElement;
      const focusLeft = active && active !== document.body && !panel.contains(active);
      if (!focusLeft && previous?.isConnected) previous.focus();
    };
  }, [panelRef]);
}

export function Popover(props: PopoverProps) {
  const { role = 'menu', label, onClose, ignoreRef, className, children } = props;
  const panelRef = useRef<HTMLDivElement>(null);
  useDismiss(panelRef, onClose, ignoreRef);
  useInitialFocus(panelRef);
  const above = useOpensAbove(panelRef, props.anchor);
  const shift = useFitShift(panelRef, props);

  const placed = positionStyle(props, above);
  // `translate`, not `transform`: the pop-in animation animates transform and would undo the shift while it runs.
  const style = placed && shift ? { ...placed, translate: `${shift}px 0` } : placed;
  const classes = ['popover', style ? 'popover--fixed' : '', className ?? ''].filter(Boolean).join(' ');

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const panel = panelRef.current;
    if (!panel) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      cycleFocus(panel, e.shiftKey);
    } else if (role === 'menu' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      stepMenu(panel, e.key === 'ArrowDown' ? 1 : -1);
    }
  };

  const panel = (
    <div
      ref={panelRef}
      role={role}
      aria-label={label}
      tabIndex={-1}
      className={classes}
      style={style}
      onKeyDown={onKeyDown}
      onMouseOver={role === 'menu' ? followPointer : undefined}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  );
  // Anchored popovers live at the top of the page: a blurred (backdrop-filter)
  // ancestor would otherwise become their containing block in WebKit, moving
  // them and dropping their background.
  return style ? createPortal(panel, document.body) : panel;
}
