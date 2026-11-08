/** Version History sheet: pick a snapshot, read it, restore it. */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { getBackend } from '../../lib/backend';
import { stripExt } from '../../lib/text/names';
import { wordCount } from '../../lib/text/words';
import { useEditor } from '../../stores/editor';
import { nameOf } from '../../stores/paths';
import { useView } from '../../stores/view';
import { formatVersionTime, historyRows, type HistoryRow } from './historyRows';
import './history.css';
import { useDialogFocus } from '../shared/useDialogFocus';
import { EmptyState } from '../shared/EmptyState';
import { ClockIcon } from '../shared/icons';
import { t } from '../../i18n';
import { can } from '../../platform';

const NO_VERSIONS: never[] = [];

function useVersionText(id: string | null, ms: number | null, current: string): string {
  const [loaded, setLoaded] = useState<{ key: string; text: string } | null>(null);
  const key = `${id}@${ms}`;
  useEffect(() => {
    if (id === null || ms === null) return undefined;
    let live = true;
    getBackend().readVersion(id, ms)
      .then((text) => live && setLoaded({ key, text }))
      .catch((error: unknown) => {
        console.warn(`Could not read version ${ms} of ${id}`, error);
        if (live) setLoaded({ key, text: t('This version could not be read.') });
      });
    return () => { live = false; };
  }, [id, ms, key]);
  if (ms === null) return current;
  return loaded?.key === key ? loaded.text : '';
}

function VersionList({ rows, selected, empty, onPick }: { rows: HistoryRow[]; selected: HistoryRow; empty: boolean; onPick(i: number): void }) {
  return (
    <div className="history__list" role="listbox" aria-label={t('Versions')}>
      {rows.map((row, i) => (
        <div key={row.ms ?? 'current'} role="option" aria-selected={row === selected}
          className={row === selected ? 'history__row history__row--on' : 'history__row'} onClick={() => onPick(i)}>
          <span className="history__label">{row.label}</span>
          <span className="history__sub">{row.sub}</span>
        </div>
      ))}
      {empty ? (
        <div className="history__empty">
          <strong>{t('No earlier versions yet')}</strong>
          <span>{can('shortcutHints') ? t('Versions are saved automatically while you write, and every time you press ⌘S.') : t('Versions are saved automatically while you write, and every time you save.')}</span>
        </div>
      ) : null}
    </div>
  );
}

/** The selected version's text, or a designed empty state when the current version has none. */
function VersionText({ text, isCurrent }: { text: string; isCurrent: boolean }) {
  if (isCurrent && !text) {
    return (
      <div className="history__text history__text--empty" data-testid="history-text">
        <EmptyState icon={<ClockIcon width={28} height={28} />} title={t('Nothing written yet')}
          detail={t('The current version has no text. Earlier versions appear on the left as you write.')} />
      </div>
    );
  }
  return <pre className="history__text" data-testid="history-text">{text}</pre>;
}

/** State and actions behind the panel, kept apart so the component stays small. */
function useHistoryPanel() {
  const open = useView((s) => s.pop === 'history');
  const closePop = useView((s) => s.closePop);
  const id = useEditor((s) => s.activeId);
  const current = useEditor((s) => (s.activeId ? s.texts[s.activeId] ?? '' : ''));
  const versions = useEditor((s) => (s.activeId ? s.versions[s.activeId] ?? NO_VERSIONS : NO_VERSIONS));
  const [index, setIndex] = useState(0);
  const rows = useMemo(() => historyRows(versions, wordCount(current)), [versions, current]);
  const selected = rows[Math.min(index, rows.length - 1)] ?? rows[0]!;
  const text = useVersionText(id, selected.ms, current);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, open && id !== null);

  useEffect(() => {
    if (!open || id === null) return;
    setIndex(0);
    void useEditor.getState().loadVersions(id);
  }, [open, id]);

  const restore = async () => {
    if (id === null || selected.ms === null) return;
    await useEditor.getState().restoreVersion(id, selected.ms);
    useView.getState().flash(t('Restored the version from {time}', { time: formatVersionTime(selected.ms) }));
    closePop();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    closePop();
  };
  return { open, closePop, id, versions, rows, selected, setIndex, text, dialogRef, restore, onKeyDown };
}

export function HistoryPanel() {
  const { open, closePop, id, versions, rows, selected, setIndex, text, dialogRef, restore, onKeyDown } = useHistoryPanel();
  if (!open || id === null) return null;

  return (
    <div className="history-backdrop" onMouseDown={closePop}>
      <div ref={dialogRef} className="history" role="dialog" aria-modal="true" aria-label={t('Version History')} tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <div className="history__head">
          <span className="history__title">{t('Version History')}</span>
          <span className="history__doc">{stripExt(nameOf(id))}</span>
          <span className="history__spacer" />
          <button type="button" className="history__pill" disabled={selected.ms === null} onClick={() => void restore()}>{t('Restore')}</button>
          <button type="button" className="history__pill" onClick={closePop}>{t('Done')}</button>
        </div>
        <div className="history__body">
          <VersionList rows={rows} selected={selected} empty={versions.length === 0} onPick={setIndex} />
          <VersionText text={text} isCurrent={selected.ms === null} />
        </div>
      </div>
    </div>
  );
}
