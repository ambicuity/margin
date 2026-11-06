import type { ButtonHTMLAttributes } from 'react';
import './shared.css';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  /** Accessible name; also the tooltip unless `title` is given. */
  label: string;
}

export function IconButton({ label, title, className, children, ...rest }: IconButtonProps) {
  const classes = className ? `icon-btn ${className}` : 'icon-btn';
  return (
    <button type="button" aria-label={label} title={title ?? label} className={classes} {...rest}>
      {children}
    </button>
  );
}
