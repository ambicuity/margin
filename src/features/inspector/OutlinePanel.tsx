/** The inspector's Outline: headings by level, the current section marked,
 *  click to jump, drag or ⌥↑/⌥↓ to move a section (with its subsections). */
import { useMemo } from 'react';
import { normalizeText, outline, type OutlineEntry } from '../../lib/markdown/outline';
import { currentSectionIndex } from '../../lib/markdown/sections';
import { useEditor } from '../../stores/editor';
import { EmptyState } from '../shared/EmptyState';
import { jumpToHeading } from './outlineActions';
import { useOutlineMoves } from './useOutlineMoves';
import { t } from '../../i18n';

function OutlineGlyph() {
  return (
    <svg width="28" height="28" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden="true">
      <path d="M2.5 3.5h11M4.5 7h9M4.5 10.5h9M2.5 14h11" />
    </svg>
  );
}

function useOutline() {
  const id = useEditor((s) => s.activeId);
  const raw = useEditor((s) => (s.activeId === null ? '' : s.texts[s.activeId] ?? ''));
  const caret = useEditor((s) => s.caret);
  // Outline offsets are into normalised text, so moves must slice that same
  // text (the store is already LF without a BOM; this keeps it true by design).
  const text = useMemo(() => normalizeText(raw), [raw]);
  const entries = useMemo(() => outline(text), [text]);
  return { id, text, entries, current: currentSectionIndex(entries, caret) };
}

const itemClass = (isCurrent: boolean, isDropTarget: boolean): string =>
  ['outline__item', isCurrent ? 'outline__item--current' : '', isDropTarget ? 'outline__item--drop' : ''].filter(Boolean).join(' ');

export function OutlinePanel() {
  const { id, text, entries, current } = useOutline();
  const moves = useOutlineMoves(id, text, entries);
  if (id === null) return null;
  if (entries.length === 0) {
    return <EmptyState icon={<OutlineGlyph />} title={t('No headings yet')} detail={t('Start a line with # and a space to make a heading; it appears here.')} />;
  }
  const { drag } = moves;
  return (
    <nav className="outline" aria-label={t('Outline')}>
      <div ref={moves.listRef} className="outline__list">
        {entries.map((entry: OutlineEntry, i) => (
          <button key={`${entry.offset}:${entry.text}`} type="button" draggable
            className={itemClass(i === current, drag?.over === i && drag.from !== i)}
            style={{ paddingLeft: `calc(var(--sp-3) + ${entry.level - 1} * var(--sp-3))` }}
            data-level={entry.level} data-offset={entry.offset}
            aria-current={i === current ? 'location' : undefined}
            aria-describedby="outline-hint"
            tabIndex={i === Math.max(current, 0) ? 0 : -1}
            onClick={() => jumpToHeading(id, entry)}
            onKeyDown={(e) => moves.onKeyDown(e, i)}
            onDragStart={(e) => moves.startDrag(e, i)}
            onDragEnd={moves.endDrag}
            {...moves.dragProps(i)}>
            {entry.text}
          </button>
        ))}
        {drag !== null && (
          <div className={drag.over === entries.length ? 'outline__end outline__end--drop' : 'outline__end'}
            aria-hidden="true" {...moves.dragProps(entries.length)} />
        )}
      </div>
      <p id="outline-hint" className="outline__hint">{t('Drag a heading, or press ⌥↑ ⌥↓, to move its section.')}</p>
    </nav>
  );
}
