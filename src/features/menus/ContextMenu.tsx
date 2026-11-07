/** Right-click menu for files, folders, locations, favorites, trash rows and the editor. */
import { useMemo } from 'react';
import { useView } from '../../stores/view';
import { MenuItem } from '../shared/MenuItem';
import { Popover } from '../shared/Popover';
import { contextItems } from './contextItems';
import { isSep, type CtxEntry } from './menuTypes';
import './menus.css';
import { t } from '../../i18n';

export const MENU_WIDTH = 250;
const ROW_H = 28;
const SEP_H = 11;
const PADDING = 10;
const EDGE = 4;
const BOTTOM_GAP = 8;

/** Prototype ctxX/ctxY: keep the whole menu inside the window. */
export function clampMenu(x: number, y: number, entries: CtxEntry[]): { x: number; y: number } {
  const height = entries.reduce((h, e) => h + (isSep(e) ? SEP_H : ROW_H), PADDING);
  return {
    x: Math.max(EDGE, Math.min(x, window.innerWidth - MENU_WIDTH)),
    y: Math.max(EDGE, Math.min(y, window.innerHeight - height - BOTTOM_GAP)),
  };
}

export function ContextMenu() {
  const ctx = useView((s) => s.ctx);
  const closeCtx = useView((s) => s.closeCtx);
  const entries = useMemo(() => (ctx ? contextItems(ctx) : []), [ctx]);
  if (!ctx || entries.length === 0) return null;
  const { x, y } = clampMenu(ctx.x, ctx.y, entries);

  const select = (run: () => void | Promise<void>) => {
    closeCtx();
    Promise.resolve(run()).catch((error: unknown) => {
      console.error('Context menu action failed', error);
      useView.getState().flash(t('Something went wrong'));
    });
  };

  return (
    <Popover role="menu" label={t('Context menu')} x={x} y={y} onClose={closeCtx} className="ctx-menu">
      {entries.map((entry, i) =>
        isSep(entry) ? (
          <div key={`sep-${i}`} role="separator" className="ctx-menu__sep" />
        ) : (
          <MenuItem key={entry.label} label={entry.label} kbd={entry.kbd} checked={entry.checked}
            danger={entry.danger} disabled={entry.disabled} onSelect={() => select(entry.run)} />
        ),
      )}
    </Popover>
  );
}
