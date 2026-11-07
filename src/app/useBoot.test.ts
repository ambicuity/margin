import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLockTransportForTests, useLock } from '../stores/lock';
import { useLibrary } from '../stores/library';
import { useSettings } from '../stores/settings';
import { resetStores } from '../test/stores';
import { boot } from './useBoot';

describe('boot', () => {
  afterEach(() => {
    setLockTransportForTests(null);
    vi.restoreAllMocks();
  });

  it('locked at opening, it reads the library only after the owner unlocks', async () => {
    resetStores();
    vi.spyOn(useSettings.getState(), 'hydrate').mockResolvedValue(undefined);
    useSettings.setState({ appLock: 'launch' } as never);
    setLockTransportForTests({
      info: async () => ({ locked: false, available: true, touchId: true }),
      lock: async () => {},
      unlock: async () => true,
    });
    useLock.setState({ locked: false, available: false, unlocking: false, error: '' });
    const load = vi.spyOn(useLibrary.getState(), 'load');
    let booted = false;
    const booting = boot().then(() => { booted = true; });
    await new Promise((r) => setTimeout(r, 10));
    expect(useLock.getState().locked).toBe(true);
    expect(load).not.toHaveBeenCalled();
    expect(booted).toBe(false);
    await useLock.getState().unlock();
    await booting;
    expect(load).toHaveBeenCalled();
  });
});
