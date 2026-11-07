// On paper nothing scrolls: a table wider than the text is scaled down to fit
// (through the --fit variable its CSS zooms by), never below a readable floor.
// Used by the PDF view and before printing; the screen scrolls wide tables instead.

/** Smaller than this and a table can't be read; it may then run past the margin. */
export const MIN_TABLE_SCALE = 0.6;
const STEP = 0.02;
const MAX_STEPS = 10;

/** Measures every `.table-wrap` in `article` (laid out at the paper's text width) and scales the tables that don't fit. */
export function fitWideTables(article: HTMLElement, options: { reset?: boolean } = {}): void {
  for (const wrap of Array.from(article.querySelectorAll<HTMLElement>('.table-wrap'))) {
    const table = wrap.querySelector<HTMLElement>(':scope > table');
    if (!table) continue;
    table.style.removeProperty('--fit');
    if (options.reset) continue;
    const need = table.scrollWidth;
    const room = wrap.clientWidth;
    if (room > 0 && need > room + 1) {
      let scale = Math.max(MIN_TABLE_SCALE, Math.floor((room / need) * 100) / 100);
      table.style.setProperty('--fit', String(scale));
      // Text doesn't shrink exactly in proportion: check, and step down until it fits.
      for (let tries = 0; tries < MAX_STEPS && wrap.scrollWidth > room + 1 && scale > MIN_TABLE_SCALE; tries++) {
        scale = Math.max(MIN_TABLE_SCALE, Math.round((scale - STEP) * 100) / 100);
        table.style.setProperty('--fit', String(scale));
      }
    }
  }
}

/** Marks a wrapper whose table runs on to the right: its edge fades, so the hidden columns show. */
export function markMoreToTheRight(wrap: HTMLElement): void {
  const more = wrap.scrollWidth > wrap.clientWidth + 1 && wrap.scrollLeft + wrap.clientWidth < wrap.scrollWidth - 1;
  wrap.classList.toggle('table-wrap--more', more);
}

/** On screen: marks every wide table now, and again as each one is scrolled. Returns a stop function. */
export function watchWideTables(article: HTMLElement): () => void {
  article.querySelectorAll<HTMLElement>('.table-wrap').forEach(markMoreToTheRight);
  const onScroll = (e: Event): void => {
    const wrap = e.target as HTMLElement;
    if (wrap.classList?.contains('table-wrap')) markMoreToTheRight(wrap);
  };
  article.addEventListener('scroll', onScroll, true);
  return () => article.removeEventListener('scroll', onScroll, true);
}
