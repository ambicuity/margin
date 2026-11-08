import { fireEvent, render, screen } from '@testing-library/react';
import { fitShift, Popover } from './Popover';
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

  describe('anchored placement', () => {
    const PANEL_HEIGHT = 200;
    let spy: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const h = this.classList.contains('popover') ? PANEL_HEIGHT : 0;
        return { top: 0, left: 0, right: 0, bottom: h, width: 0, height: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
      });
    });
    afterEach(() => spy.mockRestore());

    const open = (top: number) =>
      render(
        <Popover label="Template" onClose={vi.fn()} anchor={{ top, bottom: top + 30, left: 10, right: 110 }}>
          <MenuItem label="Sans" onSelect={vi.fn()} />
        </Popover>,
      );

    test('hangs below its control when there is room', () => {
      open(100);
      const menu = screen.getByRole('menu');
      expect(menu.style.top).toBe('136px');
      expect(menu.style.bottom).toBe('');
    });

    test('opens above a control near the bottom of the window instead of being cut off', () => {
      const top = window.innerHeight - 40;
      open(top);
      const menu = screen.getByRole('menu');
      expect(menu.style.top).toBe('');
      expect(menu.style.bottom).toBe(`${window.innerHeight - top + 6}px`);
    });
  });
});


describe('anchored panels stay on screen', () => {
  it('a menu that would start off the left edge slides right', () => {
    // A 200 px menu right-aligned to a button 120 px from the left of a 402 px phone.
    expect(fitShift(120 - 200, 200, 402)).toBe(88);
  });

  it('one that would run off the right edge slides left; one that fits stays', () => {
    expect(fitShift(300, 200, 402)).toBe(-106);
    expect(fitShift(40, 200, 402)).toBe(0);
  });

  it('wider than the window: pinned to the left margin', () => {
    expect(fitShift(-50, 500, 402)).toBe(58);
  });

  it('the panel is moved by that much', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 402 });
    const original = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function () {
      return { width: 200, height: 120, top: 0, left: 0, right: 200, bottom: 120, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    };
    try {
      render(
        <Popover label="Export as" onClose={() => undefined} align="right" anchor={{ top: 700, bottom: 740, left: 80, right: 120 }}>
          <button type="button">HTML</button>
        </Popover>,
      );
      expect(screen.getByRole('menu', { name: 'Export as' }).style.translate).toBe('88px 0');
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original;
    }
  });
});

describe('menu items on a phone', () => {
  it('show no keyboard shortcut where there is no keyboard', async () => {
    const { setPlatformForTests } = await import('../../platform');
    setPlatformForTests('ios');
    try {
      render(<MenuItem label="PDF" kbd="⌘P" />);
      expect(screen.getByRole('menuitem', { name: 'PDF' }).textContent).not.toContain('⌘P');
    } finally {
      setPlatformForTests(null);
    }
    render(<MenuItem label="HTML" kbd="⌘H" />);
    expect(screen.getByRole('menuitem', { name: 'HTML' }).textContent).toContain('⌘H');
  });
});
