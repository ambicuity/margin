/**
 * Authorship: which parts of a document were not typed by the writer. Text is
 * Human unless a span says AI or Reference. Spans are stored beside the
 * document (never inside the .md file) with a hash of the text they describe,
 * so marks are dropped rather than misplaced when another app edits the file.
 */

export type MarkedAuthor = 'ai' | 'reference';

export interface AuthorSpan {
  from: number;
  to: number;
  author: MarkedAuthor;
}

export interface AuthorsFile {
  version: 1;
  hash: string;
  spans: AuthorSpan[];
}

const MARKED: readonly string[] = ['ai', 'reference'];

/** FNV-1a, 32-bit: cheap, stable, good enough to notice that a text changed. */
export function textHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${text.length}:${(hash >>> 0).toString(16)}`;
}

const isSpan = (x: unknown): x is AuthorSpan => {
  const s = x as Partial<AuthorSpan> | null;
  return !!s && Number.isInteger(s.from) && Number.isInteger(s.to) && MARKED.includes(s.author as string);
};

/** Sorted, clamped to the document, without empty spans; neighbours by the same author merged. */
export function normalizeSpans(spans: readonly AuthorSpan[], length: number): AuthorSpan[] {
  const clamped = spans
    .map((s) => ({ ...s, from: Math.max(0, Math.min(s.from, length)), to: Math.max(0, Math.min(s.to, length)) }))
    .filter((s) => s.to > s.from)
    .sort((a, b) => a.from - b.from || a.to - b.to);
  const out: AuthorSpan[] = [];
  for (const span of clamped) {
    const last = out[out.length - 1];
    if (last && last.author === span.author && span.from <= last.to) out[out.length - 1] = { ...last, to: Math.max(last.to, span.to) };
    else out.push(span);
  }
  return out;
}

/** The spans saved for `text`, or none when the file is unreadable or the text changed since. */
export function spansFor(json: string | null, text: string): AuthorSpan[] {
  if (!json) return [];
  try {
    const data = JSON.parse(json) as Partial<AuthorsFile>;
    if (data.version !== 1 || data.hash !== textHash(text) || !Array.isArray(data.spans)) return [];
    return normalizeSpans(data.spans.filter(isSpan), text.length);
  } catch {
    return [];
  }
}

export function authorsFileFor(text: string, spans: readonly AuthorSpan[]): string {
  const file: AuthorsFile = { version: 1, hash: textHash(text), spans: normalizeSpans(spans, text.length) };
  return JSON.stringify(file);
}
