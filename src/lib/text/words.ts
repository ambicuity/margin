import { t } from '../../i18n';
/** Word, character and reading-time helpers ported from the Margin prototype. */

/**
 * A word: a letter followed by letters, marks, apostrophes or hyphens, in any
 * script. Chinese and Japanese don't separate words with spaces, so each of
 * their characters counts as one word (as word processors count them).
 */
const WORD_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|\p{L}[\p{L}\p{M}’'-]*/gu;
const WORDS_PER_MINUTE = 220;
const EXCERPT_LENGTH = 160;
const HEADING_LINE_RE = /^#{1,6}\s/;
const TAG_ONLY_LINE_RE = /^(#[A-Za-z][\w-]*\s*)+$/;

/** Counts words (see WORD_RE). */
export function wordCount(text: string): number {
  return (text.match(WORD_RE) || []).length;
}

/** Counts characters, excluding carriage returns so CRLF and LF text agree. */
export function charCount(text: string): number {
  return text.replace(/\r/g, '').length;
}

/** Estimated reading time in whole minutes, never less than one. */
export function readingMinutes(words: number): number {
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

function csvExcerpt(text: string): string {
  const firstLine = text.split('\n')[0] ?? '';
  return firstLine.replace(/,/g, ' · ') || t('Empty Document');
}

/** Lines that are not prose: fences and their code, content blocks, table rules, rules. */
const FENCE_RE = /^(```|~~~)/;
const SKIP_LINE_RE = /^(?:\/\S+|\|?[\s:|-]+\|[\s:|-]*|([-*_])(?:\s*\1){2,})$/;
const LINE_MARK_RE = /^(?:>\s*)*(?:[-*+]\s+|\d+[.)]\s+)?(?:\[[ xX]\]\s+)?/;
const INLINE_CLEAN: [RegExp, string][] = [
  [/!?\[([^\]]*)\]\([^)]*\)/g, '$1'],
  [/\[\^[^\]]+\]/g, ''],
  [/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, '$1'],
  [/<\/?[a-zA-Z][^>]*>/g, ''],
  [/`([^`]*)`/g, '$1'],
  [/~~(.+?)~~/g, '$1'],
  [/[*[\]|]/g, ''],
];

/** The prose of a document as one plain line: what the list row shows. */
function plainProse(lines: string[]): string {
  let inFence = false;
  const out: string[] = [];
  for (const line of lines) {
    if (FENCE_RE.test(line)) { inFence = !inFence; continue; }
    if (inFence || SKIP_LINE_RE.test(line)) continue;
    let plain = line.replace(LINE_MARK_RE, '');
    for (const [re, to] of INLINE_CLEAN) plain = plain.replace(re, to);
    if (plain.trim()) out.push(plain.trim());
  }
  return out.join(' ');
}

/** Short preview of a document body for list rows. */
export function excerpt(text: string, name: string): string {
  const normalized = text.replace(/\r/g, '');
  if (/\.csv$/i.test(name)) return csvExcerpt(normalized);
  const lines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !HEADING_LINE_RE.test(line) && !TAG_ONLY_LINE_RE.test(line));
  const joined = plainProse(lines).slice(0, EXCERPT_LENGTH);
  if (joined) return joined;
  if (!normalized.trim()) return t('Empty Document');
  return normalized.replace(/^#+\s*/, '').trim().slice(0, EXCERPT_LENGTH);
}
