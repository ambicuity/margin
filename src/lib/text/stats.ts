// Document statistics for the inspector (docs/superpowers/specs/
// 2026-11-06-outline-and-statistics-design.md). Words use the same counter as
// the status bar, so the two never disagree. Sentences and paragraphs count
// prose only: headings and fenced code are skipped; list items and quotes count.

import { readingMinutes, wordCount } from './words';

export interface TextStats {
  words: number;
  /** Excluding line breaks and leading/trailing whitespace. */
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  readingMinutes: number;
}

const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING_RE = /^ {0,3}#{1,6}(\s|$)/;
const SETEXT_RE = /^ {0,3}(=+|-+)\s*$/;
/**
 * A sentence end: full-width 。！？ (no space follows them in CJK text), or a
 * run of . ! ? … with optional closing quotes/brackets, then space or the end.
 */
const TERMINATOR_RE = /[。！？]+[」』）]*|[.!?…]+["'”’)\]]*(?=\s|$)/gu;
const LETTER_RE = /\p{L}/u;
const FRONTMATTER_END_RE = /^(---|\.\.\.)\s*$/;
/** Words whose full stop doesn't end a sentence (compared lower-case, without the stop). */
const ABBREVIATIONS = new Set(['e.g', 'i.e', 'mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'jr', 'sr', 'vs', 'cf', 'approx']);

/** Prose blocks: runs of non-blank lines outside code fences, without headings. */
function proseBlocks(text: string): string[] {
  const blocks: string[] = [];
  let current: string[] = [];
  let inFence = false;
  const flush = (): void => {
    if (current.some((l) => LETTER_RE.test(l))) blocks.push(current.join('\n'));
    current = [];
  };
  const lines = text.replace(/\r/g, '').split('\n');
  // YAML frontmatter: a first line of ---, up to the closing --- or ...
  const close = lines[0]?.trim() === '---' ? lines.findIndex((l, i) => i > 0 && FRONTMATTER_END_RE.test(l)) : -1;
  for (const line of close > 0 ? lines.slice(close + 1) : lines) {
    if (FENCE_RE.test(line)) {
      flush();
      inFence = !inFence;
    } else if (inFence) {
      continue;
    } else if (SETEXT_RE.test(line) && current.length > 0) {
      current = []; // The lines above an underline are a heading, not prose.
    } else if (line.trim() === '' || HEADING_RE.test(line) || SETEXT_RE.test(line)) {
      flush();
    } else {
      current.push(line);
    }
  }
  flush();
  return blocks;
}

function sentencesIn(block: string): number {
  let count = 0;
  let last = 0;
  for (const match of block.matchAll(TERMINATOR_RE)) {
    const word = block.slice(0, match.index).match(/([A-Za-z.]+)$/)?.[1]?.toLowerCase() ?? '';
    if (match[0].startsWith('.') && match[0].length === 1 && ABBREVIATIONS.has(word)) continue;
    count += 1;
    last = match.index + match[0].length;
  }
  // A paragraph that just stops, without a full stop, is still a sentence.
  return LETTER_RE.test(block.slice(last)) ? count + 1 : count;
}

/** Characters as people count them: an emoji is one, not two UTF-16 units. */
const codePoints = (s: string): number => s.length - (s.match(/[\uDC00-\uDFFF]/g)?.length ?? 0);

export function textStats(text: string): TextStats {
  const trimmed = text.replace(/\r/g, '').trim();
  const words = wordCount(trimmed);
  const blocks = proseBlocks(trimmed);
  return {
    words,
    characters: codePoints(trimmed.replace(/\n/g, '')),
    charactersNoSpaces: codePoints(trimmed.replace(/\s/g, '')),
    sentences: blocks.reduce((sum, b) => sum + sentencesIn(b), 0),
    paragraphs: blocks.length,
    readingMinutes: words === 0 ? 0 : readingMinutes(words),
  };
}
