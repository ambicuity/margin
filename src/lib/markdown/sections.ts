// Document sections for the outline (docs/superpowers/specs/
// 2026-11-06-outline-and-statistics-design.md). A section is a heading plus
// everything up to the next heading of the same or higher level, so
// subsections move with it. Offsets come from `outline()` and point at the
// start of heading lines in the normalised (LF) text.

import type { OutlineEntry } from './outline';

export interface MovedSection {
  text: string;
  /** Where the moved section now starts. */
  offset: number;
}

/** Start of the line holding `offset`: an indented heading's offset points past its indent. */
function lineStart(text: string, offset: number): number {
  return text.lastIndexOf('\n', offset - 1) + 1;
}

export function sectionRange(entries: readonly OutlineEntry[], index: number, text: string): { from: number; to: number } {
  const entry = entries[index]!;
  const next = entries.slice(index + 1).find((e) => e.level <= entry.level);
  return { from: lineStart(text, entry.offset), to: next ? lineStart(text, next.offset) : text.length };
}

/** The section the caret is in: the last heading at or before it; -1 above the first heading. */
export function currentSectionIndex(entries: readonly OutlineEntry[], caret: number): number {
  let found = -1;
  for (let i = 0; i < entries.length && entries[i]!.offset <= caret; i += 1) found = i;
  return found;
}

/**
 * Moves section `index` before the heading at `target` (or to the end, at
 * `text.length`). Sections are joined by exactly one blank line, and the
 * document keeps its own ending (no final newline, or one).
 */
export function moveSectionBefore(text: string, entries: readonly OutlineEntry[], index: number, target: number): MovedSection | null {
  const { from, to } = sectionRange(entries, index, text);
  const start = target >= text.length ? text.length : lineStart(text, target);
  if (start >= from && start <= to) return null;
  const block = text.slice(from, to).replace(/\n+$/, '');
  const rest = text.slice(0, from) + text.slice(to);
  const at = start > to ? start - (to - from) : start;
  const before = rest.slice(0, at);
  const lead = at === 0 || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
  const joined = `${before}${lead}${block}\n\n${rest.slice(at)}`;
  const ending = text.match(/\n*$/)![0];
  return { text: joined.replace(/\n+$/, '') + ending, offset: at + lead.length };
}

/** The neighbouring heading of the same level, without crossing a parent. */
function sibling(entries: readonly OutlineEntry[], index: number, direction: -1 | 1): number {
  const level = entries[index]!.level;
  for (let k = index + direction; k >= 0 && k < entries.length; k += direction) {
    if (entries[k]!.level < level) return -1;
    if (entries[k]!.level === level) return k;
  }
  return -1;
}

/** ⌥↑ / ⌥↓ in the outline: swaps a section with its previous or next sibling. */
export function moveSectionStep(text: string, entries: readonly OutlineEntry[], index: number, direction: -1 | 1): MovedSection | null {
  const k = sibling(entries, index, direction);
  if (k === -1) return null;
  const target = direction === -1 ? entries[k]!.offset : sectionRange(entries, k, text).to;
  return moveSectionBefore(text, entries, index, target);
}
