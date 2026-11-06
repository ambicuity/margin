import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { fakeDataTransfer, setupLibraryStores, teardownLibraryStores } from '../library/testSetup';
import { useLibrary } from '../../stores/library';
import { useView } from '../../stores/view';
import { Sidebar } from './Sidebar';

const WELCOME = 'Welcome.md';
const EARTH = 'Research/Earth.md';

describe('Sidebar', () => {
  beforeEach(async () => {
    await setupLibraryStores();
  });

  afterEach(teardownLibraryStores);

  test('lists the root and conventional folders as locations', () => {
    render(<Sidebar />);
    const locations = screen.getByRole('group', { name: 'Locations' });
    expect(within(locations).getByRole('button', { name: 'mock' })).toBeInTheDocument();
    expect(within(locations).getByRole('button', { name: 'Documents' })).toBeInTheDocument();
    expect(within(locations).getByRole('button', { name: 'Desktop' })).toBeInTheDocument();
  });

  test('clicking a location sets cwd', () => {
    render(<Sidebar />);
    fireEvent.click(screen.getByRole('button', { name: 'Documents' }));
    expect(useLibrary.getState().cwd).toBe('Documents');
  });

  test('lists Recents and Trash under Smart Folders', () => {
    render(<Sidebar />);
    expect(screen.getByRole('button', { name: 'Recents' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trash' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recents' }));
    expect(useLibrary.getState().cwd).toBe('recents');
    fireEvent.click(screen.getByRole('button', { name: 'Trash' }));
    expect(useLibrary.getState().cwd).toBe('trash');
  });

  test('lists hashtags with counts and clicking one filters by tag', () => {
    render(<Sidebar />);
    expect(screen.getByRole('button', { name: 'alice 4' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'draft 3' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'alice 4' }));
    expect(useLibrary.getState().cwd).toBe('tag:alice');
  });

  test('shows favourites and the empty hint when there are none', () => {
    render(<Sidebar />);
    expect(screen.getByText('Drag folders and files here for quick access')).toBeInTheDocument();
    act(() => useLibrary.getState().toggleFav(EARTH));
    const favorites = screen.getByRole('group', { name: 'Favorites' });
    expect(within(favorites).getByRole('button', { name: 'Earth.md' })).toBeInTheDocument();
  });

  test('dropping ids on Favorites adds the ones not yet favourite', () => {
    render(<Sidebar />);
    act(() => useLibrary.getState().toggleFav(WELCOME));
    fireEvent.drop(screen.getByRole('group', { name: 'Favorites' }), {
      dataTransfer: fakeDataTransfer(`${WELCOME},${EARTH}`),
    });
    expect(useLibrary.getState().favorites).toEqual([WELCOME, EARTH]);
  });

  test('dropping ids on the Trash row trashes them and the count appears', async () => {
    render(<Sidebar />);
    await act(async () => {
      fireEvent.drop(screen.getByRole('button', { name: 'Trash' }), { dataTransfer: fakeDataTransfer(EARTH) });
      await Promise.resolve();
    });
    await screen.findByRole('button', { name: 'Trash 1' });
    expect(useLibrary.getState().trash).toHaveLength(1);
  });

  test('dropping ids on a location moves them there', async () => {
    render(<Sidebar />);
    await act(async () => {
      fireEvent.drop(screen.getByRole('button', { name: 'Desktop' }), { dataTransfer: fakeDataTransfer(EARTH) });
      await Promise.resolve();
    });
    await vi.waitFor(() => {
      expect(useLibrary.getState().nodes.some((n) => n.id === 'Desktop/Earth.md')).toBe(true);
    });
  });

  test('the hide button toggles the sidebar and rows open the context menu', () => {
    render(<Sidebar />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide sidebar' }));
    expect(useView.getState().sidebar).toBe(false);
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Documents' }), { clientX: 12, clientY: 34 });
    expect(useView.getState().ctx).toEqual({ kind: 'location', id: 'Documents', x: 12, y: 34 });
  });
});
