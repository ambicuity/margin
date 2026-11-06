import { act, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_SETTINGS, useSettings } from '../../stores/settings';
import { AutomationRow, newToken } from './AutomationRow';

describe('AutomationRow', () => {
  beforeEach(() => useSettings.setState({ ...DEFAULT_SETTINGS }));

  test('tokens are 32 random hex characters', () => {
    const a = newToken();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(newToken()).not.toBe(a);
  });

  test('without a token, offers to create one; links that change documents stay off', () => {
    render(<AutomationRow />);
    expect(screen.getByText(/Off: links can’t change documents/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create Token' }));
    expect(useSettings.getState().automationToken).toMatch(/^[0-9a-f]{32}$/);
  });

  test('with a token: shows it, copies it, and Reset makes a new one', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    useSettings.setState({ automationToken: 'b'.repeat(32) });
    render(<AutomationRow />);
    expect(screen.getByText('b'.repeat(32))).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy Token' })); });
    expect(writeText).toHaveBeenCalledWith('b'.repeat(32));
    expect(screen.getByRole('status')).toHaveTextContent('Copied');
    fireEvent.click(screen.getByRole('button', { name: 'Reset Token' }));
    expect(useSettings.getState().automationToken).not.toBe('b'.repeat(32));
    expect(useSettings.getState().automationToken).toMatch(/^[0-9a-f]{32}$/);
  });

  test('Turn Off clears the token', () => {
    useSettings.setState({ automationToken: 'c'.repeat(32) });
    render(<AutomationRow />);
    fireEvent.click(screen.getByRole('button', { name: 'Turn Off' }));
    expect(useSettings.getState().automationToken).toBe('');
  });

  test('Copy Diary Link copies a ready write link with the token, for a shortcut to finish with its text', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    useSettings.setState({ automationToken: 'd'.repeat(32) });
    render(<AutomationRow />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy Diary Link' })); });
    expect(writeText).toHaveBeenCalledWith(`margin://write?path=Diary.md&token=${'d'.repeat(32)}&text=`);
  });
});

