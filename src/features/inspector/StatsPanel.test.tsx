import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { textStats } from '../../lib/text/stats';
import { useEditor } from '../../stores/editor';
import { setEditorHandle } from '../document/editorRef';
import { setupWelcomeLibrary, WELCOME_ID } from '../document/testSetup';
import { StatsPanel, STATS_DELAY_MS } from './StatsPanel';

const value = (group: HTMLElement, label: string) =>
  within(group).getByText(label).nextElementSibling?.textContent;

describe('StatsPanel', () => {
  beforeEach(async () => {
    await setupWelcomeLibrary();
  });
  afterEach(() => {
    setEditorHandle(null);
    vi.useRealTimers();
  });

  it('shows the document figures, matching the counting rules', () => {
    render(<StatsPanel />);
    const doc = screen.getByRole('group', { name: 'Document' });
    const expected = textStats(useEditor.getState().texts[WELCOME_ID]!);
    expect(value(doc, 'Words')).toBe(expected.words.toLocaleString());
    expect(value(doc, 'Sentences')).toBe(String(expected.sentences));
    expect(value(doc, 'Paragraphs')).toBe(String(expected.paragraphs));
    expect(value(doc, 'Reading time')).toBe(`${expected.readingMinutes} min`);
  });

  it('updates a moment after typing pauses, not on every keystroke', () => {
    vi.useFakeTimers();
    render(<StatsPanel />);
    act(() => useEditor.getState().setText(WELCOME_ID, 'Three short words.'));
    const doc = screen.getByRole('group', { name: 'Document' });
    expect(value(doc, 'Words')).not.toBe('3');
    act(() => vi.advanceTimersByTime(STATS_DELAY_MS));
    expect(value(doc, 'Words')).toBe('3');
  });

  it('adds a Selection group while text is selected', () => {
    render(<StatsPanel />);
    expect(screen.queryByRole('group', { name: 'Selection' })).toBeNull();
    setEditorHandle({ view: null, focus: () => undefined, getSelection: () => 'Two words.', placeCaret: () => undefined } as never);
    act(() => useEditor.getState().setSelection(0, 5));
    const selection = screen.getByRole('group', { name: 'Selection' });
    expect(value(selection, 'Words')).toBe('2');
  });

  it('refreshes when only the selection anchor moves, e.g. Select All at the end (review #2)', () => {
    render(<StatsPanel />);
    const end = useEditor.getState().texts[WELCOME_ID]!.length;
    act(() => useEditor.getState().setSelection(end, end));
    expect(screen.queryByRole('group', { name: 'Selection' })).toBeNull();
    setEditorHandle({ view: null, focus: () => undefined, getSelection: () => 'Everything here.', placeCaret: () => undefined } as never);
    act(() => useEditor.getState().setSelection(0, end));
    expect(screen.getByRole('group', { name: 'Selection' })).toBeInTheDocument();
  });
});
