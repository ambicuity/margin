import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { t } from '../../i18n';
import type { StackScreen } from './stack';
import './AppShell.css';
import './phone.css';
import './glass.css';
import './ipad.css';

export interface AppShellProps {
  sidebar: ReactNode;
  list: ReactNode;
  main: ReactNode;
  sidebarOpen: boolean;
  listOpen: boolean;
  sideW: number;
  listW: number;
  /** Distraction free: the main panel fills the window. */
  zen?: boolean;
  onResizeSide(w: number): void;
  onResizeList(w: number): void;
  /** A divider drag has just settled into a panel's default width. */
  onDetent?(): void;
  /** The phone layout (features/shell/stack.ts): only this panel shows, full width. */
  stack?: StackScreen | null;
}

import {
  LIST_DEFAULT_WIDTH, LIST_MAX_WIDTH, LIST_MIN_WIDTH, SIDEBAR_DEFAULT_WIDTH, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH,
} from './panelWidths';

export { LIST_MAX_WIDTH, LIST_MIN_WIDTH, SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH } from './panelWidths';
/** How close (px) a drag must come to the default width to settle on it. */
const DETENT_RANGE = 6;

type Panel = 'side' | 'list';

interface DragState {
  panel: Panel;
  startX: number;
  startW: number;
}

const LIMITS: Record<Panel, { min: number; max: number; rest: number }> = {
  side: { min: SIDEBAR_MIN_WIDTH, max: SIDEBAR_MAX_WIDTH, rest: SIDEBAR_DEFAULT_WIDTH },
  list: { min: LIST_MIN_WIDTH, max: LIST_MAX_WIDTH, rest: LIST_DEFAULT_WIDTH },
};

export function clampPanelWidth(panel: Panel, width: number): number {
  const { min, max } = LIMITS[panel];
  return Math.max(min, Math.min(max, width));
}

/** Clamps a dragged width and lets it settle on the panel's default width. */
export function settlePanelWidth(panel: Panel, width: number): { width: number; isDetent: boolean } {
  const { rest } = LIMITS[panel];
  const clamped = clampPanelWidth(panel, width);
  const isDetent = Math.abs(clamped - rest) <= DETENT_RANGE;
  return { width: isDetent ? rest : clamped, isDetent };
}

function usePanelDrag(props: AppShellProps) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    if (!drag) return undefined;
    const { panel, startX, startW } = drag;
    let wasInDetent = settlePanelWidth(panel, startW).isDetent;

    const onMove = (ev: globalThis.MouseEvent) => {
      const { width, isDetent } = settlePanelWidth(panel, Math.round(startW + ev.clientX - startX));
      if (isDetent && !wasInDetent) latest.current.onDetent?.();
      wasInDetent = isDetent;
      if (panel === 'side') latest.current.onResizeSide(width);
      else latest.current.onResizeList(width);
    };
    const onUp = () => setDrag(null);

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [drag]);

  const start = useCallback((panel: Panel) => (e: MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startW = panel === 'side' ? latest.current.sideW : latest.current.listW;
    setDrag({ panel, startX: e.clientX, startW });
  }, []);

  return { isDragging: drag !== null, start };
}

interface DividerProps {
  panel: Panel;
  onMouseDown(e: MouseEvent<HTMLDivElement>): void;
}

function Divider({ panel, onMouseDown }: DividerProps) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      title={t('Drag to resize')}
      className={`shell__divider shell__divider--${panel}`}
      onMouseDown={onMouseDown}
    />
  );
}

/** One panel at a time, full width; all three stay mounted so the editor keeps its state. */
function StackShell({ sidebar, list, main, stack }: AppShellProps & { stack: StackScreen }) {
  return (
    <div className="shell shell--stack" data-screen={stack}>
      <aside data-testid="sidebar" className="shell__sidebar" hidden={stack !== 'places'}>{sidebar}</aside>
      <section data-testid="list" aria-label={t('Library')} className="shell__list" hidden={stack !== 'list'}>{list}</section>
      <main data-testid="main" className="shell__main" hidden={stack !== 'document'}>{main}</main>
    </div>
  );
}

export function AppShell(props: AppShellProps) {
  if (props.stack) return <StackShell {...props} stack={props.stack} />;
  return <ColumnShell {...props} />;
}

function ColumnShell(props: AppShellProps) {
  const { sidebar, list, main, sidebarOpen, listOpen, sideW, listW } = props;
  const { isDragging, start } = usePanelDrag(props);
  const shellClass = isDragging ? 'shell shell--dragging' : 'shell';
  // The macOS window buttons float over the top-left of whichever panel comes first.
  const leftmost = sidebarOpen ? 'sidebar' : listOpen ? 'list' : 'main';

  return (
    <div className={shellClass} data-leftmost={leftmost} data-zen={props.zen ? 'true' : undefined}>
      {sidebarOpen && (
        <aside data-testid="sidebar" className="shell__sidebar" style={{ width: sideW }}>
          {sidebar}
          <Divider panel="side" onMouseDown={start('side')} />
        </aside>
      )}
      {listOpen && (
        <section data-testid="list" aria-label={t('Library')} className="shell__list" style={{ width: listW }}>
          {list}
          <Divider panel="list" onMouseDown={start('list')} />
        </section>
      )}
      <main data-testid="main" className="shell__main">
        {main}
      </main>
    </div>
  );
}
