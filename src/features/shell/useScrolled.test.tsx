import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LARGE_TITLE_SCROLL_PX, useScrolled } from './useScrolled';

function Probe() {
  const { scrolled, onScroll } = useScrolled();
  return <div data-testid="box" data-scrolled={scrolled || undefined} onScroll={onScroll} />;
}

describe('useScrolled', () => {
  it('reports the large title gone only once the content has scrolled past it', () => {
    render(<Probe />);
    const box = screen.getByTestId('box');
    expect(box).not.toHaveAttribute('data-scrolled');
    act(() => {
      box.scrollTop = LARGE_TITLE_SCROLL_PX - 1;
      fireEvent.scroll(box);
    });
    expect(box).not.toHaveAttribute('data-scrolled');
    act(() => {
      box.scrollTop = LARGE_TITLE_SCROLL_PX + 1;
      fireEvent.scroll(box);
    });
    expect(box).toHaveAttribute('data-scrolled');
    act(() => {
      box.scrollTop = 0;
      fireEvent.scroll(box);
    });
    expect(box).not.toHaveAttribute('data-scrolled');
  });
});

describe('useScrolledWithin', () => {
  it('follows whichever child scrolls (the editor or the preview)', async () => {
    const { useScrolledWithin } = await import('./useScrolled');
    function Pane() {
      const { scrolled, onScrollCapture } = useScrolledWithin();
      return (
        <div data-testid="pane" data-scrolled={scrolled || undefined} onScrollCapture={onScrollCapture}>
          <div data-testid="inner" />
        </div>
      );
    }
    render(<Pane />);
    const inner = screen.getByTestId('inner');
    act(() => {
      inner.scrollTop = 40;
      fireEvent.scroll(inner);
    });
    expect(screen.getByTestId('pane')).toHaveAttribute('data-scrolled');
    act(() => {
      inner.scrollTop = 0;
      fireEvent.scroll(inner);
    });
    expect(screen.getByTestId('pane')).not.toHaveAttribute('data-scrolled');
  });
});
