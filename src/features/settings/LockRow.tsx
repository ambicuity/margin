// Settings ▸ Privacy ▸ Lock Margin: when Margin hides itself behind Touch ID
// or Face ID (or the Mac's password, the device passcode). Offered only where
// the system can check the owner (lock/lockWording.ts says how, per device).

import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { lockTransport } from '../../stores/lock';
import { lockExplanation } from '../lock/lockWording';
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
  const [biometrics, setBiometrics] = useState({ touchId: false, faceId: false });
  useEffect(() => {
    let live = true;
    lockTransport().info()
      .then((info) => { if (live) { setAvailable(info.available); setBiometrics({ touchId: info.touchId, faceId: info.faceId ?? false }); } })
      .catch(() => { if (live) setAvailable(false); });
    return () => { live = false; };
  }, []);
  return (
    <div className="prefs__row">
      <label className="prefs__text" htmlFor="prefs-lock">
        <span>{t('Lock Margin')}</span>
        <span className="prefs__sub">
          {lockExplanation(biometrics, available)}
        </span>
      </label>
      <select id="prefs-lock" className="prefs__pill" value={value} disabled={!available}
        onChange={(e) => useSettings.getState().set({ appLock: e.target.value as AppLock })}>
        {APP_LOCKS.map((v) => <option key={v} value={v}>{LABELS[v]}</option>)}
      </select>
    </div>
  );
}
