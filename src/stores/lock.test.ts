import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lockAfterAway, setLockTransportForTests, useLock, whenUnlocked, type LockTransport } from './lock';
import { useView } from './view';

function fakeTransport(answer: boolean | Error = true) {
  const calls: string[] = [];
  const transport: LockTransport = {
    info: async () => ({ locked: false, available: true, touchId: true }),
    lock: async () => { calls.push('lock'); },
    unlock: async () => {
      calls.push('unlock');
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
  return { transport, calls };
}

describe('the lock', () => {
  beforeEach(() => useLock.setState({ locked: false, unlocking: false, error: '', available: true }));
  afterEach(() => setLockTransportForTests(null));

  it('locking closes whatever is open and asks the app to lock', async () => {
    const fake = fakeTransport();
    setLockTransportForTests(fake.transport);
    useView.setState({ pop: 'palette', ctx: { kind: 'editor', id: null, x: 0, y: 0 } });
    await useLock.getState().lockNow();
    expect(useLock.getState().locked).toBe(true);
    expect(useView.getState()).toMatchObject({ pop: null, ctx: null });
    expect(fake.calls).toEqual(['lock']);
  });

  it('only a successful unlock opens it; cancelling keeps it locked; a failure is shown', async () => {
    useLock.setState({ locked: true });
    setLockTransportForTests(fakeTransport(false).transport);
    await useLock.getState().unlock();
    expect(useLock.getState()).toMatchObject({ locked: true, error: '' });
    setLockTransportForTests(fakeTransport(new Error('Biometry is locked out.')).transport);
    await useLock.getState().unlock();
    expect(useLock.getState()).toMatchObject({ locked: true, error: 'Biometry is locked out.' });
    setLockTransportForTests(fakeTransport(true).transport);
    await useLock.getState().unlock();
    expect(useLock.getState()).toMatchObject({ locked: false, error: '' });
  });

  it('whenUnlocked waits for the unlock', async () => {
    useLock.setState({ locked: true });
    const done = vi.fn();
    void whenUnlocked().then(done);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    useLock.setState({ locked: false });
    await Promise.resolve();
    expect(done).toHaveBeenCalled();
  });
});

describe('starting up', () => {
  afterEach(() => setLockTransportForTests(null));

  it('locks at opening when Settings ask for it and this Mac can check the owner', async () => {
    useLock.setState({ locked: false, available: false });
    const fake = fakeTransport();
    setLockTransportForTests(fake.transport);
    await useLock.getState().start('launch');
    expect(useLock.getState()).toMatchObject({ locked: true, available: true, touchId: true });
  });

  it('never locks where nobody can unlock it (no way to check the owner)', async () => {
    useLock.setState({ locked: false, available: false });
    setLockTransportForTests({ ...fakeTransport().transport, info: async () => ({ locked: false, available: false, touchId: false }) });
    await useLock.getState().start('launch');
    expect(useLock.getState().locked).toBe(false);
    await useLock.getState().lockNow();
    expect(useLock.getState().locked).toBe(false);
  });
});

describe('when Margin locks itself', () => {
  const MIN = 60_000;
  it('on switching away, after minutes away, or only at opening', () => {
    expect(lockAfterAway('off', 99 * MIN)).toBe(false);
    expect(lockAfterAway('launch', 99 * MIN)).toBe(false);
    expect(lockAfterAway('away', 0)).toBe(true);
    expect(lockAfterAway('5', 4 * MIN)).toBe(false);
    expect(lockAfterAway('5', 5 * MIN)).toBe(true);
    expect(lockAfterAway('60', 59 * MIN)).toBe(false);
  });
});

describe('locking with unsaved work', () => {
  afterEach(() => setLockTransportForTests(null));

  it('pending edits are saved before the lock (the app refuses file access while locked); after unlocking the library is reread', async () => {
    const order: string[] = [];
    const { useEditor } = await import('./editor');
    const { useLibrary } = await import('./library');
    vi.spyOn(useEditor.getState(), 'flushAll').mockImplementation(async () => { order.push('save'); return true; });
    vi.spyOn(useLibrary.getState(), 'refresh').mockImplementation(async () => { order.push('refresh'); });
    const { useTextIndex } = await import('../features/library/textIndex');
    vi.spyOn(useTextIndex.getState(), 'loadAll').mockImplementation(async () => {});
    useLibrary.setState({ loaded: true });
    setLockTransportForTests({
      info: async () => ({ locked: false, available: true, touchId: true }),
      lock: async () => { order.push('lock'); },
      unlock: async () => true,
    });
    useLock.setState({ locked: false, available: true, unlocking: false, error: '' });
    await useLock.getState().lockNow();
    await useLock.getState().unlock();
    expect(order).toEqual(['save', 'lock', 'save', 'refresh']);
    vi.restoreAllMocks();
  });
});

