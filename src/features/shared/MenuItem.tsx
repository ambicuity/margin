import type { MouseEvent } from 'react';
import { can } from '../../platform';
import './shared.css';

export interface MenuItemProps {
  label: string;
  kbd?: string;
  /** Renders a check mark slot; `true` shows the mark. */
  checked?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
}

export function MenuItem({ label, kbd, checked, danger, disabled, onSelect }: MenuItemProps) {
  const classes = ['menu-item', danger ? 'menu-item--danger' : '', checked !== undefined ? 'menu-item--checkable' : '']
    .filter(Boolean)
    .join(' ');

  const onClick = (e: MouseEvent<HTMLButtonElement>): void => {
    e.stopPropagation();
    if (disabled) return;
    onSelect?.();
  };

  return (
    <button type="button" role="menuitem" className={classes} disabled={disabled} aria-disabled={disabled} onClick={onClick}>
      {checked !== undefined && <span className="menu-item__check" aria-hidden="true">{checked ? '✓' : ''}</span>}
      <span className="menu-item__label">{label}</span>
      {/* Shortcut hints only where there is a keyboard to press them on (src/platform). */}
      {kbd && can('shortcutHints') && <span className="menu-item__kbd" aria-hidden="true">{kbd}</span>}
    </button>
  );
}
