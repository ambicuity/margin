import { act, renderHook } from '@testing-library/react';
import type { DragEvent } from 'react';
import { useFileDrop } from './useFileDrop';

function fileEvent(files: File[], types: string[]): DragEvent<HTMLElement> {
  return {
    dataTransfer: { types, files, dropEffect: 'none' },
    preventDefault: vi.fn(),
  } as unknown as DragEvent<HTMLElement>;
}

describe('useFileDrop', () => {
  test('accepts OS files and ignores id drags', () => {
    const onFiles = vi.fn();
    const { result } = renderHook(() => useFileDrop(onFiles));
    const file = new File(['x'], 'a.md');
    const e = fileEvent([file], ['Files']);
    act(() => result.current.onDragOver(e));
    expect(result.current.isOver).toBe(true);
    act(() => result.current.onDrop(e));
    expect(onFiles).toHaveBeenCalledWith([file]);
    expect(result.current.isOver).toBe(false);

    const ids = fileEvent([], ['text/plain']);
    act(() => result.current.onDrop(ids));
    expect(ids.preventDefault).not.toHaveBeenCalled();
    expect(onFiles).toHaveBeenCalledTimes(1);
  });
});
