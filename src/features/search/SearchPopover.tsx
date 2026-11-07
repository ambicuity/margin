/** ⌘F: outline navigation, in-document matches, and replace. */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { goTo } from '../../editor/commands';
import { useEditor } from '../../stores/editor';
import { useView } from '../../stores/view';
import { getEditorHandle } from '../document/editorRef';
import { consumeSearchIntent } from '../palette/intents';
import { countLabel, findMatches, searchItems, type SearchItem } from './searchItems';
import { applyQuery, replaceAllMatches, replaceNextMatch, type QuerySpec } from './searchView';
import './search.css';
import { t, tn } from '../../i18n';

const LIST_ID = 'search-results';
const INDENT_PX = 14;
const liveView = () => getEditorHandle()?.view ?? null;
const flash = (msg: string) => useView.getState().flash(msg);

function useSearchState(open: boolean) {
  const [query, setQuery] = useState('');
  const [caseSensitive, setCase] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const [replace, setReplace] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const intent = consumeSearchIntent();
    if (intent?.replace !== undefined) setShowReplace(intent.replace);
    if (intent?.query) setQuery(intent.query);
    setIndex(0);
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [open]);

  return { query, setQuery, caseSensitive, setCase, showReplace, setShowReplace, replace, setReplace, index, setIndex, inputRef };
}

function runReplace(spec: QuerySpec, all: boolean): void {
  const v = liveView();
  if (!v || !spec.search) return;
  if (all) {
    const n = replaceAllMatches(v, spec);
    flash(n ? tn('Replaced {n} match', 'Replaced {n} matches', n) : t('No matches'));
  } else if (!replaceNextMatch(v, spec)) flash(t('No matches'));
}

function listKeys(count: number, selected: number, setIndex: (i: number) => void, onEnter: () => void, onEscape: () => void) {
  return (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (count) setIndex((selected + (e.key === 'ArrowDown' ? 1 : -1) + count) % count);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onEnter();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onEscape();
    }
  };
}

const navigate = (item: SearchItem | undefined) => {
  const v = liveView();
  if (item && v) goTo(v, item.offset, item.length);
};

type SearchState = ReturnType<typeof useSearchState>;

function QueryRow({ st, count, onKeyDown }: { st: SearchState; count: number; onKeyDown(e: KeyboardEvent<HTMLInputElement>): void }) {
  return (
    <div className="search-pop__row">
      <svg width="13.8" height="13.8" viewBox="0 0 15 15" aria-hidden="true" className="search-pop__glass">
        <circle cx="6.3" cy="6.3" r="5.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <line x1="10.1" y1="10.1" x2="13.8" y2="13.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <input
        ref={st.inputRef} role="combobox" aria-expanded="true" aria-controls={LIST_ID} aria-label={t('Search')}
        className="search-pop__input" placeholder={t('Search')} spellCheck={false} value={st.query}
        onChange={(e) => { st.setQuery(e.target.value); st.setIndex(0); }} onKeyDown={onKeyDown}
      />
      <span className="search-pop__count" aria-live="polite">{st.query ? countLabel(count) : ''}</span>
      <button type="button" className="search-pop__chip" aria-pressed={st.caseSensitive} title={t('Match case')}
        aria-label={t('Match case')} onClick={() => st.setCase(!st.caseSensitive)}>Aa</button>
      <button type="button" className="search-pop__chip" aria-pressed={st.showReplace} title={`${t('Replace')}  ⌥⌘F`}
        onClick={() => st.setShowReplace(!st.showReplace)}>{t('Replace')}</button>
    </div>
  );
}

function ReplaceRow({ st, spec, onEscape }: { st: SearchState; spec: QuerySpec; onEscape(): void }) {
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onEscape();
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    runReplace(spec, e.metaKey || e.altKey);
  };
  return (
    <div className="search-pop__row search-pop__row--replace">
      <span className="search-pop__arrow" aria-hidden="true">↳</span>
      <input className="search-pop__input search-pop__input--replace" placeholder={t('Replace with')} aria-label={t('Replace with')}
        spellCheck={false} value={st.replace} onChange={(e) => st.setReplace(e.target.value)} onKeyDown={onKeyDown} />
      <button type="button" className="search-pop__pill" aria-label={t('Replace next match')} onClick={() => runReplace(spec, false)}>{t('Replace')}</button>
      <button type="button" className="search-pop__pill" aria-label={t('Replace all matches')} onClick={() => runReplace(spec, true)}>{t('All')}</button>
    </div>
  );
}

function ResultList({ items, selected, query, onPick }: { items: SearchItem[]; selected: number; query: string; onPick(i: number): void }) {
  return (
    <div id={LIST_ID} role="listbox" aria-label={t('Outline and matches')} className="search-pop__list">
      {items.map((item, i) => (
        <div key={`${item.kind}:${item.offset}`} role="option" aria-selected={i === selected}
          className={`search-pop__item${i === selected ? ' search-pop__item--on' : ''}${item.heading ? ' search-pop__item--heading' : ''}`}
          style={{ paddingLeft: 10 + (item.level - 1) * INDENT_PX }}
          onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(i)}>
          <span className="search-pop__kind">{item.kind}</span>
          <span className="search-pop__label">{item.label}</span>
        </div>
      ))}
      {items.length === 0 ? (
        <div className="search-pop__empty">{query ? t('Nothing found for “{query}”', { query }) : t('Add headings to navigate this file.')}</div>
      ) : null}
    </div>
  );
}

export function SearchPopover() {
  const open = useView((s) => s.pop === 'search');
  const closePop = useView((s) => s.closePop);
  // Read the document only while open: closed, typing must not rebuild the outline.
  const text = useEditor((s) => (open && s.activeId ? s.texts[s.activeId] ?? '' : ''));
  const st = useSearchState(open);
  const spec: QuerySpec = { search: st.query, caseSensitive: st.caseSensitive, replace: st.replace };
  const matches = useMemo(() => findMatches(text, st.query, st.caseSensitive), [text, st.query, st.caseSensitive]);
  const items = useMemo(() => searchItems(text, st.query, matches), [text, st.query, matches]);
  const selected = Math.min(st.index, Math.max(0, items.length - 1));

  useEffect(() => {
    const v = liveView();
    if (open && v) applyQuery(v, { search: st.query, caseSensitive: st.caseSensitive, replace: st.replace });
  }, [open, st.query, st.caseSensitive, st.replace]);

  const close = () => {
    closePop();
    getEditorHandle()?.focus();
  };
  const onQueryKey = listKeys(items.length, selected, st.setIndex, () => navigate(items[selected]), close);
  if (!open) return null;

  return (
    <div className="search-pop" role="dialog" aria-label={t('Find')} onMouseDown={(e) => e.stopPropagation()}>
      <QueryRow st={st} count={matches.length} onKeyDown={onQueryKey} />
      {st.showReplace ? <ReplaceRow st={st} spec={spec} onEscape={close} /> : null}
      <ResultList items={items} selected={selected} query={st.query}
        onPick={(i) => { st.setIndex(i); navigate(items[i]); }} />
    </div>
  );
}
