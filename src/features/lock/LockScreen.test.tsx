import { act, fireEvent, render, screen } from '@testing-library/react';
import { setLockTransportForTests, useLock } from '../../stores/lock';
import { LockScreen } from './LockScreen';

describe('LockScreen', () => {
  afterEach(() => {
    setLockTransportForTests(null);
    useLock.setState({ locked: false, unlocking: false, error: '' });
  });

  test('asks once as it appears; a cancel leaves it waiting for a click', async () => {
    const unlock = vi.fn(async () => false);
    setLockTransportForTests({ info: async () => ({ locked: true, available: true, touchId: true }), lock: async () => undefined, unlock });
    useLock.setState({ locked: true, available: true, touchId: true });
    await act(async () => { render(<LockScreen />); });
    expect(unlock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog', { name: 'Margin is locked' })).toBeInTheDocument();
    unlock.mockResolvedValueOnce(true);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Unlock with Touch ID' })); });
    expect(useLock.getState().locked).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('shows why unlocking failed', async () => {
    setLockTransportForTests({ info: async () => ({ locked: true, available: true, touchId: false }), lock: async () => undefined, unlock: async () => { throw new Error('Authentication failed.'); } });
    useLock.setState({ locked: true, available: true, touchId: false });
    await act(async () => { render(<LockScreen />); });
    expect(screen.getByRole('status')).toHaveTextContent('Authentication failed.');
    expect(screen.getByRole('button', { name: 'Unlock' })).toBeInTheDocument();
  });
});
