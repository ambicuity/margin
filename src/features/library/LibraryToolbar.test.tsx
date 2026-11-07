import { act, fireEvent, render, screen } from '@testing-library/react';
import { setupLibraryStores, teardownLibraryStores } from './testSetup';
import { useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { LibraryToolbar } from './LibraryToolbar';
import { setConfirmForTests } from '../../lib/confirm';

describe('LibraryToolbar', () => {
  beforeEach(async () => {
    await setupLibraryStores();
  });

  afterEach(teardownLibraryStores);

  test('shows the root name as the title and disables back at the root', () => {
    render(<LibraryToolbar />);
    expect(screen.getByRole('heading', { name: 'mock' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enclosing folder' })).toBeDisabled();
  });

  test('titles smart folders and tags', () => {
    const { rerender } = render(<LibraryToolbar />);
    act(() => useLibrary.getState().setCwd('recents'));
    rerender(<LibraryToolbar />);
    expect(screen.getByRole('heading', { name: 'Recents' })).toBeInTheDocument();
    act(() => useLibrary.getState().setCwd('tag:alice'));
    expect(screen.getByRole('heading', { name: '#alice' })).toBeInTheDocument();
    act(() => useLibrary.getState().setCwd('trash'));
    expect(screen.getByRole('heading', { name: 'Trash' })).toBeInTheDocument();
  });

  test('back goes to the parent folder', () => {
    act(() => useLibrary.getState().setCwd('Documents/Drafts'));
    render(<LibraryToolbar />);
    const back = screen.getByRole('button', { name: 'Enclosing folder' });
    expect(back).toBeEnabled();
    fireEvent.click(back);
    expect(useLibrary.getState().cwd).toBe('Documents');
  });

  test('the sort pill opens a popover that sets the sort key', () => {
    render(<LibraryToolbar />);
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Date Modified' }));
    expect(useView.getState().pop).toBe('sort');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Name' }));
    expect(useSettings.getState().sort).toBe('name');
    expect(useView.getState().pop).toBeNull();
    expect(screen.getByRole('button', { name: 'Sort by Name' })).toBeInTheDocument();
  });

  test('the new menu offers a document and a folder', async () => {
    render(<LibraryToolbar />);
    fireEvent.click(screen.getByRole('button', { name: 'New…' }));
    expect(useView.getState().pop).toBe('new');
    expect(screen.getByRole('menuitem', { name: /New Document/ })).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: /New Folder/ }));
    });
    await vi.waitFor(() => {
      expect(useLibrary.getState().nodes.some((n) => n.id === 'New Folder')).toBe(true);
    });
    expect(useView.getState().pop).toBeNull();
  });

  test('Empty Trash appears only in a non-empty trash view, and asks first', async () => {
    const asked: string[] = [];
    setConfirmForTests(async (q) => { asked.push(q.message); return true; });
    render(<LibraryToolbar />);
    expect(screen.queryByRole('button', { name: 'Empty Trash' })).not.toBeInTheDocument();
    await act(async () => {
      await useLibrary.getState().trashNode('Desktop/Ideas.txt');
      useLibrary.getState().setCwd('trash');
    });
    const empty = screen.getByRole('button', { name: 'Empty Trash' });
    await act(async () => {
      fireEvent.click(empty);
    });
    await vi.waitFor(() => expect(useLibrary.getState().trash).toHaveLength(0));
    expect(asked).toEqual(['Permanently delete 1 item in the Trash?']);
    expect(screen.queryByRole('button', { name: 'Empty Trash' })).not.toBeInTheDocument();
    setConfirmForTests(null);
  });

  test('Empty Trash answered Cancel deletes nothing', async () => {
    setConfirmForTests(async () => false);
    render(<LibraryToolbar />);
    await act(async () => {
      await useLibrary.getState().trashNode('Desktop/Ideas.txt');
      useLibrary.getState().setCwd('trash');
    });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Empty Trash' })); });
    expect(useLibrary.getState().trash).toHaveLength(1);
    setConfirmForTests(null);
  });

  test('hides the sort pill in Trash and Recents, whose order is fixed', () => {
    render(<LibraryToolbar />);
    expect(screen.getByRole('button', { name: /^Sort by/ })).toBeInTheDocument();
    for (const cwd of ['trash', 'recents']) {
      act(() => useLibrary.getState().setCwd(cwd));
      expect(screen.queryByRole('button', { name: /^Sort by/ })).toBeNull();
    }
  });
});
