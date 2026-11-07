// The header's view menu: the same four groups as the macOS Focus menu, plus appearance.

import { Fragment, useRef } from 'react';
import { kbdGlyphs } from '../palette/accelerators';
import registry from '../palette/commandIds.json';
import { isDarkAppearance, useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { activeModes, MODE_GROUPS, type ModeGroup } from '../modes/modes';
import { IconButton } from '../shared/IconButton';
import { MenuItem } from '../shared/MenuItem';
import { Popover } from '../shared/Popover';
import { anchorOf } from './anchor';
import { ChevronDown, LinesIcon } from './icons';
import { t } from '../../i18n';

const ACCELERATORS = new Map((registry.commands as { id: string; accelerator?: string }[]).map((c) => [c.id, c.accelerator]));
const SYNTAX_SWATCH: Record<string, string> = { syntaxAdj: 'adj', syntaxNoun: 'noun', syntaxAdv: 'adv', syntaxVerb: 'verb', syntaxConj: 'conj' };

function GroupItems({ group, close }: { group: ModeGroup; close(): void }) {
  const settings = useSettings();
  const set = useSettings((s) => s.set);
  const pick = (patch: Parameters<typeof set>[0]) => () => {
    set(patch);
    close();
  };
  return (
    <>
      <MenuItem label={group.toggleId === 'toggleAuthors' ? group.label : t('Enable {mode}', { mode: group.label })} kbd={kbdGlyphs(ACCELERATORS.get(group.toggleId))}
        checked={group.isOn(settings)} onSelect={pick(group.toggle(settings))} />
      {group.options.map((o) => (
        <div key={o.id} className={group.isOn(settings) ? 'view-menu__opt' : 'view-menu__opt view-menu__opt--idle'}
          data-syn={SYNTAX_SWATCH[o.id]}>
          <MenuItem label={o.label} checked={o.isSelected(settings)} onSelect={pick(o.choose(settings))} />
        </div>
      ))}
    </>
  );
}

function ViewMenuItems({ close }: { close(): void }) {
  const appearance = useSettings((s) => s.appearance);
  const set = useSettings((s) => s.set);
  const dark = isDarkAppearance(appearance);
  return (
    <>
      {MODE_GROUPS.map((group) => (
        <Fragment key={group.key}>
          <GroupItems group={group} close={close} />
          <div className="popover__sep" />
        </Fragment>
      ))}
      <MenuItem label={t('Dark appearance')} kbd="⇧⌘L" checked={dark}
        onSelect={() => { set({ appearance: dark ? 'light' : 'dark' }); close(); }} />
    </>
  );
}

export function ViewMenu() {
  const pop = useView((s) => s.pop);
  const openPop = useView((s) => s.openPop);
  const closePop = useView((s) => s.closePop);
  const anyMode = useSettings((s) => {
    const m = activeModes(s);
    return m.focus !== 'off' || m.syntax.length > 0 || m.style.length > 0 || m.hiddenAuthors.length > 0;
  });
  const anchor = useRef<HTMLDivElement | null>(null);
  const open = pop === 'view';
  return (
    <div ref={anchor} className="view-menu">
      <IconButton className="doc-btn doc-btn--wide" label={t('View options')} aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? closePop() : openPop('view'))}>
        <LinesIcon />
        <span className={anyMode ? 'view-menu__dot view-menu__dot--on' : 'view-menu__dot'} />
        <ChevronDown />
      </IconButton>
      {open && (
        <Popover label={t('View options')} onClose={closePop} anchor={anchorOf(anchor)} align="right" ignoreRef={anchor} className="doc-menu">
          <ViewMenuItems close={closePop} />
        </Popover>
      )}
    </div>
  );
}
