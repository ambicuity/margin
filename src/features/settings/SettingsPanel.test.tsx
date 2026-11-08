import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SettingsPanel } from './SettingsPanel';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { useLibrary } from '../../stores/library';
import { loadLibrary, resetStores } from '../../test/stores';
import { setBackendForTests } from '../../lib/backend';
import type { MockBackend } from '../../lib/backend/mock';

let backend: MockBackend;

describe('SettingsPanel', () => {
  beforeEach(async () => {
    backend = resetStores();
    await loadLibrary();
  });
  afterEach(() => setBackendForTests(null));

  it('is hidden until pop === "prefs"', () => {
    render(<SettingsPanel />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('segmented controls and toggles write to useSettings', () => {
    render(<SettingsPanel />);
    act(() => useView.getState().openPop('prefs'));
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
    expect(useSettings.getState().appearance).toBe('light');
    fireEvent.click(screen.getByRole('radio', { name: 'Wide' }));
    expect(useSettings.getState().lineChars).toBe(80);
    fireEvent.click(screen.getByRole('switch', { name: /Typewriter mode/ }));
    expect(useSettings.getState().typewriter).toBe(true);
    fireEvent.click(screen.getByRole('switch', { name: /Syntax highlight/ }));
    expect(useSettings.getState().syntaxOn).toBe(true);
  });

  it('font size buttons bump the size', () => {
    render(<SettingsPanel />);
    act(() => useView.getState().openPop('prefs'));
    fireEvent.click(screen.getByRole('button', { name: 'Bigger text' }));
    expect(useSettings.getState().fontSize).toBe(18);
    expect(screen.getByText('18 px')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Smaller text' }));
    expect(useSettings.getState().fontSize).toBe(17);
  });

  it('shows the library root and changes it through the folder picker', async () => {
    backend.pickFolder = vi.fn(async () => '/Users/me/Notes');
    render(<SettingsPanel />);
    act(() => useView.getState().openPop('prefs'));
    expect(screen.getByText('/mock')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Change…' }));
    });
    expect(useLibrary.getState().root).toBe('/Users/me/Notes');
  });

  it('Escape, Command-period and the Done button close the panel', () => {
    render(<SettingsPanel />);
    act(() => useView.getState().openPop('prefs'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(useView.getState().pop).toBeNull();
    act(() => useView.getState().openPop('prefs'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: '.', metaKey: true });
    expect(useView.getState().pop).toBeNull();
    act(() => useView.getState().openPop('prefs'));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(useView.getState().pop).toBeNull();
  });

  it('groups settings into labelled sections', () => {
    render(<SettingsPanel />);
    act(() => useView.getState().openPop('prefs'));
    const appearance = screen.getByRole('region', { name: 'Appearance' });
    const writing = screen.getByRole('region', { name: 'Writing' });
    const library = screen.getByRole('region', { name: 'Library' });
    expect(appearance).toContainElement(screen.getByRole('radiogroup', { name: 'Editor font' }));
    expect(writing).toContainElement(screen.getByRole('switch', { name: 'Smart quotes' }));
    expect(library).toContainElement(screen.getByRole('button', { name: 'Change…' }));
  });

  it('saves custom style words when the field loses focus', () => {
    render(<SettingsPanel />);
    act(() => useView.getState().openPop('prefs'));
    const field = screen.getByLabelText(/Style check words/);
    fireEvent.change(field, { target: { value: 'synergy,  deep dive\nsynergy' } });
    fireEvent.blur(field);
    expect(useSettings.getState().styleCustom).toEqual(['synergy', 'deep dive']);
  });
});

describe('SettingsPanel on a phone (iOS Settings pages)', () => {
  beforeEach(async () => {
    resetStores();
    await loadLibrary();
    // The phone layout: the window is narrower than the stack breakpoint.
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: true, media, addEventListener: () => undefined, removeEventListener: () => undefined,
    }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setBackendForTests(null);
  });

  it('a choice is a row with its current value; it opens a page of choices', () => {
    render(<SettingsPanel />);
    act(() => useView.getState().openPop('prefs'));
    // No segmented control on the main page: a row naming the current choice.
    expect(screen.queryByRole('radio', { name: 'Light' })).toBeNull();
    const row = screen.getByRole('button', { name: /^Line width\s*Medium/ });
    fireEvent.click(row);
    expect(screen.getByRole('heading', { name: 'Line width' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Medium' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('radio', { name: 'Wide' }));
    expect(useSettings.getState().lineChars).toBe(80);
    expect(screen.getByRole('radio', { name: 'Wide' })).toHaveAttribute('aria-checked', 'true');
    // Back returns to the main page, where the row shows the new choice and has focus again.
    fireEvent.click(screen.getByRole('button', { name: 'Back to Settings' }));
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    const updated = screen.getByRole('button', { name: /^Line width\s*Wide/ });
    expect(updated).toHaveFocus();
  });

  it('Esc on a page goes back to the main page before closing the sheet', () => {
    render(<SettingsPanel />);
    act(() => useView.getState().openPop('prefs'));
    fireEvent.click(screen.getByRole('button', { name: /^Appearance\s*System/ }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(useView.getState().pop).toBe('prefs');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(useView.getState().pop).toBeNull();
  });

  it('opens on the main page again after closing on a page', () => {
    render(<SettingsPanel />);
    act(() => useView.getState().openPop('prefs'));
    fireEvent.click(screen.getByRole('button', { name: /^Editor font/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    act(() => useView.getState().openPop('prefs'));
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });
});
