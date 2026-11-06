// HTML from imported documents (Word via mammoth or macOS textutil) to the
// Markdown Margin writes: # headings, - lists, **bold**, *italic*, pipe tables,
// and images as /name.ext content blocks on their own line.

import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';

/** Word tables have no header row and wrap cell text in <p>; pipe tables need both fixed. */
function prepareTables(doc: Document): void {
  for (const table of Array.from(doc.querySelectorAll('table'))) {
    for (const cell of Array.from(table.querySelectorAll('td, th'))) {
      const parts = Array.from(cell.querySelectorAll('p')).map((p) => p.innerHTML);
      if (parts.length) cell.innerHTML = parts.join('<br>');
    }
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
  return `${service().turndown(doc.body.innerHTML).replace(/\n{3,}/g, '\n\n').trim()}\n`;
}
