// What the lock says, on the Mac (Touch ID or the Mac's password) and on
// iPhone and iPad (Face ID or Touch ID, or the passcode). Shared by the lock
// screen and Settings ▸ Privacy so the two always agree.

import { t } from '../../i18n';
import { platform } from '../../platform';

export interface Biometrics {
  touchId: boolean;
  faceId: boolean;
}

const onIos = (): boolean => platform() === 'ios';

/** The lock screen's button. */
export function unlockButtonLabel(b: Biometrics): string {
  if (b.faceId) return t('Unlock with Face ID');
  if (b.touchId) return t('Unlock with Touch ID');
  return t('Unlock');
}

/** The line under it: the fallback, or the only way. */
export function unlockNote(b: Biometrics): string {
  const biometric = b.faceId || b.touchId;
  if (onIos()) return biometric ? t('Or use your passcode.') : t('Use your passcode.');
  return biometric ? t('Or use your Mac’s password.') : t('Use your Mac’s password.');
}

/** Settings ▸ Privacy ▸ Lock Margin: what locking does here. */
export function lockExplanation(b: Biometrics, available: boolean | null): string {
  if (onIos()) {
    if (available === false) return t('Needs a passcode on this device.');
    const method = b.faceId ? t('Face ID or your passcode') : b.touchId ? t('Touch ID or your passcode') : t('your passcode');
    return t('Asks for {method} before showing your writing. This keeps people using this device out of Margin; your documents stay ordinary files, which the device encrypts while it is locked.', { method });
  }
  if (available === false) return t('Needs the Margin app on a Mac with a password.');
  return t('Asks for {method} before showing your writing (⌃⌘L locks now). This keeps people at your Mac out of Margin; your documents stay ordinary files, which FileVault protects on disk.', {
    method: b.touchId ? t('Touch ID or your Mac’s password') : t('your Mac’s password'),
  });
}
