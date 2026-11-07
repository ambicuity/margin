// "Save" beside the filter: keeps the current search as a Smart Folder.

import { useRef, useState, type KeyboardEvent } from 'react';
import { useLibrary } from '../../stores/library';
import { anchorOf } from '../document/anchor';
import { Popover } from '../shared/Popover';
import { t } from '../../i18n';

function NameForm({ query, onDone }: { query: string; onDone(): void }) {
  const [name, setName] = useState(query.trim());
  const save = (): void => {
    useLibrary.getState().saveSmartFolder(name.trim() || query.trim(), query);
    onDone();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    save();
  };
  return (
    <div className="save-search">
      <input aria-label={t('Smart Folder name')} className="title-pop__field save-search__name" value={name} spellCheck={false}
        onChange={(e) => setName(e.target.value)} onKeyDown={onKeyDown} />
      <div className="save-search__actions">
        <button type="button" className="save-search__button" onClick={onDone}>{t('Cancel')}</button>
        <button type="button" className="save-search__button save-search__button--default" onClick={save}>{t('Save')}</button>
      </div>
    </div>
  );
}

export function SaveSearchButton() {
  const filter = useLibrary((s) => s.filter);
  const cwd = useLibrary((s) => s.cwd);
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement | null>(null);
  if (!filter.trim() || cwd === 'trash') return null;
  return (
    <>
      <button ref={anchor} type="button" className="lib-filter__save" aria-label={t('Save as Smart Folder')}
        aria-haspopup="dialog" aria-expanded={open} title={t('Save this search as a Smart Folder')}
        onClick={() => setOpen((o) => !o)}>
        {t('Save')}
      </button>
      {open && (
        <Popover role="dialog" label={t('Save as Smart Folder')} onClose={() => setOpen(false)} anchor={anchorOf(anchor)}
          align="right" ignoreRef={anchor} className="save-search-panel">
          <NameForm query={filter} onDone={() => setOpen(false)} />
        </Popover>
      )}
    </>
  );
}
