// Text snippets: the writer's own abbreviations (Settings ▸ Snippets) that turn
// into longer text when Tab is pressed after them (editor/extensions/snippets.ts)
// or when chosen in the command palette. {date}, {time} and {cursor} are filled
// in when a snippet is used.

export interface Snippet {
  /** One word, no spaces: "sig", ";addr". */
  abbr: string;
  text: string;
}

export const SNIPPETS_MAX = 200;
export const SNIPPET_ABBR_MAX = 32;
export const SNIPPET_TEXT_MAX = 5_000;

const ABBR_RE = new RegExp(`^\\S{1,${SNIPPET_ABBR_MAX}}$`);
/** Where an abbreviation may start: the line start, a space or an opening bracket or quote. */
const WORD_START_RE = /[\s([{"“‘'«]/;

/** Valid, unique (first wins) snippets, capped; anything else is dropped. */
export function cleanSnippets(input: unknown): Snippet[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: Snippet[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const { abbr, text } = item as Record<string, unknown>;
    if (typeof abbr !== 'string' || typeof text !== 'string') continue;
    const key = abbr.trim();
    if (!ABBR_RE.test(key) || !text || seen.has(key)) continue;
    seen.add(key);
    out.push({ abbr: key, text: text.slice(0, SNIPPET_TEXT_MAX) });
    if (out.length === SNIPPETS_MAX) break;
  }
  return out;
}

const localeTag = (locale: string): string => (locale === 'en' ? 'en-US' : locale);
const CURSOR = '{cursor}';

/** The snippet's text with {date} and {time} filled in, and where {cursor} was (else the end). */
export function expandPlaceholders(text: string, now: Date, locale: string): { text: string; cursor: number } {
  const tag = localeTag(locale);
  const filled = text
    .replaceAll('{date}', now.toLocaleDateString(tag, { dateStyle: 'long' }))
    .replaceAll('{time}', now.toLocaleTimeString(tag, { hour: 'numeric', minute: '2-digit' }).replace(/ /g, ' '));
  const at = filled.indexOf(CURSOR);
  const out = filled.replaceAll(CURSOR, '');
  return { text: out, cursor: at < 0 ? out.length : at };
}

/** The snippet whose abbreviation ends at `col` in `line` and starts a word there (the longest wins). */
export function snippetBefore(line: string, col: number, snippets: readonly Snippet[]): Snippet | null {
  let best: Snippet | null = null;
  for (const s of snippets) {
    const start = col - s.abbr.length;
    if (start < 0 || line.slice(start, col) !== s.abbr) continue;
    if (start > 0 && !WORD_START_RE.test(line[start - 1]!)) continue;
    if (!best || s.abbr.length > best.abbr.length) best = s;
  }
  return best;
}
