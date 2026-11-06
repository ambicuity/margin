import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HistoryPanel } from './HistoryPanel';
import { useEditor } from '../../stores/editor';
import { useView } from '../../stores/view';
import { loadLibrary, resetStores } from '../../test/stores';
import { setBackendForTests } from '../../lib/backend';
import type { MockBackend } from '../../lib/backend/mock';

const WELCOME = 'Welcome.md';
let backend: MockBackend;

describe('HistoryPanel', () => {
  beforeEach(async () => {
    backend = resetStores();
    await loadLibrary();
  });
  afterEach(() => setBackendForTests(null));

  it('shows the empty state when there are no versions', async () => {
    await useEditor.getState().loadVersions(WELCOME);
    render(<HistoryPanel />);
    act(() => useView.getState().openPop('history'));
    expect(screen.getByText('No earlier versions yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore' })).toBeDisabled();
  });

  it('shows a designed empty state when the current version has no text', async () => {
    await useEditor.getState().loadVersions(WELCOME);
    act(() => useEditor.setState((s) => ({ texts: { ...s.texts, [WELCOME]: '' } })));
    render(<HistoryPanel />);
    act(() => useView.getState().openPop('history'));
    expect(screen.getByText('Nothing written yet')).toBeInTheDocument();
    expect(screen.queryByText('Empty')).toBeNull();
  });

  it('lists versions after a snapshot and restores the selected one', async () => {
    await backend.snapshot(WELCOME, 'old words here');
    await useEditor.getState().loadVersions(WELCOME);
    render(<HistoryPanel />);
    act(() => useView.getState().openPop('history'));
    const rows = screen.getAllByRole('option');
    expect(rows[0]).toHaveTextContent('Current version');
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveTextContent(/3 words · −\d+ vs now/);
    fireEvent.click(rows[1]!);
    await waitFor(() => expect(screen.getByTestId('history-text')).toHaveTextContent('old words here'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    });
    expect(useEditor.getState().texts[WELCOME]).toBe('old words here');
    expect(useView.getState().toast).toMatch(/^Restored the version from /);
    expect(useView.getState().pop).toBeNull();
  });
});
