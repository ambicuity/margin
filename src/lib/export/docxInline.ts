import { ExternalHyperlink, TextRun } from 'docx';
import type { PhrasingContent } from 'mdast';

export const CODE_FONT = 'Courier New';
export const LINK_COLOR = '0563C1';

export interface RunMarks {
  bold?: boolean;
  italics?: boolean;
  strike?: boolean;
  color?: string;
  link?: boolean;
}

export type InlineChild = TextRun | ExternalHyperlink;

function textRun(text: string, marks: RunMarks, font?: string): TextRun {
  return new TextRun({
    text,
    bold: marks.bold,
    italics: marks.italics,
    strike: marks.strike,
    color: marks.link ? LINK_COLOR : marks.color,
    underline: marks.link ? {} : undefined,
    font,
  });
}

function hyperlink(url: string, children: PhrasingContent[], marks: RunMarks): ExternalHyperlink {
  const inner = inlineRuns(children, { ...marks, link: true }).filter(
    (run): run is TextRun => run instanceof TextRun,
  );
  return new ExternalHyperlink({ link: url, children: inner });
}

function inlineRun(node: PhrasingContent, marks: RunMarks): InlineChild[] {
  switch (node.type) {
    case 'text':
      return [textRun(node.value, marks)];
    case 'strong':
      return inlineRuns(node.children, { ...marks, bold: true });
    case 'emphasis':
      return inlineRuns(node.children, { ...marks, italics: true });
    case 'delete':
      return inlineRuns(node.children, { ...marks, strike: true });
    case 'inlineCode':
      return [textRun(node.value, marks, CODE_FONT)];
    case 'link':
      return [hyperlink(node.url, node.children, marks)];
    case 'image':
      return [textRun(`[Image: ${node.url}]`, { ...marks, italics: true })];
    case 'break':
      return [new TextRun({ break: 1 })];
    case 'html':
      return [];
    default:
      return inlineFallback(node, marks);
  }
}

/** Nodes we do not model (math, footnotes, ...) fall back to their text. */
function inlineFallback(node: PhrasingContent, marks: RunMarks): InlineChild[] {
  if ('value' in node && typeof node.value === 'string') {
    return [textRun(node.value, marks, node.type === 'inlineMath' ? CODE_FONT : undefined)];
  }
  if ('children' in node && Array.isArray(node.children)) {
    return inlineRuns(node.children as PhrasingContent[], marks);
  }
  return [];
}

/** Converts mdast phrasing content into docx runs, carrying marks inward. */
export function inlineRuns(nodes: PhrasingContent[], marks: RunMarks = {}): InlineChild[] {
  return nodes.flatMap((node) => inlineRun(node, marks));
}
