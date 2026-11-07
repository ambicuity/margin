// PDF export with a header, page numbers or a title page. WebKit can't print
// CSS page-margin boxes, so Margin lays out the pages itself: it measures the
// rendered blocks at the paper's width, cuts them into pages (as the PDF
// preview does), and prints one fixed-size sheet per page.

import type { PaperSize } from '../../lib/backend';
import { computePageBreaks } from '../preview/usePagination';
import { t } from '../../i18n';
import { fitWideTables } from '../preview/fitTables';

/** CSS pixels per point. */
const PX_PER_PT = 96 / 72;
/** Page margins in points: room above for the header and below for the page number. */
const MARGIN_X_PT = 60;
const MARGIN_Y_PT = 66;
/**
 * Each sheet is a little shorter than the paper. WebKit scales a sheet to the
 * paper's width, so a full-height sheet overflows by the printer's unprintable
 * margin and every page gets a blank one after it (seen on device).
 */
const SHEET_HEIGHT_SHARE = 0.96;
/** Slack so the last line never touches the margin (as the preview leaves). */
const SAFETY_PX = 12;

export interface PageBox {
  width: number;
  height: number;
  marginX: number;
  marginY: number;
  contentWidth: number;
  contentHeight: number;
}

/** The sheet and its text area in CSS pixels. */
export function pageBox(paper: PaperSize): PageBox {
  const width = paper.width * PX_PER_PT;
  const height = paper.height * PX_PER_PT * SHEET_HEIGHT_SHARE;
  const marginX = MARGIN_X_PT * PX_PER_PT;
  const marginY = MARGIN_Y_PT * PX_PER_PT;
  return { width, height, marginX, marginY, contentWidth: width - 2 * marginX, contentHeight: height - 2 * marginY - SAFETY_PX };
}

export interface PlannedPage {
  /** Indices of the blocks on this page. */
  blocks: number[];
  /** A single block taller than a page: printed without a fixed height so it can run on. */
  tall: boolean;
}

/** Splits blocks (their tops and the end of the last, in px) into pages of `pageHeight`. */
export function planPages(tops: readonly number[], end: number, pageHeight: number): PlannedPage[] {
  if (tops.length === 0) return [];
  const breaks = computePageBreaks([...tops], end, pageHeight);
  const cuts = [0, ...breaks, tops.length];
  const bottomOf = (i: number): number => (i + 1 < tops.length ? tops[i + 1]! : end);
  return cuts.slice(0, -1).map((from, p) => {
    const to = cuts[p + 1]!;
    const blocks = Array.from({ length: to - from }, (_, k) => from + k);
    const tall = blocks.length === 1 && bottomOf(from) - tops[from]! > pageHeight;
    return { blocks, tall };
  });
}

/** One sheet per printed page: the paper's own size, no printer margins. */
export const pageRuleCss = (paper: PaperSize): string => `@media print{@page{size:${paper.width}pt ${paper.height}pt;margin:0}}`;

/**
 * Whether the sheet starting at block `first` carries on a run of paragraphs,
 * so its first paragraph keeps a book's first-line indent.
 */
export function continuesParagraph(blocks: readonly Element[], first: number): boolean {
  return first > 0 && blocks[first]?.tagName === 'P' && blocks[first - 1]?.tagName === 'P';
}

const MEASURING = 'print-root--measuring';

/** The side margins print.css gives a plain (not laid-out) print: 20 mm. */
const PLAIN_MARGIN_X_PT = 20 * (72 / 25.4);

/**
 * A plain print has no layout pass of its own: lay the article out once, out of
 * sight, at the paper's text width so wide tables can be scaled to fit it.
 */
export async function fitTablesForPrint(root: HTMLElement, article: HTMLElement, paper: PaperSize): Promise<void> {
  root.classList.add(MEASURING);
  root.style.width = `${(paper.width - 2 * PLAIN_MARGIN_X_PT) * PX_PER_PT}px`;
  try {
    await document.fonts?.ready;
    fitWideTables(article);
  } finally {
    root.classList.remove(MEASURING);
    root.style.width = '';
  }
}

export interface PrintDecor {
  title: string;
  /** Shown on the title page, already formatted. */
  date: string;
  titlePage: boolean;
  header: boolean;
  pageNumbers: boolean;
}

export const wantsPagedLayout = (d: Pick<PrintDecor, 'titlePage' | 'header' | 'pageNumbers'>): boolean =>
  d.titlePage || d.header || d.pageNumbers;


/** Lays `root` out on screen (out of sight) at the text width and reads each block's top. */
async function measure(root: HTMLElement, article: HTMLElement, box: PageBox): Promise<{ tops: number[]; end: number }> {
  root.classList.add(MEASURING);
  root.style.width = `${box.contentWidth}px`;
  try {
    await document.fonts?.ready;
    fitWideTables(article);
    const base = article.getBoundingClientRect().top;
    const tops = Array.from(article.children, (el) => el.getBoundingClientRect().top - base);
    return { tops, end: article.scrollHeight };
  } finally {
    root.classList.remove(MEASURING);
    root.style.width = '';
  }
}

function sheet(box: PageBox, className: string): HTMLElement {
  const page = document.createElement('section');
  page.className = className;
  Object.assign(page.style, {
    width: `${box.width}px`,
    height: `${box.height}px`,
    padding: `${box.marginY}px ${box.marginX}px`,
  });
  return page;
}

function margin(className: string, text: string, box: PageBox): HTMLElement {
  const el = document.createElement('div');
  el.className = className;
  el.textContent = text;
  Object.assign(el.style, { left: `${box.marginX}px`, right: `${box.marginX}px` });
  return el;
}

function titleSheet(box: PageBox, decor: PrintDecor, font: string): HTMLElement {
  const page = sheet(box, 'print-page print-page--title');
  page.style.fontFamily = font;
  const title = document.createElement('h1');
  title.className = 'print-title__name';
  title.textContent = decor.title;
  const date = document.createElement('p');
  date.className = 'print-title__date';
  date.textContent = decor.date;
  page.append(title, date);
  return page;
}

/**
 * Replaces the single article in `root` with one sheet per page. Style
 * elements already in `root` (template and custom CSS) are kept.
 */
export async function layoutPages(root: HTMLElement, article: HTMLElement, decor: PrintDecor, paper: PaperSize): Promise<number> {
  const box = pageBox(paper);
  const blocks = Array.from(article.children);
  const { tops, end } = await measure(root, article, box);
  const plan = planPages(tops, end, box.contentHeight);
  const sheets: HTMLElement[] = decor.titlePage ? [titleSheet(box, decor, article.style.fontFamily)] : [];
  plan.forEach((planned, i) => {
    const page = sheet(box, planned.tall ? 'print-page print-page--tall' : 'print-page');
    page.style.fontFamily = article.style.fontFamily;
    const body = article.cloneNode(false) as HTMLElement;
    if (continuesParagraph(blocks, planned.blocks[0] ?? 0)) body.dataset.continued = '';
    planned.blocks.forEach((b) => body.appendChild(blocks[b]!));
    page.append(body);
    if (decor.header) page.prepend(margin('print-page__header', decor.title, box));
    if (decor.pageNumbers) page.append(margin('print-page__footer', t('{page} of {total}', { page: i + 1, total: plan.length }), box));
    sheets.push(page);
  });
  // Each sheet is the whole paper, so the printed page has no margins of its own.
  const pageRule = document.createElement('style');
  pageRule.textContent = pageRuleCss(paper);
  const styles = Array.from(root.querySelectorAll(':scope > style'));
  root.replaceChildren(...styles, pageRule, ...sheets);
  return sheets.length;
}
