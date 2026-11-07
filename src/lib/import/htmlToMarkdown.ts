// HTML from imported documents (Word via mammoth or macOS textutil) to the
// Markdown Margin writes: # headings, - lists, **bold**, *italic*, pipe tables,
// and images as /name.ext content blocks on their own line.

import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

/** Stands in for a pipe inside a cell until the Markdown is written (then `\|`). */
const CELL_PIPE = '\uE000';
const BLOCKS = 'p, li, div, h1, h2, h3, h4, h5, h6, blockquote, pre';

/** A cell's text as one line: its paragraphs, list items and other blocks joined with <br>. */
function flattenCell(cell: Element): void {
  const leaves = Array.from(cell.querySelectorAll(BLOCKS)).filter((b) => !b.querySelector(BLOCKS));
  if (leaves.length) cell.innerHTML = leaves.map((b) => b.innerHTML.trim()).filter(Boolean).join('<br>');
  const walker = cell.ownerDocument.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    n.nodeValue = (n.nodeValue ?? '').replace(/\|/g, CELL_PIPE).replace(/\s*\n\s*/g, ' ');
  }
}

/** Word tables have no header row and put blocks in cells; a pipe table needs one header and one line per row. */
function prepareTables(doc: Document): void {
  for (const table of Array.from(doc.querySelectorAll('table'))) {
    for (const cell of Array.from(table.querySelectorAll('td, th'))) flattenCell(cell);
    const first = table.querySelector('tr');
    for (const td of Array.from(first?.querySelectorAll('td') ?? [])) {
      const th = doc.createElement('th');
      th.innerHTML = td.innerHTML;
      td.replaceWith(th);
    }
  }
}

function service(): TurndownService {
  const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', emDelimiter: '*', strongDelimiter: '**', codeBlockStyle: 'fenced' });
  td.use(gfm);
  td.addRule('listItem', {
    filter: 'li',
    replacement: (content, node) => {
      const parent = node.parentNode as HTMLElement | null;
      const index = parent ? Array.prototype.indexOf.call(parent.children, node) + 1 : 1;
      const marker = parent?.nodeName === 'OL' ? `${index}. ` : '- ';
      const body = content.replace(/^\n+/, '').replace(/\n+$/, '').replace(/\n/g, `\n${' '.repeat(marker.length)}`);
      return `${marker}${body}${node.nextSibling ? '\n' : ''}`;
    },
  });
  td.addRule('cellLineBreak', {
    filter: (node) => node.nodeName === 'BR' && !!node.parentElement?.closest('td, th'),
    replacement: () => '<br>',
  });
  td.addRule('contentBlockImage', {
    filter: 'img',
    replacement: (_content, node) => {
      const src = (node as HTMLElement).getAttribute('src') ?? '';
      // Only images saved into the library become content blocks; others are dropped.
      return /^[^:/][^:]*$/.test(src) ? `\n\n/${src}\n\n` : '';
    },
  });
  return td;
}

export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  prepareTables(doc);
  const markdown = service().turndown(doc.body.innerHTML).replace(/\n{3,}/g, '\n\n').trim();
  return `${markdown.replaceAll(CELL_PIPE, '\\|')}\n`;
}
