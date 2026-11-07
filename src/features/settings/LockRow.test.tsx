import { fireEvent, render, screen } from '@testing-library/react';
import { setLockTransportForTests } from '../../stores/lock';
import { DEFAULT_SETTINGS, useSettings } from '../../stores/settings';
import { LockRow } from './LockRow';

const transport = (available: boolean) => ({
  info: async () => ({ locked: false, available, touchId: available }),
  lock: async () => undefined,
  unlock: async () => true,
});

describe('Settings ▸ Privacy ▸ Lock Margin', () => {
  beforeEach(() => useSettings.setState({ ...DEFAULT_SETTINGS }));
  afterEach(() => setLockTransportForTests(null));

  test('choosing when Margin locks; says plainly what it protects', async () => {
    setLockTransportForTests(transport(true));
    render(<LockRow />);
    const select = await screen.findByRole('combobox', { name: /Lock Margin/ });
    await screen.findByText(/Touch ID or your Mac’s password/);
    expect(screen.getByText(/FileVault protects on disk/)).toBeInTheDocument();
    fireEvent.change(select, { target: { value: '15' } });
    expect(useSettings.getState().appLock).toBe('15');
  });

  test('not offered where nobody can be asked', async () => {
    setLockTransportForTests(transport(false));
    render(<LockRow />);
    expect(await screen.findByText('Needs the Margin app on a Mac with a password.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Lock Margin/ })).toBeDisabled();
  });
});
