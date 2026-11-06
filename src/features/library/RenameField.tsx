import { useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import './rows.css';

export interface RenameFieldProps {
  initial: string;
  label: string;
  onCommit(name: string): void;
  onCancel(): void;
}

const stop = (e: SyntheticEvent): void => e.stopPropagation();

/** Inline name editor: Enter or blur commits, Escape cancels. Commits at most once. */
export function RenameField({ initial, label, onCommit, onCancel }: RenameFieldProps) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  const finish = (commit: boolean): void => {
    if (done.current) return;
    done.current = true;
    if (commit && value.trim() && value !== initial) onCommit(value);
    else onCancel();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  };

  return (
    <input
      ref={ref}
      className="rename-field"
      aria-label={label}
      value={value}
      spellCheck={false}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => finish(true)}
      onMouseDown={stop}
      onClick={stop}
      onDoubleClick={stop}
    />
  );
}
