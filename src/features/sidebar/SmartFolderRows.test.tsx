import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { getBackend } from '../../lib/backend';
import { setupLibraryStores, teardownLibraryStores } from '../library/testSetup';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { contextItems } from '../menus/contextItems';
import { Sidebar } from './Sidebar';

describe('saved Smart Folders in the sidebar', () => {
  beforeEach(async () => {
    await setupLibraryStores();
  });
  afterEach(teardownLibraryStores);

  test('a saved search appears under Smart Folders and opens its list', async () => {
    render(<Sidebar />);
    act(() => void useLibrary.getState().saveSmartFolder('Open tasks', '[ ]'));
    const group = screen.getByRole('group', { name: 'Smart Folders' });
    const row = within(group).getByRole('button', { name: 'Open tasks' });
    expect(useLibrary.getState().cwd).toBe('smart:Open tasks');
    expect(row).toHaveAttribute('aria-current', 'true');
    fireEvent.click(within(group).getByRole('button', { name: 'Recents' }));
    fireEvent.click(row);
    expect(useLibrary.getState().cwd).toBe('smart:Open tasks');
  });

  test('it is saved with the library and survives a reload', async () => {
    act(() => void useLibrary.getState().saveSmartFolder('Drafts', '#draft'));
    await act(async () => { await Promise.resolve(); });
    expect((await getBackend().readMeta()).smartFolders).toEqual([{ name: 'Drafts', query: '#draft' }]);
    useLibrary.setState({ smartFolders: [] });
    await act(() => useLibrary.getState().load());
    expect(useLibrary.getState().smartFolders).toEqual([{ name: 'Drafts', query: '#draft' }]);
    expect(useLibrary.getState().cwd).toBe('smart:Drafts');
  });

  test('right-click offers Remove Smart Folder, which keeps the documents', () => {
    render(<Sidebar />);
    act(() => void useLibrary.getState().saveSmartFolder('Drafts', '#draft'));
    const files = useLibrary.getState().nodes.length;
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Drafts' }));
    const ctx = useView.getState().ctx!;
    expect(ctx.kind).toBe('smart');
    const remove = contextItems(ctx).find((e) => 'label' in e && e.label === 'Remove Smart Folder');
    act(() => void (remove as { run(): void }).run());
    expect(screen.queryByRole('button', { name: 'Drafts' })).toBeNull();
    expect(useLibrary.getState().cwd).toBe('');
    expect(useLibrary.getState().nodes).toHaveLength(files);
  });
});
