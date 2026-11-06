import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ContextMenu } from './ContextMenu';
import { contextItems } from './contextItems';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { loadLibrary, resetStores } from '../../test/stores';
import { setBackendForTests } from '../../lib/backend';

const labelsOf = (kind: string, id: string | null) =>
  contextItems({ kind, id, x: 0, y: 0 }).map((it) => ('sep' in it ? '—' : it.label));

describe('ContextMenu', () => {
  beforeEach(async () => {
    resetStores();
    await loadLibrary();
  });
  afterEach(() => setBackendForTests(null));

  it('file menu shows "Move to Trash" and selecting it trashes the file', async () => {
    render(<ContextMenu />);
    act(() => useView.getState().openCtx({ kind: 'file', id: 'Research/Earth.md', x: 20, y: 30 }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Move to Trash' }));
    });
    expect(useLibrary.getState().trash.map((t) => t.name)).toContain('Earth.md');
    expect(useView.getState().ctx).toBeNull();
  });

  it('ports the prototype item sets per kind', () => {
    expect(labelsOf('file', 'Welcome.md')).toEqual([
      'Open', 'Open in New Tab', '—', 'Rename…', 'Move To…', 'Duplicate', 'Add to Favorites', 'Copy Link', '—',
      'Export HTML', 'Export Markdown', '—', 'Move to Trash',
    ]);
    expect(labelsOf('folder', 'Research')).toEqual([
      'Open', '—', 'New Document Here', 'New Folder Here', '—', 'Rename', 'Add to Favorites', '—', 'Move to Trash',
    ]);
    expect(labelsOf('location', 'Documents')).toEqual([
      'Open', '—', 'New Document Here', 'New Folder Here', '—', 'Add to Favorites',
    ]);
    expect(labelsOf('editor', null)).toContain('Find…');
    expect(labelsOf('editor', null)).toContain('Spelling');
    expect(labelsOf('trash', 'missing')).toEqual([]);
  });

  it('Escape and an outside mousedown close the menu', () => {
    render(<ContextMenu />);
    act(() => useView.getState().openCtx({ kind: 'folder', id: 'Research', x: 20, y: 30 }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(useView.getState().ctx).toBeNull();
    act(() => useView.getState().openCtx({ kind: 'folder', id: 'Research', x: 20, y: 30 }));
    fireEvent.mouseDown(document.body);
    expect(useView.getState().ctx).toBeNull();
  });

  it('clamps the position to the window', () => {
    render(<ContextMenu />);
    act(() => useView.getState().openCtx({ kind: 'file', id: 'Welcome.md', x: 5000, y: 5000 }));
    const menu = screen.getByRole('menu');
    expect(parseInt(menu.style.left, 10)).toBeLessThanOrEqual(window.innerWidth - 250);
    expect(parseInt(menu.style.top, 10)).toBeLessThan(window.innerHeight);
  });
});
