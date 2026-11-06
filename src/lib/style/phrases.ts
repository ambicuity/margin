// Word-bounded phrase matching shared by the built-in rules and custom words.

/**
 * Word edges for any script (JavaScript's \b only knows ASCII letters). The
 * edge before a phrase is captured, not looked behind: lookbehind needs
 * Safari 16.4, and Margin supports macOS 13 with Safari 16.0.
 */
const BEFORE_WORD = '(^|[^\\p{L}\\p{M}\\p{N}_])';
const AFTER_WORD = '(?![\\p{L}\\p{M}\\p{N}_])';

export interface Span {
  from: number;
  to: number;
  text: string;
}

const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** One case-insensitive, word-bounded alternation for a phrase list, longest first. */
export function compilePhrases(list: readonly string[]): RegExp | null {
  const cleaned = list.map((p) => p.trim()).filter((p) => p.length > 0);
  if (cleaned.length === 0) return null;
  const alternatives = [...cleaned]
    .sort((a, b) => b.length - a.length)
    // Writers type ' or ’ (Smart Quotes): either matches.
    .map((p) => p.split(/\s+/).map((w) => escapeRegex(w).replace(/['’]/g, "['’]")).join('\\s+'));
  return new RegExp(`${BEFORE_WORD}(${alternatives.join('|')})${AFTER_WORD}`, 'giu');
}

/** Matches of a `compilePhrases` regex in `text[from, to)`, with absolute offsets. */
export function phraseSpans(regex: RegExp, text: string, from: number, to: number): Span[] {
  const slice = text.slice(from, to);
  const out: Span[] = [];
  regex.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(slice))) {
    // Group 1 is the character before the phrase (see BEFORE_WORD); group 2 the phrase.
    const start = from + m.index + m[1]!.length;
    out.push({ from: start, to: start + m[2]!.length, text: m[2]! });
  }
  return out;
}

/** Matches of any global regex in `text[from, to)`; empty matches are skipped. */
export function regexSpans(regex: RegExp, text: string, from: number, to: number): Span[] {
  const slice = text.slice(from, to);
  const out: Span[] = [];
  regex.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(slice))) {
    if (m[0].length === 0) {
      regex.lastIndex += 1;
      continue;
    }
    out.push({ from: from + m.index, to: from + m.index + m[0].length, text: m[0] });
  }
  return out;
}
