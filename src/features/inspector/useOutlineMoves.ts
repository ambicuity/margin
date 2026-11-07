// Moving sections from the outline: ⌥↑/⌥↓ on a heading, or dragging it onto
// another heading (or the end). Keeps keyboard focus on the moved heading.

import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { OutlineEntry } from '../../lib/markdown/outline';
import { moveSectionBefore, moveSectionStep, type MovedSection } from '../../lib/markdown/sections';
import { useView } from '../../stores/view';
import { applyMovedSection } from './outlineActions';
import { t } from '../../i18n';

const DRAG_TYPE = 'application/x-margin-section';

export interface DragState {
  from: number;
  over: number | null;
}

export function useOutlineMoves(id: string | null, text: string, entries: readonly OutlineEntry[]) {
  const listRef = useRef<HTMLDivElement>(null);
  const focusOffset = useRef<number | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  // After a move the outline re-renders; put focus back on the moved heading.
  useEffect(() => {
    if (focusOffset.current === null) return;
    listRef.current?.querySelector<HTMLButtonElement>(`[data-offset="${focusOffset.current}"]`)?.focus();
    focusOffset.current = null;
  });

  /** Applies a move and announces it (the toast is a live region). */
  const move = (moved: MovedSection | null, message: string): void => {
    if (!moved || id === null) return;
    focusOffset.current = moved.offset;
    applyMovedSection(id, moved);
    useView.getState().flash(message);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number): void => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const direction = e.key === 'ArrowUp' ? -1 : 1;
    const title = entries[i]!.text;
    if (e.altKey) move(moveSectionStep(text, entries, i, direction), direction === -1 ? t('Moved “{title}” up', { title }) : t('Moved “{title}” down', { title }));
    else listRef.current?.querySelectorAll<HTMLButtonElement>('button')[i + direction]?.focus();
  };

  const dragProps = (target: number) => ({
    onDragOver: (e: DragEvent): void => {
      if (drag === null) return;
      e.preventDefault();
      if (drag.over !== target) setDrag({ ...drag, over: target });
    },
    onDrop: (e: DragEvent): void => {
      if (drag === null) return;
      e.preventDefault();
      const at = target < entries.length ? entries[target]!.offset : text.length;
      const title = entries[drag.from]!.text;
      const message = target < entries.length
        ? t('Moved “{title}” before “{target}”', { title, target: entries[target]!.text })
        : t('Moved “{title}” to the end', { title });
      move(moveSectionBefore(text, entries, drag.from, at), message);
      setDrag(null);
    },
  });

  const startDrag = (e: DragEvent, i: number): void => {
    e.dataTransfer.setData(DRAG_TYPE, String(i));
    e.dataTransfer.effectAllowed = 'move';
    setDrag({ from: i, over: null });
  };

  return { listRef, drag, onKeyDown, dragProps, startDrag, endDrag: () => setDrag(null) };
}
