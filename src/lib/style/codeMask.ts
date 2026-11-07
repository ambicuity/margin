/**
 * Utilities for ignoring Markdown code when scanning prose.
 *
 * Both the style checker and the part-of-speech tagger must skip fenced code
 * blocks and inline code spans. Rather than filtering matches after the fact,
 * we blank those regions out with spaces: the masked string keeps the same
 * length as the original, so every offset computed on it is valid in the
 * original text.
 */

const FENCE_RE = /^[ \t]{0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]{0,3}\1[ \t]*$|(?![\s\S]))/gm;
const INLINE_CODE_RE = /(`+)[^`\n][^\n]*?\1/g;
const PARAGRAPH_BREAK_RE = /\n[ \t\r]*\n/g;

const blank = (match: string): string => match.replace(/[^\n]/g, ' ');

/** Replace fenced code blocks and inline code spans with spaces, preserving length and newlines. */
export function maskCode(text: string): string {
  if (!text.includes('`') && !text.includes('~~~')) return text;
  return text.replace(FENCE_RE, blank).replace(INLINE_CODE_RE, blank);
}

/**
 * Widen `[from, to]` so it starts and ends on paragraph boundaries (blank lines
 * or the text edges). Returns a new pair; the input range is clamped to the text.
 */
export function snapToParagraphs(text: string, from: number, to: number): { from: number; to: number } {
  const start = Math.max(0, Math.min(from, text.length));
  const end = Math.max(start, Math.min(to, text.length));
  let snappedFrom = 0;
  let snappedTo = text.length;
  PARAGRAPH_BREAK_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = PARAGRAPH_BREAK_RE.exec(text))) {
    const breakEnd = m.index + m[0].length;
    if (breakEnd <= start) {
      snappedFrom = breakEnd;
    } else if (m.index >= end) {
      snappedTo = m.index;
      break;
    }
  }
  return { from: snappedFrom, to: snappedTo };
}

/** Line markup that isn't words: heading signs, list and task markers, quote signs. */
const LINE_MARKUP_RE = /^([ \t]*)((?:>[ \t]?)*(?:#{1,6}(?=[ \t]|$)|[-*+](?=[ \t])|\d+[.)](?=[ \t]))?(?:[ \t]+\[[ xX]\])?)/gm;
/** A #tag: Margin's metadata, not part of a sentence. */
const HASHTAG_RE = /(^|[\s(])#[\p{L}\p{N}_][\p{L}\p{N}_/-]*/gu;

/**
 * Blanks Markdown line markup and #tags with spaces (same length, so offsets
 * still index into `text`): the part-of-speech tagger would read `#` or `-` as words.
 */
export function maskMarkup(text: string): string {
  return text
    .replace(LINE_MARKUP_RE, (_m, indent: string, markup: string) => indent + ' '.repeat(markup.length))
    .replace(HASHTAG_RE, (m, lead: string) => lead + ' '.repeat(m.length - lead.length));
}
