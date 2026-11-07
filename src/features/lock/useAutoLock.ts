// Settings ▸ Privacy ▸ Lock Margin: locks on switching to another app, or on
// coming back after so many minutes away (sleep included: it's wall-clock time).

import { useEffect } from 'react';
import { lockAfterAway, useLock } from '../../stores/lock';
import { useSettings } from '../../stores/settings';

export function useAutoLock(): void {
  useEffect(() => {
    let awayAt: number | null = null;
    const leave = (): void => {
      awayAt = Date.now();
      if (useSettings.getState().appLock === 'away') void useLock.getState().lockNow();
    };
    const back = (): void => {
      const since = awayAt;
      awayAt = null;
      if (since !== null && lockAfterAway(useSettings.getState().appLock, Date.now() - since)) void useLock.getState().lockNow();
    };
    const visibility = (): void => (document.hidden ? leave() : back());
    window.addEventListener('blur', leave);
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', leave);
      window.removeEventListener('focus', back);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
}
