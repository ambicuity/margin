// Floating bar under the preview: Web|PDF, template picker, Split|Full.

import { useRef } from 'react';
import { TEMPLATE_IDS, TEMPLATES } from '../../lib/export/templates';
import { builtinFor, customName, templateValue } from '../../lib/export/customTemplate';
import { useCustomTemplates } from './customTemplates';
import { useSettings } from '../../stores/settings';
import { useView, type Layout, type PreviewKind } from '../../stores/view';
import { anchorOf } from '../document/anchor';
import { ChevronUpDown } from '../document/icons';
import { MenuItem } from '../shared/MenuItem';
import { Popover } from '../shared/Popover';
import { Segmented } from '../shared/Segmented';
import { t } from '../../i18n';
import { useLayoutMode } from '../shell/stack';

const KIND_OPTIONS: { value: PreviewKind; label: string }[] = [
  { value: 'web', label: t('Web') },
  { value: 'pdf', label: 'PDF' },
];

const LAYOUT_OPTIONS: { value: Layout; label: string }[] = [
  { value: 'split', label: t('Split') },
  { value: 'full', label: t('Full') },
];

function TemplatePill() {
  const template = useSettings((s) => s.template);
  const set = useSettings((s) => s.set);
  const open = useView((s) => s.pop === 'tpl');
  const openPop = useView((s) => s.openPop);
  const closePop = useView((s) => s.closePop);
  const anchor = useRef<HTMLButtonElement | null>(null);
  const customs = useCustomTemplates((s) => s.names);
  return (
    <>
      <button ref={anchor} type="button" className="pv-bar__tpl" aria-haspopup="menu" aria-expanded={open}
        onClick={() => (open ? closePop() : openPop('tpl'))}>
        <span>{customName(template) ?? TEMPLATES[builtinFor(template)].label}</span>
        <ChevronUpDown />
      </button>
      {open && (
        <Popover label={t('Template')} onClose={closePop} anchor={anchorOf(anchor)} ignoreRef={anchor} className="pv-bar__menu">
          {TEMPLATE_IDS.map((id) => (
            <MenuItem key={id} label={TEMPLATES[id].label} checked={id === template}
              onSelect={() => { set({ template: id }); closePop(); }} />
          ))}
          {customs.length > 0 && <div className="ctx-menu__sep" role="separator" />}
          {customs.map((name) => (
            <MenuItem key={name} label={name} checked={templateValue(name) === template}
              onSelect={() => { set({ template: templateValue(name) }); closePop(); }} />
          ))}
          <div className="ctx-menu__sep" role="separator" />
          <MenuItem label={t('Add Template…')} onSelect={() => { closePop(); void useCustomTemplates.getState().add(); }} />
        </Popover>
      )}
    </>
  );
}

export function PreviewBar() {
  const pkind = useView((s) => s.pkind);
  const layout = useView((s) => s.layout);
  const setPkind = useView((s) => s.setPkind);
  const setLayout = useView((s) => s.setLayout);
  // A phone shows the preview full screen: no Split.
  const isStack = useLayoutMode() === 'stack';
  return (
    <div className="pv-bar">
      <Segmented label={t('Preview kind')} value={pkind} options={KIND_OPTIONS} onChange={setPkind} />
      <span className="pv-bar__sep" />
      <TemplatePill />
      {!isStack && (
        <>
          <span className="pv-bar__sep" />
          <Segmented label={t('Layout')} value={layout} options={LAYOUT_OPTIONS} onChange={setLayout} />
        </>
      )}
    </div>
  );
}
