import { afterEach, describe, expect, it } from 'vitest';
import { setPlatformForTests } from '../../platform';
import { lockExplanation, unlockButtonLabel, unlockNote } from './lockWording';

const NONE = { touchId: false, faceId: false };
const FACE = { touchId: false, faceId: true };
const TOUCH = { touchId: true, faceId: false };

describe('what the lock says', () => {
  afterEach(() => setPlatformForTests(null));

  it('names the biometric the device has', () => {
    expect(unlockButtonLabel(FACE)).toBe('Unlock with Face ID');
    expect(unlockButtonLabel(TOUCH)).toBe('Unlock with Touch ID');
    expect(unlockButtonLabel(NONE)).toBe('Unlock');
  });

  it('on iPhone and iPad: the passcode, never “your Mac”', () => {
    setPlatformForTests('ios');
    expect(unlockNote(FACE)).toBe('Or use your passcode.');
    expect(unlockNote(NONE)).toBe('Use your passcode.');
    const text = lockExplanation(FACE, true);
    expect(text).toContain('Face ID or your passcode');
    expect(text).not.toMatch(/Mac|⌘|FileVault/);
    expect(lockExplanation(NONE, false)).toBe('Needs a passcode on this device.');
  });

  it('on the Mac: Touch ID or the Mac’s password, and the shortcut', () => {
    setPlatformForTests('macos');
    expect(unlockNote(TOUCH)).toBe('Or use your Mac’s password.');
    expect(lockExplanation(TOUCH, true)).toContain('Touch ID or your Mac’s password');
    expect(lockExplanation(TOUCH, true)).toContain('⌃⌘L');
  });
});
