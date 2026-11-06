import { act, renderHook } from '@testing-library/react';
import type { DragEvent } from 'react';
import { fakeDataTransfer } from '../features/library/testSetup';
import { parseDragIds, useDragSource, useDropTarget } from './useDragMove';

function dragEvent(payload = ''): DragEvent<HTMLElement> {
  return {
    dataTransfer: fakeDataTransfer(payload),
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
  } as unknown as DragEvent<HTMLElement>;
}

describe('useDragSource', () => {
  test('writes the ids to text/plain and allows move', () => {
    const { result } = renderHook(() => useDragSource(() => ['a.md', 'b/c.md']));
    const e = dragEvent();
    result.current.onDragStart(e);
    expect(result.current.draggable).toBe(true);
    expect(e.dataTransfer.getData('text/plain')).toBe('a.md,b/c.md');
    expect(e.dataTransfer.effectAllowed).toBe('move');
  });
});

describe('useDropTarget', () => {
  test('tracks hover and hands the parsed ids to onDrop', () => {
    const onDrop = vi.fn();
    const { result } = renderHook(() => useDropTarget(onDrop));
    const over = dragEvent('x.md');
    act(() => result.current.onDragOver(over));
    expect(over.preventDefault).toHaveBeenCalled();
    expect(result.current.isOver).toBe(true);
    act(() => result.current.onDragLeave(dragEvent()));
    expect(result.current.isOver).toBe(false);
    act(() => result.current.onDrop(dragEvent('x.md, y.md')));
    expect(onDrop).toHaveBeenCalledWith(['x.md', 'y.md']);
    expect(result.current.isOver).toBe(false);
  });

  test('ignores a drop with no ids', () => {
    const onDrop = vi.fn();
    const { result } = renderHook(() => useDropTarget(onDrop));
    act(() => result.current.onDrop(dragEvent('')));
    expect(onDrop).not.toHaveBeenCalled();
  });
});

describe('parseDragIds', () => {
  test('splits on commas and drops blanks', () => {
    expect(parseDragIds(' a ,,b ')).toEqual(['a', 'b']);
    expect(parseDragIds('')).toEqual([]);
  });
});
