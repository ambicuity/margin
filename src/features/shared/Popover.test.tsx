import { fireEvent, render, screen } from '@testing-library/react';
import { Popover } from './Popover';
import { MenuItem } from './MenuItem';

function renderPopover(onClose = vi.fn()) {
  render(
    <div>
      <button type="button">Outside</button>
      <Popover role="menu" label="Sort" onClose={onClose}>
        <MenuItem label="Date Modified" checked onSelect={vi.fn()} />
        <MenuItem label="Name" onSelect={vi.fn()} />
      </Popover>
    </div>,
  );
  return onClose;
}

describe('Popover', () => {
  test('renders a labelled menu with its items', () => {
    renderPopover();
    expect(screen.getByRole('menu', { name: 'Sort' })).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
  });

  test('moves focus into the panel on mount', () => {
    renderPopover();
    expect(screen.getByRole('menuitem', { name: 'Date Modified' })).toHaveFocus();
  });

  test('closes on Escape', () => {
    const onClose = renderPopover();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('closes on a mousedown outside and stays open on one inside', () => {
    const onClose = renderPopover();
    fireEvent.mouseDown(screen.getByRole('menuitem', { name: 'Name' }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Outside' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('traps focus: Tab from the last item wraps to the first', () => {
    renderPopover();
    const last = screen.getByRole('menuitem', { name: 'Name' });
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(screen.getByRole('menuitem', { name: 'Date Modified' })).toHaveFocus();
  });

  test('ArrowDown moves between menu items', () => {
    renderPopover();
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Date Modified' }), { key: 'ArrowDown' });
    expect(screen.getByRole('menuitem', { name: 'Name' })).toHaveFocus();
  });

  test('a disabled MenuItem does not fire onSelect', () => {
    const onSelect = vi.fn();
    render(
      <Popover role="menu" label="Edit" onClose={vi.fn()}>
        <MenuItem label="Delete" danger disabled onSelect={onSelect} />
      </Popover>,
    );
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    expect(onSelect).not.toHaveBeenCalled();
  });

  test('an anchored popover renders at the top of the page, outside its parent', () => {
    render(
      <div data-testid="parent">
        <Popover label="Anchored" onClose={() => {}} anchor={{ top: 10, left: 20, bottom: 30, right: 60 }}>
          <button type="button">Item</button>
        </Popover>
      </div>,
    );
    const panel = screen.getByRole('menu', { name: 'Anchored' });
    expect(screen.getByTestId('parent').contains(panel)).toBe(false);
    expect(panel.parentElement).toBe(document.body);
    expect(panel).toHaveStyle({ top: '36px', left: '20px' });
  });
});
