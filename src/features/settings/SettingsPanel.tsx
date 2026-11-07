/** Settings as a sheet, used where there is no separate Settings window (the
 *  browser build). In the app, ⌘, opens SettingsWindow instead. */
import { useRef, type KeyboardEvent } from 'react';
import { t } from '../../i18n';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { changeLibraryRoot, restoreSampleDocuments } from './libraryRoot';
import { SettingsSections } from './SettingsContent';
import './settings.css';
import { useDialogFocus } from '../shared/useDialogFocus';

/** Esc and ⌘. both dismiss a macOS sheet. */
const isDismissKey = (e: KeyboardEvent): boolean => e.key === 'Escape' || (e.key === '.' && e.metaKey);

export function SettingsPanel() {
  const open = useView((s) => s.pop === 'prefs');
  const closePop = useView((s) => s.closePop);
  const root = useLibrary((s) => s.root);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, open);
  if (!open) return null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!isDismissKey(e)) return;
    e.preventDefault();
    e.stopPropagation();
    closePop();
  };
  const restore = () => {
    closePop();
    void restoreSampleDocuments();
  };

  return (
    <div className="prefs-backdrop" onMouseDown={closePop}>
      <div ref={dialogRef} className="prefs" role="dialog" aria-modal="true" aria-labelledby="prefs-title" tabIndex={-1}
        onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKeyDown}>
        <header className="prefs__head">
          <h1 id="prefs-title" className="prefs__title">{t('Settings')}</h1>
          <button type="button" className="prefs__done" onClick={closePop}>{t('Done')}</button>
        </header>
        <div className="prefs__body">
          <SettingsSections library={{ root, onChangeRoot: () => void changeLibraryRoot(), onRestore: restore }} />
        </div>
      </div>
    </div>
  );
}
