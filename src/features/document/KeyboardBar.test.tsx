import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { setPlatformForTests } from '../../platform';
import { useView } from '../../stores/view';
import { KeyboardBar } from './KeyboardBar';

const invoke = vi.fn();
vi.mock('@tauri-apps/api/core', () => ({ invoke: (...args: unknown[]) => invoke(...args) }));

describe('the markup bar’s Scan Text key', () => {
  afterEach(() => {
    setPlatformForTests(null);
    invoke.mockReset();
  });

  it('is there on iPhone and iPad, not on the Mac', () => {
    setPlatformForTests('macos');
    const { unmount } = render(<KeyboardBar />);
    expect(screen.queryByRole('button', { name: 'Scan Text' })).toBeNull();
    unmount();
    setPlatformForTests('ios');
    render(<KeyboardBar />);
    expect(screen.getByRole('button', { name: 'Scan Text' })).toBeInTheDocument();
  });

  it('asks iOS for camera text, and says so when there is no camera to use', async () => {
    setPlatformForTests('ios');
    invoke.mockResolvedValue(false);
    render(<KeyboardBar />);
    fireEvent.click(screen.getByRole('button', { name: 'Scan Text' }));
    await waitFor(() => expect(useView.getState().toast).toBe('Scan Text isn’t available here.'));
    expect(invoke).toHaveBeenCalledWith('scan_text');
  });

  it('stays quiet when iOS took the request', async () => {
    setPlatformForTests('ios');
    useView.setState({ toast: '' });
    invoke.mockResolvedValue(true);
    render(<KeyboardBar />);
    fireEvent.click(screen.getByRole('button', { name: 'Scan Text' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledWith('scan_text'));
    expect(useView.getState().toast).toBe('');
  });
});
