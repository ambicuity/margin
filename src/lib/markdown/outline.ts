import type { Heading } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { createBaseParser } from './parse';

export interface OutlineEntry {
  level: number;
  text: string;
  offset: number;
  length: number;
}

const BOM = '﻿';

/** Strips a leading UTF-8 BOM and normalises CRLF / CR line endings to LF. */
export function normalizeText(text: string): string {
  const body = text.startsWith(BOM) ? text.slice(1) : text;
  return body.replace(/\r\n?/g, '\n');
}

/** Headings of a document with offsets into the normalised text. */
export function outline(text: string): OutlineEntry[] {
  const tree = createBaseParser().parse(normalizeText(text));
  const entries: OutlineEntry[] = [];
  for (const node of tree.children) {
    if (node.type !== 'heading') continue;
    const entry = headingEntry(node);
    if (entry) entries.push(entry);
  }
  return entries;
}

function headingEntry(node: Heading): OutlineEntry | null {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (start === undefined || end === undefined) return null;
  return { level: node.depth, text: toString(node).trim(), offset: start, length: end - start };
}
