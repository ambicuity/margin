import { fireEvent, render, screen } from '@testing-library/react';
import { AppShell, settlePanelWidth, type AppShellProps } from './AppShell';

function renderShell(overrides: Partial<AppShellProps> = {}) {
  const props: AppShellProps = {
    sidebar: <div>Sidebar content</div>,
    list: <div>List content</div>,
    main: <div>Main content</div>,
    sidebarOpen: true,
    listOpen: true,
    sideW: 220,
    listW: 300,
    onResizeSide: vi.fn(),
    onResizeList: vi.fn(),
    ...overrides,
  };
  return { ...render(<AppShell {...props} />), props };
}

describe('AppShell', () => {
  test('renders the sidebar, list, and main regions', () => {
    renderShell();

    expect(screen.getByTestId('sidebar')).toHaveTextContent('Sidebar content');
    expect(screen.getByTestId('list')).toHaveTextContent('List content');
    expect(screen.getByTestId('main')).toHaveTextContent('Main content');
  });

  test('uses semantic landmarks for each region', () => {
    renderShell();

    expect(screen.getByTestId('sidebar').tagName).toBe('ASIDE');
    expect(screen.getByRole('region', { name: 'Library' })).toBe(screen.getByTestId('list'));
    expect(screen.getByRole('main')).toBe(screen.getByTestId('main'));
  });

  test('applies the given widths to the sidebar and list', () => {
    renderShell({ sideW: 250, listW: 320 });

    expect(screen.getByTestId('sidebar')).toHaveStyle({ width: '250px' });
    expect(screen.getByTestId('list')).toHaveStyle({ width: '320px' });
  });

  test('hides the sidebar when sidebarOpen is false', () => {
    renderShell({ sidebarOpen: false });

    expect(screen.queryByTestId('sidebar')).not.toBeInTheDocument();
    expect(screen.getByTestId('list')).toBeInTheDocument();
    expect(screen.getByTestId('main')).toBeInTheDocument();
  });

  test('hides the list when listOpen is false', () => {
    renderShell({ listOpen: false });

    expect(screen.queryByTestId('list')).not.toBeInTheDocument();
    expect(screen.getByTestId('sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('main')).toBeInTheDocument();
  });

  test('renders one vertical separator per open panel', () => {
    renderShell();

    const separators = screen.getAllByRole('separator');
    expect(separators).toHaveLength(2);
    separators.forEach((s) => expect(s).toHaveAttribute('aria-orientation', 'vertical'));
  });

  test('dragging the sidebar divider 500px right clamps the width to 340', () => {
    const { props } = renderShell({ sideW: 220 });
    const [sideDivider] = screen.getAllByRole('separator');

    fireEvent.mouseDown(sideDivider, { clientX: 100 });
    fireEvent.mouseMove(window, { clientX: 600 });
    fireEvent.mouseUp(window);

    expect(props.onResizeSide).toHaveBeenLastCalledWith(340);
    expect(props.onResizeList).not.toHaveBeenCalled();
  });

  test('dragging the sidebar divider far left clamps the width to 180', () => {
    const { props } = renderShell({ sideW: 220 });
    const [sideDivider] = screen.getAllByRole('separator');

    fireEvent.mouseDown(sideDivider, { clientX: 300 });
    fireEvent.mouseMove(window, { clientX: 0 });
    fireEvent.mouseUp(window);

    expect(props.onResizeSide).toHaveBeenLastCalledWith(180);
  });

  test('dragging the list divider reports the moved width within 240-480', () => {
    const { props } = renderShell({ listW: 300 });
    const [, listDivider] = screen.getAllByRole('separator');

    fireEvent.mouseDown(listDivider, { clientX: 100 });
    fireEvent.mouseMove(window, { clientX: 150 });
    expect(props.onResizeList).toHaveBeenLastCalledWith(350);

    fireEvent.mouseMove(window, { clientX: 1000 });
    expect(props.onResizeList).toHaveBeenLastCalledWith(480);
    fireEvent.mouseUp(window);
  });

  test('stops listening to mouse moves after mouseup', () => {
    const { props } = renderShell({ sideW: 220 });
    const [sideDivider] = screen.getAllByRole('separator');

    fireEvent.mouseDown(sideDivider, { clientX: 100 });
    fireEvent.mouseUp(window);
    fireEvent.mouseMove(window, { clientX: 150 });

    expect(props.onResizeSide).not.toHaveBeenCalled();
  });

  test('marks which panel sits under the window buttons', () => {
    const leftmost = (open: Partial<AppShellProps>) => {
      const { container, unmount } = renderShell(open);
      const value = container.querySelector('.shell')?.getAttribute('data-leftmost');
      unmount();
      return value;
    };
    expect(leftmost({})).toBe('sidebar');
    expect(leftmost({ sidebarOpen: false })).toBe('list');
    expect(leftmost({ sidebarOpen: false, listOpen: false })).toBe('main');
  });

  test('the default width is a gentle detent', () => {
    expect(settlePanelWidth('side', 224)).toEqual({ width: 220, isDetent: true });
    expect(settlePanelWidth('side', 230)).toEqual({ width: 230, isDetent: false });
    expect(settlePanelWidth('list', 297)).toEqual({ width: 300, isDetent: true });
    expect(settlePanelWidth('side', 9999)).toEqual({ width: 340, isDetent: false });
  });

  test('dragging into the detent reports it once, not on every move inside it', () => {
    const onDetent = vi.fn();
    renderShell({ sideW: 260, onDetent });
    const [sideDivider] = screen.getAllByRole('separator');
    fireEvent.mouseDown(sideDivider!, { clientX: 260 });
    fireEvent.mouseMove(window, { clientX: 240 });
    expect(onDetent).not.toHaveBeenCalled();
    fireEvent.mouseMove(window, { clientX: 223 });
    fireEvent.mouseMove(window, { clientX: 219 });
    expect(onDetent).toHaveBeenCalledTimes(1);
    fireEvent.mouseMove(window, { clientX: 240 });
    fireEvent.mouseMove(window, { clientX: 221 });
    expect(onDetent).toHaveBeenCalledTimes(2);
    fireEvent.mouseUp(window);
  });
});
