// Settings ▸ Privacy ▸ Lock Margin: when Margin hides itself behind Touch ID
// (or the Mac's password). Offered only where macOS can check the owner.

import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { lockTransport } from '../../stores/lock';
import { useSettings } from '../../stores/settings';
import { APP_LOCKS, type AppLock } from '../../stores/settingsSchema';

const LABELS: Record<AppLock, string> = {
  off: t('Never'),
  launch: t('When Margin opens'),
  away: t('When you switch to another app'),
  5: t('After 5 minutes away'),
  15: t('After 15 minutes away'),
  60: t('After an hour away'),
};

export function LockRow() {
  const value = useSettings((s) => s.appLock);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [touchId, setTouchId] = useState(false);
  useEffect(() => {
    let live = true;
    lockTransport().info()
      .then((info) => { if (live) { setAvailable(info.available); setTouchId(info.touchId); } })
      .catch(() => { if (live) setAvailable(false); });
    return () => { live = false; };
  }, []);
  return (
    <div className="prefs__row">
      <label className="prefs__text" htmlFor="prefs-lock">
        <span>{t('Lock Margin')}</span>
        <span className="prefs__sub">
          {available === false
            ? t('Needs the Margin app on a Mac with a password.')
            : t('Asks for {method} before showing your writing (⌃⌘L locks now). This keeps people at your Mac out of Margin; your documents stay ordinary files, which FileVault protects on disk.', {
              method: touchId ? t('Touch ID or your Mac’s password') : t('your Mac’s password'),
            })}
        </span>
      </label>
      <select id="prefs-lock" className="prefs__pill" value={value} disabled={!available}
        onChange={(e) => useSettings.getState().set({ appLock: e.target.value as AppLock })}>
        {APP_LOCKS.map((v) => <option key={v} value={v}>{LABELS[v]}</option>)}
      </select>
    </div>
  );
}
