import { describe, expect, it, vi } from 'vitest';
import { onWindowDragOver, onWindowDrop } from './useWindowFileDrop';

const files = { length: 1 } as FileList;
const drop = (types: string[], defaultPrevented = false) => ({
  dataTransfer: { types, files, dropEffect: 'none' as DataTransfer['dropEffect'] },
  defaultPrevented,
  preventDefault: vi.fn(),
});

describe('window file drops', () => {
  it('a file dropped outside the text is imported, never opened in place of the app', () => {
    const e = drop(['Files']);
    const importFiles = vi.fn();
    onWindowDrop(e, importFiles);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(importFiles).toHaveBeenCalledWith(files);
  });

  it('a drop the editor already imported is not imported twice', () => {
    const e = drop(['Files'], true);
    const importFiles = vi.fn();
    onWindowDrop(e, importFiles);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(importFiles).not.toHaveBeenCalled();
  });

  it('dragging library rows (no files) is left alone', () => {
    const e = drop(['application/x-margin-ids']);
    onWindowDrop(e, vi.fn());
    onWindowDragOver(e);
    expect(e.preventDefault).not.toHaveBeenCalled();
  });

  it('dragging files over the window allows the drop as a copy', () => {
    const e = drop(['Files']);
    onWindowDragOver(e);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(e.dataTransfer.dropEffect).toBe('copy');
  });
});
