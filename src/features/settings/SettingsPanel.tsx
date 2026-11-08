/** Settings as a sheet, used where there is no separate Settings window (the
 *  browser build and iOS). On the Mac, ⌘, opens SettingsWindow instead. On a
 *  phone, a choice row opens a page of its own inside the sheet (prefsPages). */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { t } from '../../i18n';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { changeLibraryRoot, restoreSampleDocuments } from './libraryRoot';
import { SettingsSections } from './SettingsContent';
import { choiceRowId, PrefsPagesContext, type PrefsPages } from './prefsPages';
import { ChevronLeftIcon } from '../shared/icons';
import './settings.css';
import { useDialogFocus } from '../shared/useDialogFocus';

/** Esc and ⌘. both dismiss a macOS sheet. */
const isDismissKey = (e: KeyboardEvent): boolean => e.key === 'Escape' || (e.key === '.' && e.metaKey);

interface OpenPage {
  id: string;
  title: string;
  /** Where the main page was scrolled to, to return to it. */
  scrollTop: number;
}

function usePages(dialogRef: React.RefObject<HTMLDivElement>, isOpen: boolean) {
  const [page, setPage] = useState<OpenPage | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<{ id: string; scrollTop: number } | null>(null);

  // A sheet opens on its main page.
  useEffect(() => {
    if (!isOpen) setPage(null);
  }, [isOpen]);

  // Opening a page puts focus on Back; going back returns focus and scroll to the row.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (page) {
      if (dialog) dialog.scrollTop = 0;
      backRef.current?.focus();
      return;
    }
    const back = returnTo.current;
    if (!back) return;
    returnTo.current = null;
    if (dialog) dialog.scrollTop = back.scrollTop;
    document.getElementById(choiceRowId(back.id))?.focus({ preventScroll: true });
  }, [page, dialogRef]);

  const pages = useMemo<PrefsPages>(() => ({
    openId: page?.id ?? null,
    open: (id, title) => setPage({ id, title, scrollTop: dialogRef.current?.scrollTop ?? 0 }),
    slot,
  }), [page, slot, dialogRef]);

  const back = (): void => {
    if (page) returnTo.current = { id: page.id, scrollTop: page.scrollTop };
    setPage(null);
  };
  return { page, pages, back, backRef, setSlot };
}

export function SettingsPanel() {
  const open = useView((s) => s.pop === 'prefs');
  const closePop = useView((s) => s.closePop);
  const root = useLibrary((s) => s.root);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef, open);
  const { page, pages, back, backRef, setSlot } = usePages(dialogRef, open);
  if (!open) return null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!isDismissKey(e)) return;
    e.preventDefault();
    e.stopPropagation();
    // On a page, Esc goes back to the main page first.
    if (page) back();
    else closePop();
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
          {page && (
            <button ref={backRef} type="button" className="prefs__back" aria-label={t('Back to {name}', { name: t('Settings') })} onClick={back}>
              <ChevronLeftIcon />
              <span>{t('Settings')}</span>
            </button>
          )}
          <h1 id="prefs-title" className="prefs__title">{page ? page.title : t('Settings')}</h1>
          <button type="button" className="prefs__done" onClick={closePop}>{t('Done')}</button>
        </header>
        <PrefsPagesContext.Provider value={pages}>
          <div className="prefs__body" hidden={page !== null}>
            <SettingsSections library={{ root, onChangeRoot: () => void changeLibraryRoot(), onRestore: restore }} />
          </div>
        </PrefsPagesContext.Provider>
        <div ref={setSlot} className="prefs__body prefs__page" hidden={page === null} />
      </div>
    </div>
  );
}
