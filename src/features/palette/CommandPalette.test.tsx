import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { CommandPalette } from './CommandPalette';
import { useView } from '../../stores/view';
import { useEditor } from '../../stores/editor';
import { loadLibrary, resetStores } from '../../test/stores';
import { setBackendForTests } from '../../lib/backend';

const optionLabels = () => screen.getAllByRole('option').map((el) => el.textContent ?? '');

describe('CommandPalette', () => {
  beforeEach(async () => {
    resetStores();
    await loadLibrary();
  });
  afterEach(() => setBackendForTests(null));

  it('renders nothing until a palette popover opens', () => {
    render(<CommandPalette />);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('typing "export" ranks the four export commands first', () => {
    render(<CommandPalette />);
    act(() => useView.getState().openPop('palette'));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'export' } });
    const first = optionLabels().slice(0, 4);
    expect(first.some((l) => l.includes('Export HTML'))).toBe(true);
    expect(first.some((l) => l.includes('Export Markdown'))).toBe(true);
    expect(first.some((l) => l.includes('Export Word'))).toBe(true);
    expect(first.some((l) => l.includes('Export PDF'))).toBe(true);
    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('Enter runs the selected command and closes', async () => {
    render(<CommandPalette />);
    act(() => useView.getState().openPop('palette'));
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'about margin' } });
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    expect(useView.getState().toast).toBe('Margin: a quiet place to write');
    expect(useView.getState().pop).toBeNull();
  });

  it('mode palette:files lists documents only and opens on Enter', async () => {
    render(<CommandPalette />);
    act(() => useView.getState().openPop('palette:files'));
    expect(screen.getByPlaceholderText('Open document…')).toBeInTheDocument();
    expect(optionLabels().some((l) => l.includes('About Margin'))).toBe(false);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'earth' } });
    await act(async () => {
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    expect(useEditor.getState().activeId).toBe('Research/Earth.md');
  });

  it('shows a text hit with a snippet for "rabbit"', () => {
    render(<CommandPalette />);
    act(() => useView.getState().openPop('palette'));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'rabbit' } });
    const hit = optionLabels().find((l) => l.startsWith('¶'));
    expect(hit).toBeDefined();
    expect(hit!.toLowerCase()).toContain('rabbit');
    expect(hit).toMatch(/in .+/);
  });

  it('arrow keys move the selection and Escape closes', () => {
    render(<CommandPalette />);
    act(() => useView.getState().openPop('palette:tab'));
    expect(screen.getByPlaceholderText('Open in a new tab…')).toBeInTheDocument();
    const input = screen.getByRole('combobox');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(useView.getState().pop).toBeNull();
  });
});
