// Tab strip, shown when more than one document is open.

import type { MouseEvent } from 'react';
import { stripExt } from '../../lib/text/names';
import { useEditor } from '../../stores/editor';
import { nameOf } from '../../stores/paths';
import { useView } from '../../stores/view';
import { t } from '../../i18n';

export const TABS_HEIGHT = 36;
const MIDDLE_BUTTON = 1;

function Tab({ id, active }: { id: string; active: boolean }) {
  const open = useEditor((s) => s.open);
  const closeTab = useEditor((s) => s.closeTab);
  const name = stripExt(nameOf(id));
  const close = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void closeTab(id);
  };
  return (
    <div className={active ? 'tab tab--active' : 'tab'} onContextMenu={close}
      onAuxClick={(e) => e.button === MIDDLE_BUTTON && close(e)}>
      <div
        role="tab"
        aria-selected={active}
        tabIndex={active ? 0 : -1}
        className="tab__name"
        onClick={() => void open(id, { push: false })}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && void open(id, { push: false })}
      >
        {name}
      </div>
      <button type="button" className="tab__close" aria-label={t('Close {name}', { name })} title={t('Close tab')} onClick={close}>×</button>
    </div>
  );
}

export function Tabs() {
  const tabs = useEditor((s) => s.tabs);
  const activeId = useEditor((s) => s.activeId);
  const openPop = useView((s) => s.openPop);
  if (tabs.length <= 1) return null;
  return (
    <div className="tabs" role="tablist" style={{ height: TABS_HEIGHT }}>
      {tabs.map((id) => <Tab key={id} id={id} active={id === activeId} />)}
      <button type="button" className="tabs__new" aria-label={t('New tab')} title={`${t('New tab')}  ⌘T`} onClick={() => openPop('palette:tab')}>+</button>
    </div>
  );
}
