import { fireEvent, render, screen } from '@testing-library/react';
import { setupLibraryStores, teardownLibraryStores } from './testSetup';
import { useLibrary } from '../../stores/library';
import { LibraryList } from './LibraryList';

describe('saving the filter as a Smart Folder', () => {
  beforeEach(async () => {
    await setupLibraryStores();
  });
  afterEach(teardownLibraryStores);

  test('the save button appears only while there is a search', () => {
    render(<LibraryList />);
    expect(screen.queryByRole('button', { name: 'Save as Smart Folder' })).toBeNull();
    fireEvent.change(screen.getByRole('textbox', { name: 'Filter' }), { target: { value: 'margin -#draft' } });
    expect(screen.getByRole('button', { name: 'Save as Smart Folder' })).toBeInTheDocument();
  });

  test('saving names it after the search by default; Return confirms', () => {
    render(<LibraryList />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Filter' }), { target: { value: 'margin' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save as Smart Folder' }));
    const name = screen.getByRole('textbox', { name: 'Smart Folder name' });
    expect(name).toHaveValue('margin');
    fireEvent.change(name, { target: { value: 'About Margin' } });
    fireEvent.keyDown(name, { key: 'Enter' });
    expect(useLibrary.getState().smartFolders).toEqual([{ name: 'About Margin', query: 'margin' }]);
    expect(useLibrary.getState().cwd).toBe('smart:About Margin');
    expect(useLibrary.getState().filter).toBe('');
  });

  test('Escape cancels without saving', () => {
    render(<LibraryList />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Filter' }), { target: { value: 'margin' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save as Smart Folder' }));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Smart Folder name' }), { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'Smart Folder name' })).toBeNull();
    expect(useLibrary.getState().smartFolders).toEqual([]);
    expect(useLibrary.getState().filter).toBe('margin');
  });

  test('no save button in the Trash', () => {
    useLibrary.getState().setCwd('trash');
    render(<LibraryList />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Filter' }), { target: { value: 'x' } });
    expect(screen.queryByRole('button', { name: 'Save as Smart Folder' })).toBeNull();
  });
});
