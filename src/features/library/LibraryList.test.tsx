import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { setupLibraryStores, teardownLibraryStores } from './testSetup';
import { useEditor } from '../../stores/editor';
import { useLibrary } from '../../stores/library';
import { useSettings } from '../../stores/settings';
import { useView } from '../../stores/view';
import { LibraryList } from './LibraryList';
import { requestRename } from '../palette/intents';

const rowNames = (): string[] =>
  screen.getAllByRole('option').map((row) => row.getAttribute('data-name') ?? '');

describe('LibraryList', () => {
  beforeEach(async () => {
    await setupLibraryStores();
    useSettings.setState({ sort: 'name' });
  });

  afterEach(teardownLibraryStores);

  test('lists folders first then files, both by name, at the root', () => {
    render(<LibraryList />);
    expect(rowNames()).toEqual([
      'Alice in Wonderland', 'Desktop', 'Documents', 'Research',
      'Content blocks.md', 'Typography is the interface.md', 'Welcome.md',
    ]);
  });

  test('folder rows show their item count and open on click', async () => {
    render(<LibraryList />);
    const alice = screen.getByRole('option', { name: /Alice in Wonderland/ });
    expect(alice).toHaveTextContent('4');
    fireEvent.click(alice);
    await vi.waitFor(() => expect(useLibrary.getState().cwd).toBe('Alice in Wonderland'));
  });

  test('file rows show the excerpt and mark the active document', async () => {
    act(() => useLibrary.getState().setCwd('Research'));
    render(<LibraryList />);
    const earth = screen.getByRole('option', { name: /Earth\.md/ });
    expect(earth).toHaveTextContent('The distance to the centre of the earth');
    fireEvent.click(earth);
    await vi.waitFor(() => expect(useEditor.getState().activeId).toBe('Research/Earth.md'));
    expect(screen.getByRole('option', { name: /Earth\.md/ })).toHaveClass('lib-row--active');
  });

  test('the filter narrows the rows and Escape clears it', () => {
    act(() => useLibrary.getState().setCwd('Alice in Wonderland'));
    render(<LibraryList />);
    const filter = screen.getByRole('textbox', { name: 'Filter' });
    fireEvent.change(filter, { target: { value: 'rabbit' } });
    expect(rowNames()).toEqual(['1.1 Down the rabbit hole.md', '1.2 The white rabbit.md', '1.3 Down down down.md']);
    fireEvent.change(filter, { target: { value: 'zzzz' } });
    expect(screen.getByText('No results for “zzzz”')).toBeInTheDocument();
    fireEvent.keyDown(filter, { key: 'Escape' });
    expect(useLibrary.getState().filter).toBe('');
  });

  test('ArrowDown moves the cursor and Enter opens the file', async () => {
    act(() => useLibrary.getState().setCwd('Research'));
    render(<LibraryList />);
    const list = screen.getByRole('listbox');
    list.focus();
    await act(async () => {
      fireEvent.keyDown(list, { key: 'Home' });
    });
    await act(async () => {
      fireEvent.keyDown(list, { key: 'ArrowDown' });
    });
    await act(async () => {
      fireEvent.keyDown(list, { key: 'Enter' });
    });
    expect(useEditor.getState().activeId).toBe('Research/Elements.csv');
  });

  test('Enter opens a folder and ArrowLeft returns to the parent', async () => {
    render(<LibraryList />);
    const list = screen.getByRole('listbox');
    await act(async () => {
      fireEvent.keyDown(list, { key: 'Home' });
    });
    await act(async () => {
      fireEvent.keyDown(list, { key: 'Enter' });
    });
    expect(useLibrary.getState().cwd).toBe('Alice in Wonderland');
    await act(async () => {
      fireEvent.keyDown(list, { key: 'ArrowLeft' });
    });
    expect(useLibrary.getState().cwd).toBe('');
  });

  test('type-ahead jumps to the first row whose name starts with the typed letters', async () => {
    render(<LibraryList />);
    const list = screen.getByRole('listbox');
    await act(async () => {
      fireEvent.keyDown(list, { key: 'w' });
    });
    expect(useEditor.getState().activeId).toBe('Welcome.md');
  });

  test('double-clicking a folder shows a rename field and Enter renames it', async () => {
    render(<LibraryList />);
    fireEvent.doubleClick(screen.getByRole('option', { name: /Research/ }));
    const field = screen.getByRole('textbox', { name: 'Rename folder' });
    fireEvent.change(field, { target: { value: 'Science' } });
    await act(async () => {
      fireEvent.keyDown(field, { key: 'Enter' });
    });
    await vi.waitFor(() => {
      expect(useLibrary.getState().nodes.some((n) => n.id === 'Science' && n.kind === 'folder')).toBe(true);
    });
    expect(screen.queryByRole('textbox', { name: 'Rename folder' })).not.toBeInTheDocument();
  });

  test('Escape cancels a rename', () => {
    render(<LibraryList />);
    fireEvent.doubleClick(screen.getByRole('option', { name: /Research/ }));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Rename folder' }), { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'Rename folder' })).not.toBeInTheDocument();
    expect(useLibrary.getState().nodes.some((n) => n.id === 'Research')).toBe(true);
  });

  test('⌘-click multi-selects and the bulk bar offers Trash, Favourite and Clear', () => {
    act(() => useLibrary.getState().setCwd('Research'));
    render(<LibraryList />);
    fireEvent.click(screen.getByRole('option', { name: /Earth\.md/ }));
    fireEvent.click(screen.getByRole('option', { name: /^Elements\.csv/ }), { metaKey: true });
    expect(useLibrary.getState().selection).toEqual(['Research/Earth.md', 'Research/Elements.csv']);
    const bar = screen.getByRole('toolbar', { name: 'Selection' });
    expect(bar).toHaveTextContent('2 selected');
    fireEvent.click(within(bar).getByRole('button', { name: 'Favorite' }));
    expect(useLibrary.getState().favorites).toEqual(['Research/Earth.md', 'Research/Elements.csv']);
    expect(useLibrary.getState().selection).toEqual([]);
  });

  test('⇧-click selects a range and ⌘A selects every file', () => {
    act(() => useLibrary.getState().setCwd('Alice in Wonderland'));
    render(<LibraryList />);
    fireEvent.click(screen.getByRole('option', { name: /1\.1 Down/ }));
    fireEvent.click(screen.getByRole('option', { name: /1\.3 Down/ }), { shiftKey: true });
    expect(useLibrary.getState().selection).toHaveLength(3);
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'a', metaKey: true });
    expect(useLibrary.getState().selection).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(useLibrary.getState().selection).toEqual([]);
  });

  test('trash rows show where they came from and Put Back restores', async () => {
    await act(async () => {
      await useLibrary.getState().trashNode('Research/Earth.md');
      useLibrary.getState().setCwd('trash');
    });
    render(<LibraryList />);
    const row = screen.getByRole('option', { name: /Earth\.md/ });
    expect(row).toHaveTextContent('from mock › Research');
    await act(async () => {
      fireEvent.click(within(row).getByRole('button', { name: 'Put Back' }));
    });
    await vi.waitFor(() => expect(useLibrary.getState().trash).toHaveLength(0));
    expect(screen.getByText('Trash is empty')).toBeInTheDocument();
    expect(screen.getByText(/Deleted documents stay here/)).toBeInTheDocument();
  });

  test('shows the empty-state copy for folders and tags', async () => {
    act(() => useLibrary.getState().setCwd('tag:nothing'));
    render(<LibraryList />);
    expect(screen.getByText('No files with this tag')).toBeInTheDocument();
    await act(async () => {
      useLibrary.getState().setCwd('');
      await useLibrary.getState().newFolder();
      useLibrary.getState().setCwd('New Folder');
    });
    expect(screen.getByText('This folder is empty')).toBeInTheDocument();
    expect(screen.getByText(/⌘N/)).toBeInTheDocument();
  });

  test('⌘⌫ trashes the cursor row', async () => {
    act(() => useLibrary.getState().setCwd('Desktop'));
    render(<LibraryList />);
    const list = screen.getByRole('listbox');
    await act(async () => {
      fireEvent.keyDown(list, { key: 'Home' });
    });
    await act(async () => {
      fireEvent.keyDown(list, { key: 'Backspace', metaKey: true });
    });
    await vi.waitFor(() => expect(useLibrary.getState().trash).toHaveLength(1));
    expect(screen.getByText('This folder is empty')).toBeInTheDocument();
  });

  test('right-clicking a file row opens the file context menu', () => {
    render(<LibraryList />);
    fireEvent.contextMenu(screen.getByRole('option', { name: /Welcome\.md/ }), { clientX: 5, clientY: 6 });
    expect(useView.getState().ctx).toEqual({ kind: 'file', id: 'Welcome.md', x: 5, y: 6 });
  });

  test('focusing the list sets listFocus in the view store', () => {
    render(<LibraryList />);
    const list = screen.getByRole('listbox');
    fireEvent.focus(list);
    expect(useView.getState().listFocus).toBe(true);
    fireEvent.blur(list);
    expect(useView.getState().listFocus).toBe(false);
  });

  test('starts an inline folder rename when the command layer requests it', () => {
    render(<LibraryList />);
    act(() => requestRename('Research'));
    expect(screen.getByDisplayValue('Research')).toBeInTheDocument();
  });
});
