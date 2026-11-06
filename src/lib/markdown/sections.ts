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

export function sectionRange(entries: readonly OutlineEntry[], index: number, length: number): { from: number; to: number } {
  const entry = entries[index]!;
  const next = entries.slice(index + 1).find((e) => e.level <= entry.level);
  return { from: entry.offset, to: next ? next.offset : length };
}

/** The section the caret is in: the last heading at or before it; -1 above the first heading. */
export function currentSectionIndex(entries: readonly OutlineEntry[], caret: number): number {
  let found = -1;
  for (let i = 0; i < entries.length && entries[i]!.offset <= caret; i += 1) found = i;
  return found;
}

/** Moves section `index` to start at `target` (a heading's line start, or the end). */
export function moveSectionBefore(text: string, entries: readonly OutlineEntry[], index: number, target: number): MovedSection | null {
  const { from, to } = sectionRange(entries, index, text.length);
  if (target >= from && target <= to) return null;
  let block = text.slice(from, to);
  // The last section may lack a final newline; elsewhere it needs a blank line after it.
  if (!block.endsWith('\n')) block += '\n\n';
  const rest = text.slice(0, from) + text.slice(to);
  const at = target > to ? target - (to - from) : target;
  const lead = at > 0 && at === rest.length && !rest.endsWith('\n') ? '\n\n' : '';
  let moved = rest.slice(0, at) + lead + block + rest.slice(at);
  // Keep the document's own ending: no final newline stays no final newline.
  if (!text.endsWith('\n')) moved = moved.replace(/\n+$/, '');
  return { text: moved, offset: at + lead.length };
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
  const target = direction === -1 ? entries[k]!.offset : sectionRange(entries, k, text.length).to;
  return moveSectionBefore(text, entries, index, target);
}
