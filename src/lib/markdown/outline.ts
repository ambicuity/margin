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

const SETEXT_RE = /^ {0,3}(=+|-+)[ \t]*$/;
/** Lines that start some other block, so they cannot be part of a paragraph. */
const NOT_PARAGRAPH_RE = /^ {0,3}([-*+]\s|\d+[.)]\s|>|#{1,6}(\s|$)|(`{3,}|~{3,}))|^( {4}|\t)|^\s*$/;

interface Paragraph {
  offset: number;
  lines: string[];
}

/** Adds a line to the open paragraph, or starts one. */
function extendParagraph(paragraph: Paragraph | null, line: string, offset: number): Paragraph {
  return paragraph ? { offset: paragraph.offset, lines: [...paragraph.lines, line.trim()] } : { offset, lines: [line.trim()] };
}

function atxEntry(line: string, offset: number): OutlineEntry | null {
  const match = ATX_RE.exec(line);
  if (!match) return null;
  const indent = match[1]?.length ?? 0;
  const hashes = match[2] ?? '';
  const content = line.slice(indent + hashes.length).replace(/[ \t]+#+[ \t]*$/, '').replace(/^[ \t]+#+[ \t]*$/, '');
  return { level: hashes.length, text: plainText(content), offset: offset + indent, length: line.trimEnd().length - indent };
}

/** `Title` followed by `===` or `---`: the whole paragraph above becomes the heading. */
function setextEntry(paragraph: Paragraph, line: string, offset: number): OutlineEntry {
  const level = line.trim().startsWith('=') ? 1 : 2;
  const end = offset + line.trimEnd().length;
  const start = paragraph.offset + (paragraph.lines[0]!.length - paragraph.lines[0]!.trimStart().length);
  return { level, text: plainText(paragraph.lines.join('\n')), offset: start, length: end - start };
}

/**
 * Top-level headings (`#` and underlined) with offsets into the normalised text.
 * One pass over the lines; only heading lines are parsed, so long books stay fast.
 */
export function outline(text: string): OutlineEntry[] {
  const isText = createBlockTracker();
  const entries: OutlineEntry[] = [];
  let paragraph: Paragraph | null = null;
  let index = 0;
  for (const { text: line, offset } of lines(normalizeText(text))) {
    const ordinary = isText(line, index);
    index += 1;
    if (!ordinary) {
      paragraph = null;
      continue;
    }
    if (paragraph && SETEXT_RE.test(line)) {
      entries.push(setextEntry(paragraph, line, offset));
      paragraph = null;
      continue;
    }
    const atx = atxEntry(line, offset);
    if (atx) entries.push(atx);
    // An indented, non-blank line continues an open paragraph rather than starting code.
    const continues = paragraph !== null && /^\s/.test(line) && line.trim() !== '';
    if (atx || (NOT_PARAGRAPH_RE.test(line) && !continues)) {
      paragraph = null;
      continue;
    }
    paragraph = extendParagraph(paragraph, line, offset);
  }
  return entries;
}
