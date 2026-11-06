import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { EditorView } from '@codemirror/view';
import { SearchPopover } from './SearchPopover';
import { useView } from '../../stores/view';
import { useEditor } from '../../stores/editor';
import { setEditorHandle } from '../document/editorRef';
import { makeView } from '../../editor/testView';
import { outline } from '../../lib/markdown/outline';
import { loadLibrary, resetStores } from '../../test/stores';
import { setBackendForTests, WELCOME_LIBRARY } from '../../lib/backend';

const TEXT = WELCOME_LIBRARY['Welcome.md']!;
let view: EditorView;

function mountEditor(doc: string): EditorView {
  const v = makeView({ doc });
  setEditorHandle({
    get view() { return v; },
    focus: () => v.focus(),
    getSelection: () => v.state.sliceDoc(v.state.selection.main.from, v.state.selection.main.to),
    placeCaret: (from, to) => v.dispatch({ selection: { anchor: from, head: to ?? from } }),
  });
  return v;
}

describe('SearchPopover', () => {
  beforeEach(async () => {
    resetStores();
    await loadLibrary();
    view = mountEditor(TEXT);
  });
  afterEach(() => {
    view.destroy();
    setBackendForTests(null);
  });

  it('lists the outline headings of Welcome.md', () => {
    render(<SearchPopover />);
    act(() => useView.getState().openPop('search'));
    const labels = screen.getAllByRole('option').map((el) => el.textContent);
    expect(labels[0]).toContain('Welcome to Margin');
    expect(labels.some((l) => l?.includes('Focus'))).toBe(true);
    expect(labels.length).toBe(outline(TEXT).length);
  });

  it('query "focus" shows a match count and filtered items', () => {
    render(<SearchPopover />);
    act(() => useView.getState().openPop('search'));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'focus' } });
    expect(screen.getByText(/\d+ match(es)?/)).toBeInTheDocument();
    const labels = screen.getAllByRole('option').map((el) => el.textContent ?? '');
    expect(labels.every((l) => l.toLowerCase().includes('focus'))).toBe(true);
  });

  it('ArrowDown + Enter navigates the editor to the second heading', () => {
    render(<SearchPopover />);
    act(() => useView.getState().openPop('search'));
    const dispatch = vi.spyOn(view, 'dispatch');
    const input = screen.getByRole('combobox');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(dispatch).toHaveBeenCalled();
    expect(view.state.selection.main.from).toBe(outline(TEXT)[1]!.offset);
  });

  it('replace next and replace all edit the document', async () => {
    render(<SearchPopover />);
    act(() => useView.getState().openPop('search'));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Margin' } });
    fireEvent.click(screen.getByRole('button', { name: /^Replace$/ }));
    const repl = screen.getByPlaceholderText('Replace with');
    fireEvent.change(repl, { target: { value: 'Quill' } });
    fireEvent.keyDown(repl, { key: 'Enter' });
    expect(view.state.doc.toString()).toContain('Quill');
    fireEvent.keyDown(repl, { key: 'Enter', metaKey: true });
    expect(view.state.doc.toString()).not.toContain('Margin');
    expect(useView.getState().toast).toMatch(/^Replaced \d+ match/);
  });

  it('Escape closes and returns focus to the editor', () => {
    render(<SearchPopover />);
    act(() => useView.getState().openPop('search'));
    const focus = vi.spyOn(view, 'focus');
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
    expect(useView.getState().pop).toBeNull();
    expect(focus).toHaveBeenCalled();
    expect(useEditor.getState().activeId).toBe('Welcome.md');
  });
});
