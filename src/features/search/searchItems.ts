/** Outline + text-match rows for the ⌘F popover (prototype search list). */
import { normalizeText, outline } from '../../lib/markdown/outline';
import { t, tn } from '../../i18n';

export interface SearchItem {
  kind: string;
  label: string;
  level: number;
  offset: number;
  length: number;
  heading: boolean;
}

export const MAX_TEXT_MATCHES = 12;
const HEADING_LINE_RE = /^#{1,6}\s/;

/** Every [from, to) occurrence of `query` in `text`. */
export function findMatches(text: string, query: string, caseSensitive: boolean): [number, number][] {
  if (!query) return [];
  const hay = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const out: [number, number][] = [];
  for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) {
    out.push([i, i + needle.length]);
  }
  return out;
}

function matchItem(text: string, [a, b]: [number, number]): SearchItem | null {
  const lineStart = text.lastIndexOf('\n', a - 1) + 1;
  if (HEADING_LINE_RE.test(text.slice(lineStart, lineStart + 7))) return null;
  const start = Math.max(lineStart, a - 28);
  const label = (start > lineStart ? '…' : '') + (text.slice(start, Math.min(text.length, b + 48)).split('\n')[0] ?? '');
  return { kind: t('Text'), label, level: 1, offset: a, length: b - a, heading: false };
}

export function searchItems(raw: string, query: string, matches: [number, number][]): SearchItem[] {
  const text = normalizeText(raw);
  const q = query.trim().toLowerCase();
  const headings: SearchItem[] = outline(text)
    .filter((h) => !q || h.text.toLowerCase().includes(q))
    .map((h) => ({ kind: `H${h.level}`, label: h.text, level: h.level, offset: h.offset, length: h.length, heading: true }));
  if (!q) return headings;
  const texts = matches.slice(0, MAX_TEXT_MATCHES).map((m) => matchItem(text, m)).filter((x): x is SearchItem => x !== null);
  return [...headings, ...texts];
}

export function countLabel(n: number): string {
  if (!n) return t('No matches');
  return tn('{n} match', '{n} matches', n);
}
