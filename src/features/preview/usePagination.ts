// A4 pagination for the PDF preview, ported from the prototype: render every
// block on one page, measure block tops, then cut where a page would overflow.

import { useLayoutEffect, useState, type RefObject } from 'react';

/** Page height / width for A4. */
export const A4_RATIO = 1.4142;
/** Slack the prototype subtracts so the last line never touches the margin. */
const PAGE_SAFETY_PX = 18;

/** Indices of the blocks that start a new page (prototype loop, verbatim rule). */
export function computePageBreaks(tops: number[], end: number, pageHeight: number): number[] {
  const breaks: number[] = [];
  let start = 0;
  for (let i = 0; i < tops.length; i++) {
    const bottom = i + 1 < tops.length ? (tops[i + 1] as number) : end;
    const top = tops[i] as number;
    if (bottom - start > pageHeight && i > 0 && top > start) {
      breaks.push(i);
      start = top;
    }
  }
  return breaks;
}

/** Splits `blocks` into pages at `breaks`. */
export function pagesFrom<T>(blocks: T[], breaks: number[]): T[][] {
  const cuts = [0, ...breaks, blocks.length];
  return cuts.slice(0, -1).map((c, i) => blocks.slice(c, cuts[i + 1]));
}

function hash(text: string): number {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return h;
}

/** Changes whenever the measured layout could change. */
export function pageSignature(text: string, template: string, width: number): string {
  return [hash(text), template, Math.round(width)].join('|');
}

const px = (value: string): number => parseFloat(value) || 0;

function measure(desk: HTMLElement): number[] | null {
  const page = desk.querySelector<HTMLElement>('[data-pv-page]');
  const article = page?.querySelector<HTMLElement>('[data-pv-article]');
  if (!page || !article) return null;
  const cs = getComputedStyle(page);
  const height = page.clientWidth * A4_RATIO - px(cs.paddingTop) - px(cs.paddingBottom) - PAGE_SAFETY_PX;
  const base = article.getBoundingClientRect().top;
  const tops = Array.from(article.children).map((el) => el.getBoundingClientRect().top - base);
  return computePageBreaks(tops, article.scrollHeight, height);
}

/** Width of `ref`, kept current with a ResizeObserver where available. */
export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/**
 * Page breaks for the current signature, or null while the single
 * unpaginated measuring page is on screen.
 */
export function usePagination(deskRef: RefObject<HTMLElement | null>, signature: string, enabled: boolean): number[] | null {
  const [state, setState] = useState<{ signature: string; breaks: number[] } | null>(null);
  const current = enabled && state?.signature === signature ? state.breaks : null;
  useLayoutEffect(() => {
    if (!enabled || state?.signature === signature || !deskRef.current) return;
    const breaks = measure(deskRef.current);
    if (breaks) setState({ signature, breaks });
  });
  return current;
}
