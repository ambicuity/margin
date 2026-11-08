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
