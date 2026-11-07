import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Node } from '../../lib/backend/types';
import { useLibrary } from '../../stores/library';
import { FileRow } from './FileRow';
import { ACTION_WIDTH, SETTLE_MS } from './swipe';

const node: Node = { id: 'Notes.md', kind: 'file', name: 'Notes.md', parent: '', modifiedMs: 0, createdMs: 0, size: 0 };

function renderRow(onClick = vi.fn()) {
  const trash = vi.fn(async () => undefined);
  useLibrary.setState({ trashNode: trash } as never);
  render(<FileRow rowId="r0" node={node} time="9:00" excerpt="" active={false} selected={false} cursor={false} dragIds={() => []} onClick={onClick} />);
  const row = screen.getByRole('option');
  Object.defineProperty(row, 'offsetWidth', { value: 300 });
  return { row, trash, onClick };
}

/** A two-finger swipe: wheel events, then the fingers stop. */
function swipe(row: HTMLElement, dx: number, dy = 0) {
  const target = row.parentElement!;
  for (let moved = 0; Math.abs(moved) < Math.abs(dx) || (dx === 0 && moved === 0); moved += Math.sign(dx || 1) * 10) {
    fireEvent.wheel(target, { deltaX: dx === 0 ? 0 : Math.sign(dx) * 10, deltaY: dy });
    if (dx === 0) break;
  }
  act(() => { vi.advanceTimersByTime(SETTLE_MS + 10); });
}

describe('swipe left on a file', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('a swipe opens the red Trash button; clicking it trashes the file', () => {
    const { row, trash } = renderRow();
    expect(screen.queryByRole('button', { name: /Move “Notes.md” to Trash/ })).toBeNull();
    swipe(row, 60);
    expect(row.style.transform).toBe(`translateX(-${ACTION_WIDTH}px)`);
    fireEvent.click(screen.getByRole('button', { name: 'Move “Notes.md” to Trash' }));
    expect(trash).toHaveBeenCalledWith('Notes.md');
  });

  test('far enough to trash, the button says so before the fingers let go', () => {
    const { row } = renderRow();
    for (let i = 0; i < 26; i++) fireEvent.wheel(row.parentElement!, { deltaX: 10, deltaY: 0 });
    expect(screen.getByRole('button', { name: /to Trash/ })).toHaveClass('lib-swipe__trash--armed');
    expect(screen.getByText('Release to Trash')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 10); });
  });

  test('a full swipe trashes it at once', () => {
    const { row, trash } = renderRow();
    swipe(row, 220);
    expect(trash).toHaveBeenCalledWith('Notes.md');
  });

  test('scrolling the list up and down never moves the row', () => {
    const { row, trash } = renderRow();
    fireEvent.wheel(row.parentElement!, { deltaX: 1, deltaY: 30 });
    fireEvent.wheel(row.parentElement!, { deltaX: 60, deltaY: 0 });
    act(() => { vi.advanceTimersByTime(SETTLE_MS + 10); });
    expect(row.style.transform).toBe('');
    expect(trash).not.toHaveBeenCalled();
  });

  test('clicking an open row closes it instead of opening the file', () => {
    const { row, onClick } = renderRow();
    swipe(row, 60);
    fireEvent.click(row);
    expect(onClick).not.toHaveBeenCalled();
    expect(row.style.transform).toBe('');
    fireEvent.click(row);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
