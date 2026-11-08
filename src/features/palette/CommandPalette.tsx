/** ⇧⌘P palette, ⌘O Open Quickly and ⌘T new-tab picker in one overlay. */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { locale, t } from '../../i18n';
import { can } from '../../platform';
import { insertSnippet } from '../../editor/extensions/snippets';
import { useSettings } from '../../stores/settings';
import { getEditorHandle } from '../document/editorRef';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { isDocument } from '../../stores/librarySelectors';
import { useView } from '../../stores/view';
import { useTextIndex } from '../library/textIndex';
import { iconKey, ItemIcon } from './paletteIcons';
import { buildCommands, GROUP_LABELS, runCommand } from './commands';
import { focusEditorWhenReady, goToWhenReady } from './goToWhenReady';
import { buildPaletteItems, PALETTE_MODES, type PaletteItem, type PaletteMode } from './paletteItems';
import './palette.css';

const PLACEHOLDERS: Record<PaletteMode, string> = {
  palette: t('Search commands, documents and text…'),
  'palette:files': t('Open document…'),
  'palette:tab': t('Open in a new tab…'),
};
const LIST_ID = 'palette-list';

/** Puts the chosen snippet in at the caret of the open document. */
function insertSnippetAtCaret(abbr: string): void {
  const view = getEditorHandle()?.view;
  const chosen = useSettings.getState().snippets.find((s) => s.abbr === abbr);
  if (!view || !chosen) return;
  insertSnippet(view, chosen, locale());
  focusEditorWhenReady();
}

async function activate(item: PaletteItem, mode: PaletteMode, newTab: boolean): Promise<void> {
  const editor = useEditor.getState();
  if (item.kind === 'cmd') return runCommand(item.target);
  if (item.kind === 'snippet') return insertSnippetAtCaret(item.target);
  if (newTab || mode === 'palette:tab') await editor.openInTab(item.target);
  else await editor.open(item.target);
  // Opening a document leaves the caret in it, so typing continues there.
  if (item.kind === 'text') goToWhenReady(item.target, item.offset ?? 0, item.length ?? 0);
  else focusEditorWhenReady();
}

function usePaletteItems(mode: PaletteMode | null, query: string): PaletteItem[] {
  const nodes = useLibrary((s) => s.nodes);
  const root = useLibrary((s) => s.root);
  const indexed = useTextIndex((s) => s.texts);
  const edited = useEditor((s) => s.texts);
  const snippets = useSettings((s) => s.snippets);
  const hasDocument = useEditor((s) => s.activeId !== null);
  return useMemo(() => {
    if (!mode) return [];
    const files = nodes.filter(isDocument);
    const texts = { ...indexed, ...edited };
    return buildPaletteItems({
      mode, query, root, files, texts, commands: buildCommands(), groupLabels: GROUP_LABELS,
      snippets: hasDocument ? snippets : [],
    });
  }, [mode, query, nodes, root, indexed, edited, snippets, hasDocument]);
}

interface ListProps {
  items: PaletteItem[];
  selected: number;
  listRef: RefObject<HTMLDivElement>;
  onHover(i: number): void;
  onPick(item: PaletteItem): void;
}

function PaletteList({ items, selected, listRef, onHover, onPick }: ListProps) {
  return (
    <div id={LIST_ID} ref={listRef} role="listbox" aria-label={t('Results')} className="palette__list">
      {items.map((item, i) => (
        <div key={item.key} id={`pal-${i}`} role="option" aria-selected={i === selected}
          className={i === selected ? 'palette__item palette__item--on' : 'palette__item'}
          onMouseMove={() => i !== selected && onHover(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(item)}>
          <span className="palette__icon" data-icon={iconKey(item)}><ItemIcon item={item} /></span>
          <span className="palette__label">{item.label}</span>
          <span className="palette__group">{item.group}</span>
          {item.kbd && can('shortcutHints') ? <span className="palette__kbd">{item.kbd}</span> : null}
        </div>
      ))}
      {items.length === 0 ? <div className="palette__empty">{t('No matches')}</div> : null}
    </div>
  );
}

function paletteKeys(n: number, selected: number, setIndex: (i: number) => void, choose: (newTab: boolean) => void, close: () => void) {
  return (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (n) setIndex((selected + (e.key === 'ArrowDown' ? 1 : -1) + n) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(e.metaKey || e.ctrlKey);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
}

export function CommandPalette() {
  const pop = useView((s) => s.pop);
  const closePop = useView((s) => s.closePop);
  const mode = pop && PALETTE_MODES.includes(pop) ? (pop as PaletteMode) : null;
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const items = usePaletteItems(mode, query);
  const selected = Math.min(index, Math.max(0, items.length - 1));

  useEffect(() => {
    // A margin://search link seeds the query once; normally the palette opens empty.
    const seed = mode ? useView.getState().paletteSeed : '';
    if (seed) useView.getState().set({ paletteSeed: '' });
    setQuery(seed);
    setIndex(0);
    if (mode) inputRef.current?.focus();
  }, [mode]);

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);

  if (!mode) return null;
  const choose = (item: PaletteItem | undefined, newTab = false) => {
    if (!item) return;
    closePop();
    activate(item, mode, newTab).catch((error: unknown) => console.error('Palette action failed', error));
  };
  const onKeyDown = paletteKeys(items.length, selected, setIndex, (newTab) => choose(items[selected], newTab), closePop);

  return (
    <div className="palette-backdrop" onMouseDown={closePop}>
      <div className="palette" role="dialog" aria-label={t('Command palette')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="palette__field">
          <svg width="15" height="15" viewBox="0 0 15 15" aria-hidden="true" className="palette__glass">
            <circle cx="6.3" cy="6.3" r="5.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
            <line x1="10.1" y1="10.1" x2="13.8" y2="13.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <input ref={inputRef} role="combobox" aria-expanded="true" aria-controls={LIST_ID}
            aria-activedescendant={items[selected] ? `pal-${selected}` : undefined} className="palette__input"
            value={query} placeholder={PLACEHOLDERS[mode]} spellCheck={false}
            onChange={(e) => { setQuery(e.target.value); setIndex(0); }} onKeyDown={onKeyDown} />
        </div>
        <PaletteList items={items} selected={selected} listRef={listRef} onHover={setIndex} onPick={(item) => choose(item)} />
      </div>
    </div>
  );
}
