// The view-options menu: focus mode, part-of-speech syntax, style check, appearance.

import { useRef } from 'react';
import { isDarkAppearance, useSettings, type SyntaxMode } from '../../stores/settings';
import { useView, type FocusMode } from '../../stores/view';
import { IconButton } from '../shared/IconButton';
import { MenuItem } from '../shared/MenuItem';
import { Popover } from '../shared/Popover';
import { anchorOf } from './anchor';
import { ChevronDown, LinesIcon } from './icons';

const FOCUS_OPTIONS: { value: FocusMode; label: string; kbd?: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'sentence', label: 'Sentence', kbd: '⌘D' },
  { value: 'paragraph', label: 'Paragraph' },
];

export const SYNTAX_OPTIONS: { value: SyntaxMode; label: string; kbd?: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'adj', label: 'Adjectives' },
  { value: 'noun', label: 'Nouns' },
  { value: 'adv', label: 'Adverbs' },
  { value: 'verb', label: 'Verbs' },
  { value: 'conj', label: 'Conjunctions' },
  { value: 'all', label: 'All', kbd: '⌘J' },
];

export const syntaxLabel = (mode: SyntaxMode): string =>
  SYNTAX_OPTIONS.find((o) => o.value === mode)?.label ?? mode;

function ViewMenuItems({ close }: { close(): void }) {
  const focus = useView((s) => s.focus);
  const setFocus = useView((s) => s.setFocus);
  const syntax = useSettings((s) => s.syntax);
  const styleCheck = useSettings((s) => s.styleCheck);
  const appearance = useSettings((s) => s.appearance);
  const set = useSettings((s) => s.set);
  const dark = isDarkAppearance(appearance);
  const pick = (fn: () => void) => () => {
    fn();
    close();
  };
  return (
    <>
      <div className="popover__heading">Focus</div>
      {FOCUS_OPTIONS.map((o) => (
        <MenuItem key={o.value} label={o.label} kbd={o.kbd} checked={focus === o.value} onSelect={pick(() => setFocus(o.value))} />
      ))}
      <div className="popover__sep" />
      <div className="popover__heading">Syntax</div>
      {SYNTAX_OPTIONS.map((o) => (
        <div key={o.value} className="view-menu__syn" data-syn={o.value}>
          <MenuItem label={o.label} kbd={o.kbd} checked={syntax === o.value} onSelect={pick(() => set({ syntax: o.value }))} />
        </div>
      ))}
      <div className="popover__sep" />
      <MenuItem label="Style check" kbd="⌘K" checked={styleCheck} onSelect={pick(() => set({ styleCheck: !styleCheck }))} />
      <MenuItem label="Dark appearance" kbd="⇧⌘L" checked={dark} onSelect={pick(() => set({ appearance: dark ? 'light' : 'dark' }))} />
    </>
  );
}

export function ViewMenu() {
  const pop = useView((s) => s.pop);
  const openPop = useView((s) => s.openPop);
  const closePop = useView((s) => s.closePop);
  const anyMode = useView((s) => s.focus !== 'off');
  const anySetting = useSettings((s) => s.syntax !== 'off' || s.styleCheck);
  const anchor = useRef<HTMLDivElement | null>(null);
  const open = pop === 'view';
  return (
    <div ref={anchor} className="view-menu">
      <IconButton className="doc-btn doc-btn--wide" label="View options" aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? closePop() : openPop('view'))}>
        <LinesIcon />
        <span className={anyMode || anySetting ? 'view-menu__dot view-menu__dot--on' : 'view-menu__dot'} />
        <ChevronDown />
      </IconButton>
      {open && (
        <Popover label="View options" onClose={closePop} anchor={anchorOf(anchor)} align="right" ignoreRef={anchor} className="doc-menu">
          <ViewMenuItems close={closePop} />
        </Popover>
      )}
    </div>
  );
}
