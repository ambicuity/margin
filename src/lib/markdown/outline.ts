import { toString } from 'mdast-util-to-string';
import { createBaseParser } from './parse';

export interface OutlineEntry {
  level: number;
  text: string;
  offset: number;
  length: number;
}

const BOM = '﻿';
const ATX_RE = /^( {0,3})(#{1,6})(?=[ \t]|$)/;
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;
const FRONTMATTER_END_RE = /^(---|\.\.\.)\s*$/;

/** Strips a leading UTF-8 BOM and normalises CRLF / CR line endings to LF. */
export function normalizeText(text: string): string {
  const body = text.startsWith(BOM) ? text.slice(1) : text;
  return body.replace(/\r\n?/g, '\n');
}

interface Line {
  text: string;
  offset: number;
}

function* lines(text: string): Generator<Line> {
  let offset = 0;
  for (const line of text.split('\n')) {
    yield { text: line, offset };
    offset += line.length + 1;
  }
}

/**
 * Tracks the regions an ATX heading can't start in: YAML frontmatter at the
 * top and fenced code blocks. Returns true when `line` is ordinary text.
 */
function createBlockTracker(): (line: string, index: number) => boolean {
  let fence: string | null = null;
  let inFrontmatter = false;
  return (line, index) => {
    if (index === 0 && line.trim() === '---') {
      inFrontmatter = true;
      return false;
    }
    if (inFrontmatter) {
      if (FRONTMATTER_END_RE.test(line)) inFrontmatter = false;
      return false;
    }
    const marker = FENCE_RE.exec(line)?.[1];
    if (fence !== null) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && !line.trim().slice(marker.length).trim()) fence = null;
      return false;
    }
    if (marker) {
      fence = marker;
      return false;
    }
    return true;
  };
}

const parser = createBaseParser();

/** Heading text without markup: `## *Em* and \`code\`` → `Em and code`. */
function plainText(content: string): string {
  return toString(parser.parse(content)).trim();
}

/**
 * Top-level `#` headings with offsets into the normalised text. One pass over
 * the lines; only heading lines are parsed, so this stays fast on long books.
 */
export function outline(text: string): OutlineEntry[] {
  const isText = createBlockTracker();
  const entries: OutlineEntry[] = [];
  let index = 0;
  for (const { text: line, offset } of lines(normalizeText(text))) {
    const ordinary = isText(line, index);
    index += 1;
    const match = ordinary ? ATX_RE.exec(line) : null;
    if (!match) continue;
    const indent = match[1]?.length ?? 0;
    const hashes = match[2] ?? '';
    const content = line.slice(indent + hashes.length).replace(/[ \t]+#+[ \t]*$/, '').replace(/^[ \t]+#+[ \t]*$/, '');
    const body = line.trimEnd();
    entries.push({ level: hashes.length, text: plainText(content), offset: offset + indent, length: body.length - indent });
  }
  return entries;
}
