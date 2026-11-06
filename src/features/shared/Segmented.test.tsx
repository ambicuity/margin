import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Segmented } from './Segmented';

const OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const;

function Harness() {
  const [value, setValue] = useState<'light' | 'dark' | 'system'>('dark');
  return <Segmented<'light' | 'dark' | 'system'> label="Appearance" value={value} options={OPTIONS} onChange={setValue} />;
}

describe('Segmented', () => {
  it('is a single tab stop: only the selected option is tabbable', () => {
    render(<Harness />);
    const tabbable = screen.getAllByRole('radio').map((r) => r.getAttribute('tabindex'));
    expect(tabbable).toEqual(['-1', '0', '-1']);
  });

  it('arrow keys select and focus the next or previous option, wrapping', () => {
    render(<Harness />);
    const dark = screen.getByRole('radio', { name: 'Dark' });
    dark.focus();
    fireEvent.keyDown(dark, { key: 'ArrowRight' });
    const system = screen.getByRole('radio', { name: 'System' });
    expect(system).toHaveAttribute('aria-checked', 'true');
    expect(system).toHaveFocus();
    fireEvent.keyDown(system, { key: 'ArrowRight' });
    expect(screen.getByRole('radio', { name: 'Light' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Light' }), { key: 'ArrowLeft' });
    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true');
  });

  it('Home and End jump to the first and last option', () => {
    render(<Harness />);
    const dark = screen.getByRole('radio', { name: 'Dark' });
    fireEvent.keyDown(dark, { key: 'End' });
    expect(screen.getByRole('radio', { name: 'System' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('radio', { name: 'System' }), { key: 'Home' });
    expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true');
  });
});
