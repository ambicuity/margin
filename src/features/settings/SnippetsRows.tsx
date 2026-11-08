// Settings ▸ Snippets: the writer's abbreviations and the text each one becomes
// (Tab after the abbreviation, or ⇧⌘P). Rows are edited here and saved as soon
// as they are complete; a half-written row stays on screen but isn't saved.

import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import { can } from '../../platform';
import { cleanSnippets, SNIPPET_ABBR_MAX, SNIPPET_TEXT_MAX, SNIPPETS_MAX, type Snippet } from '../../lib/text/snippets';
import { useSettings } from '../../stores/settings';

const same = (a: readonly Snippet[], b: readonly Snippet[]): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Why a row's abbreviation can't be used, or ''. */
function problem(rows: readonly Snippet[], i: number): string {
  const abbr = rows[i]!.abbr.trim();
  if (!abbr) return '';
  if (/\s/.test(abbr)) return t('One word, without spaces');
  if (rows.findIndex((r) => r.abbr.trim() === abbr) < i) return t('Already used by another snippet');
  return '';
}

export function SnippetsRows() {
  const saved = useSettings((s) => s.snippets);
  const [rows, setRows] = useState<Snippet[]>(saved);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  // Changed elsewhere (another window): show that, unless it is just what these rows already say.
  useEffect(() => {
    if (!same(cleanSnippets(rowsRef.current), saved)) setRows(saved);
  }, [saved]);
  const save = (next: Snippet[]): void => {
    const clean = cleanSnippets(next);
    if (!same(clean, useSettings.getState().snippets)) useSettings.getState().set({ snippets: clean });
  };
  const edit = (i: number, patch: Partial<Snippet>): void => setRows((r) => r.map((row, k) => (k === i ? { ...row, ...patch } : row)));
  const remove = (i: number): void => {
    const next = rows.filter((_, k) => k !== i);
    setRows(next);
    save(next);
  };
  return (
    <div className="prefs__row prefs__row--stack">
      <div className="prefs__text">
        <span className="prefs__sub">{can('shortcutHints')
          ? t('Type an abbreviation and press Tab to put its text in, or find it with ⇧⌘P. In the text, {date} and {time} are filled in and {cursor} is where the caret goes.')
          : t('Type an abbreviation and press Tab to put its text in, or find it in Commands. In the text, {date} and {time} are filled in and {cursor} is where the caret goes.')}</span>
      </div>
      {rows.map((row, i) => {
        const why = problem(rows, i);
        const n = i + 1;
        return (
          <div key={i} className="prefs__snippet">
            <input className="title-pop__field prefs__snippet-abbr" aria-label={t('Abbreviation {n}', { n })} value={row.abbr} maxLength={SNIPPET_ABBR_MAX}
              placeholder={t('sig')} spellCheck={false} autoComplete="off" aria-invalid={!!why}
              onChange={(e) => edit(i, { abbr: e.target.value })} onBlur={() => save(rows)} />
            <textarea className="prefs__words prefs__snippet-text" aria-label={t('Snippet text {n}', { n })} rows={2} value={row.text} maxLength={SNIPPET_TEXT_MAX}
              placeholder={t('Best wishes,\n{cursor}')} onChange={(e) => edit(i, { text: e.target.value })} onBlur={() => save(rows)} />
            <button type="button" className="prefs__pill" aria-label={t('Remove snippet {abbr}', { abbr: row.abbr || n })} onClick={() => remove(i)}>{t('Remove')}</button>
            {why && <p role="alert" className="prefs__sub prefs__warning">{why}</p>}
          </div>
        );
      })}
      <div className="prefs__actions">
        <button type="button" className="prefs__pill" disabled={rows.length >= SNIPPETS_MAX}
          onClick={() => setRows((r) => [...r, { abbr: '', text: '' }])}>{t('Add Snippet')}</button>
      </div>
    </div>
  );
}
