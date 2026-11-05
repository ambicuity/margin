/**
 * Part-of-speech tagging via compromise. Pure TypeScript, no DOM or framework
 * imports. Code spans and fences are blanked out before tagging so their
 * contents are never tagged.
 */
import nlp from 'compromise';
import { maskCode, snapToParagraphs } from './codeMask';

export type PosClass = 'adj' | 'noun' | 'adv' | 'verb' | 'conj';

export interface PosTag {
  from: number;
  to: number;
  cls: PosClass;
}

interface CompromiseTerm {
  text: string;
  tags: string[];
  offset: { start: number; length: number };
}

interface CompromiseSentence {
  terms: CompromiseTerm[];
}

/** Tag → class, checked in order; the first hit wins. */
const TAG_PRIORITY: ReadonlyArray<readonly [string, PosClass]> = [
  ['Conjunction', 'conj'],
  ['Adjective', 'adj'],
  ['Adverb', 'adv'],
  ['Verb', 'verb'],
  ['ProperNoun', 'noun'],
  ['Noun', 'noun'],
];

const POSSESSIVE_RE = /[’']s$/i;

function classify(tags: string[]): PosClass | null {
  if (tags.includes('Pronoun') || tags.includes('Determiner')) return null;
  for (const [tag, cls] of TAG_PRIORITY) {
    if (tags.includes(tag)) return cls;
  }
  return null;
}

function termToTag(term: CompromiseTerm, base: number): PosTag | null {
  const cls = classify(term.tags);
  if (!cls) return null;
  const from = base + term.offset.start;
  const visible = term.text.replace(POSSESSIVE_RE, '');
  const to = from + (visible.length > 0 ? visible.length : term.text.length);
  return { from, to, cls };
}

/** Run compromise on a slice of masked text and return tags offset by `base`. */
function tagSlice(masked: string, base: number): PosTag[] {
  if (masked.trim().length === 0) return [];
  const sentences = nlp(masked).json({ offset: true }) as CompromiseSentence[];
  const tags: PosTag[] = [];
  for (const sentence of sentences) {
    for (const term of sentence.terms) {
      const tag = termToTag(term, base);
      if (tag) tags.push(tag);
    }
  }
  return tags.sort((a, b) => a.from - b.from);
}

interface CacheEntry {
  text: string;
  from: number;
  to: number;
  result: PosTag[];
}

let lastResult: CacheEntry | null = null;

function cached(text: string, from: number, to: number, compute: () => PosTag[]): PosTag[] {
  if (lastResult && lastResult.from === from && lastResult.to === to && lastResult.text === text) {
    return lastResult.result;
  }
  const result = compute();
  lastResult = { text, from, to, result };
  return result;
}

/** Tag every word in `text`. Offsets index into the original text. */
export function posTags(text: string): PosTag[] {
  return cached(text, 0, text.length, () => tagSlice(maskCode(text), 0));
}

/**
 * Tag only the paragraphs overlapping `[from, to]`. The range is widened to
 * paragraph boundaries so sentences stay intact; offsets index into `text`.
 * The last `(text, from, to)` result is cached.
 */
export function posTagsInRange(text: string, from: number, to: number): PosTag[] {
  return cached(text, from, to, () => {
    const range = snapToParagraphs(text, from, to);
    const masked = maskCode(text).slice(range.from, range.to);
    return tagSlice(masked, range.from);
  });
}
