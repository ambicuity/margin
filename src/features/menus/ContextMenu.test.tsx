import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ContextMenu, setContextItemsForTests } from './ContextMenu';
import { contextItems } from './contextItems';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { loadLibrary, resetStores } from '../../test/stores';
import { setBackendForTests } from '../../lib/backend';
import { setEditorHandle } from '../document/editorRef';
import { setConfirmForTests } from '../../lib/confirm';
import { editorItems } from './editorItems';
import type { CtxItem } from './menuTypes';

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

describe('submenus', () => {
  beforeEach(async () => {
    resetStores();
    await loadLibrary();
  });

  const ran: string[] = [];
  const entries = () => [
    { label: 'Plain', run: () => { ran.push('plain'); } },
    { label: 'AI', submenu: [
      { label: 'Rewrite', run: () => { ran.push('rewrite'); } },
      { label: 'Paraphrase', run: () => { ran.push('paraphrase'); } },
    ] },
  ];

  it('opens on hover and on →, runs an item, and ← or Esc goes back', async () => {
    setContextItemsForTests(entries);
    render(<ContextMenu />);
    act(() => useView.getState().openCtx({ kind: 'editor', id: null, x: 20, y: 30 }));
    const ai = screen.getByRole('menuitem', { name: 'AI' });
    expect(ai).toHaveAttribute('aria-haspopup', 'menu');
    expect(screen.queryByRole('menuitem', { name: 'Rewrite' })).toBeNull();

    fireEvent.mouseEnter(ai.parentElement!);
    expect(screen.getByRole('menuitem', { name: 'Rewrite' })).toBeInTheDocument();
    fireEvent.mouseLeave(ai.parentElement!);

    ai.focus();
    fireEvent.keyDown(ai, { key: 'ArrowRight' });
    expect(screen.getByRole('menuitem', { name: 'Rewrite' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Rewrite' }), { key: 'ArrowDown' });
    expect(screen.getByRole('menuitem', { name: 'Paraphrase' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Paraphrase' }), { key: 'ArrowLeft' });
    expect(screen.queryByRole('menuitem', { name: 'Rewrite' })).toBeNull();
    expect(ai).toHaveFocus();
    expect(useView.getState().ctx).not.toBeNull();

    fireEvent.keyDown(ai, { key: 'Enter' });
    await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: 'Paraphrase' })); });
    expect(ran).toEqual(['paraphrase']);
    expect(useView.getState().ctx).toBeNull();
    setContextItemsForTests(null);
  });

  it('↑↓ in the main menu skip the open submenu’s items', () => {
    setContextItemsForTests(entries);
    render(<ContextMenu />);
    act(() => useView.getState().openCtx({ kind: 'editor', id: null, x: 20, y: 30 }));
    const ai = screen.getByRole('menuitem', { name: 'AI' });
    fireEvent.mouseEnter(ai.parentElement!);
    ai.focus();
    fireEvent.keyDown(ai, { key: 'ArrowDown' });
    expect(screen.getByRole('menuitem', { name: 'Plain' })).toHaveFocus();
    setContextItemsForTests(null);
  });
});

describe('the editor’s AI submenu', () => {
  afterEach(() => setEditorHandle(null));

  it('offers the writing actions for the selection, and is greyed out without one', () => {
    setEditorHandle({ view: null, focus: () => undefined, getSelection: () => 'Some words', placeCaret: () => undefined } as never);
    const ai = editorItems().find((e) => !('sep' in e) && e.label === 'AI') as CtxItem;
    expect(ai.disabled).toBeFalsy();
    expect(ai.submenu!.filter((e) => !('sep' in e)).map((e) => (e as CtxItem).label)).toEqual([
      'Rewrite', 'Improve Clarity', 'Make Concise', 'Make Formal', 'Paraphrase',
      'Proofread', 'Simplify',
      'Friendly', 'Professional', 'Confident', 'Casual',
      'Assistant…',
    ]);
    setEditorHandle({ view: null, focus: () => undefined, getSelection: () => '', placeCaret: () => undefined } as never);
    expect((editorItems().find((e) => !('sep' in e) && e.label === 'AI') as CtxItem).disabled).toBe(true);
  });
});

describe('pointer and focus', () => {
  beforeEach(async () => {
    resetStores();
    await loadLibrary();
  });

  it('the row under the pointer takes the focus, so only one row is highlighted', () => {
    render(<ContextMenu />);
    act(() => useView.getState().openCtx({ kind: 'file', id: 'Welcome.md', x: 20, y: 30 }));
    const rename = screen.getByRole('menuitem', { name: 'Rename…' });
    fireEvent.mouseOver(rename);
    expect(rename).toHaveFocus();
  });
});

describe('spelling and grammar in the editor menu', () => {
  afterEach(() => setEditorHandle(null));

  const labels = (entries: ReturnType<typeof editorItems>) => entries.map((e) => ('sep' in e ? '—' : (e as CtxItem).label));

  it('a misspelled word: macOS’s suggestions first, then Learn and Ignore', () => {
    setEditorHandle({ view: null, focus: () => undefined, getSelection: () => '', placeCaret: () => undefined } as never);
    const items = editorItems({ kind: 'spelling', from: 5, to: 13, word: 'sentance', language: 'en', suggestions: ['sentence', 'sentience'] });
    expect(labels(items).slice(0, 6)).toEqual(['sentence', 'sentience', '—', 'Learn Spelling', 'Ignore Spelling', '—']);
  });

  it('no suggestions says so; a grammar issue shows what is wrong and its corrections', () => {
    setEditorHandle({ view: null, focus: () => undefined, getSelection: () => '', placeCaret: () => undefined } as never);
    const none = editorItems({ kind: 'spelling', from: 0, to: 4, word: 'qzxv', language: 'en', suggestions: [] });
    expect((none[0] as CtxItem)).toMatchObject({ label: 'No Guesses Found', disabled: true });
    const grammar = editorItems({ kind: 'grammar', from: 4, to: 8, word: 'have', language: 'en', suggestions: ['has'], message: 'The verb doesn’t agree with “She”.' });
    expect(labels(grammar).slice(0, 3)).toEqual(['The verb doesn’t agree with “She”.', 'has', '—']);
    expect((grammar[0] as CtxItem).disabled).toBe(true);
  });
});

describe('Delete Immediately asks first', () => {
  beforeEach(async () => {
    resetStores();
    await loadLibrary();
  });
  afterEach(() => setConfirmForTests(null));

  it('Cancel keeps the item in the Trash; OK deletes it for good', async () => {
    await act(async () => { await useLibrary.getState().trashNode('Research/Earth.md'); });
    const tid = useLibrary.getState().trash[0]!.tid;
    const asked: string[] = [];
    setConfirmForTests(async (q) => { asked.push(q.message); return false; });
    const del = () => (contextItems({ kind: 'trash', id: tid, x: 0, y: 0 }).find((e) => !('sep' in e) && e.label === 'Delete Immediately') as CtxItem).run!();
    await act(async () => { await del(); });
    expect(useLibrary.getState().trash).toHaveLength(1);
    expect(asked).toEqual(['Delete “Earth.md” immediately?']);
    setConfirmForTests(async () => true);
    await act(async () => { await del(); });
    expect(useLibrary.getState().trash).toHaveLength(0);
  });
});

