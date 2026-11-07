import { useLibrary } from '../../stores/library';
import { favoriteAll, trashAll } from '../sidebar/sidebarActions';
import './library.css';
import { t, tn } from '../../i18n';

/** Floating bar for a multi-selection: Favorite, Trash, Clear. */
export function BulkBar() {
  const selection = useLibrary((s) => s.selection);
  const setSelection = useLibrary((s) => s.setSelection);
  if (selection.length < 2) return null;

  const favorite = (): void => {
    favoriteAll(selection);
    setSelection([]);
  };
  const trash = (): void => {
    setSelection([]);
    void trashAll(selection);
  };

  return (
    <div role="toolbar" aria-label={t('Selection')} className="bulk-bar" onMouseDown={(e) => e.stopPropagation()}>
      <span className="bulk-bar__count">{tn('{n} selected', '{n} selected', selection.length)}</span>
      <button type="button" className="pill" onClick={favorite}>{t('Favorite')}</button>
      <button type="button" className="pill pill--danger" onClick={trash}>{t('Trash')}</button>
      <button type="button" className="bulk-bar__clear" aria-label={t('Clear selection')} title={t('Clear selection')} onClick={() => setSelection([])}>×</button>
    </div>
  );
}
