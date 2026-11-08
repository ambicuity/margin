// iOS navigation bars: once a screen's large title has scrolled away, the bar
// shows the title in small type instead (and the scroll edge effect begins).
import { useCallback, useState, type UIEvent } from 'react';

/** How far the content scrolls before the large title counts as gone (its height, roughly). */
export const LARGE_TITLE_SCROLL_PX = 36;

export interface Scrolled {
  scrolled: boolean;
  onScroll(e: UIEvent<HTMLElement>): void;
}

/** Whether the scroll container passed to `onScroll` has scrolled its large title away. */
export function useScrolled(threshold = LARGE_TITLE_SCROLL_PX): Scrolled {
  const [scrolled, setScrolled] = useState(false);
  const onScroll = useCallback((e: UIEvent<HTMLElement>): void => {
    const past = e.currentTarget.scrollTop > threshold;
    setScrolled((was) => (was === past ? was : past));
  }, [threshold]);
  return { scrolled, onScroll };
}
