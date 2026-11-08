// What the window shows while Margin is locked: no text, no names, one button.
// It asks for Touch ID or Face ID (or the Mac's password, the passcode) as it appears and whenever the
// window comes back to the front, never again right after a cancel.

import { useEffect } from 'react';
import { t } from '../../i18n';
import { useLock } from '../../stores/lock';
import { unlockButtonLabel, unlockNote } from './lockWording';
import './lock.css';

export function LockScreen() {
  const locked = useLock((s) => s.locked);
  const unlocking = useLock((s) => s.unlocking);
  const error = useLock((s) => s.error);
  const touchId = useLock((s) => s.touchId);
  const faceId = useLock((s) => s.faceId);
  const unlock = useLock((s) => s.unlock);

  useEffect(() => {
    if (!locked) return undefined;
    void unlock();
    const onFocus = (): void => void useLock.getState().unlock();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [locked, unlock]);

  if (!locked) return null;
  return (
    <div className="lock-screen" role="dialog" aria-modal="true" aria-labelledby="lock-title" data-tauri-drag-region>
      <svg className="lock-screen__icon" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
        <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      </svg>
      <h1 id="lock-title" className="lock-screen__title">{t('Margin is locked')}</h1>
      <button type="button" className="lock-screen__button" disabled={unlocking} onClick={() => void unlock()}>
        {unlockButtonLabel({ touchId, faceId })}
      </button>
      <p className="lock-screen__note" role="status">{error || unlockNote({ touchId, faceId })}</p>
    </div>
  );
}
