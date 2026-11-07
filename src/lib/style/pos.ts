/**
 * Part-of-speech tagging via compromise. Pure TypeScript, no DOM or framework
 * imports. Code spans and fences are blanked out before tagging so their
 * contents are never tagged.
 */
import nlp from 'compromise';
import type { Language } from '../text/language';
import { maskCode, maskMarkup, snapToParagraphs } from './codeMask';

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

type Tagger = (text: string) => { json(options: { offset: boolean }): unknown };

/**
 * One tagger per language. English (compromise) ships in the app bundle; the
 * German, French, Spanish and Italian ports load on first use, so only the language a writer
 * uses is loaded. Less precise than English.
 */
const taggers: Partial<Record<Language, Tagger>> = { en: nlp as unknown as Tagger };
const LOADERS: Record<Exclude<Language, 'en'>, () => Promise<{ default: unknown }>> = {
  de: () => import('de-compromise'),
  fr: () => import('fr-compromise'),
  es: () => import('es-compromise'),
  it: () => import('it-compromise'),
};
const loading = new Map<Language, Promise<void>>();
const readyListeners = new Set<() => void>();

/** Called whenever a language's tagger has loaded (the editor redraws its marks). */
export function onTaggerReady(listener: () => void): () => void {
  readyListeners.add(listener);
  return () => readyListeners.delete(listener);
}

export function loadTagger(language: Language): Promise<void> {
  if (taggers[language] || language === 'en') return Promise.resolve();
  let pending = loading.get(language);
  if (!pending) {
    pending = LOADERS[language]()
      .then((module) => {
        taggers[language] = module.default as Tagger;
        readyListeners.forEach((l) => l());
      })
      .catch((error: unknown) => console.error(`Could not load the ${language} tagger`, error));
    loading.set(language, pending);
  }
  return pending;
}

/** Run a language's tagger on a slice of masked text and return tags offset by `base`. */
function tagSlice(masked: string, base: number, language: Language): PosTag[] {
  if (masked.trim().length === 0) return [];
  const tagger = taggers[language];
  if (!tagger) {
    void loadTagger(language);
    return [];
  }
  const sentences = tagger(masked).json({ offset: true }) as CompromiseSentence[];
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
  language: Language;
  text: string;
  from: number;
  to: number;
  result: PosTag[];
}

let lastResult: CacheEntry | null = null;

function cached(text: string, from: number, to: number, language: Language, compute: () => PosTag[]): PosTag[] {
  if (lastResult && lastResult.from === from && lastResult.to === to && lastResult.text === text && lastResult.language === language) {
    return lastResult.result;
  }
  const result = compute();
  // Nothing is cached while a tagger is still loading.
  if (taggers[language]) lastResult = { language, text, from, to, result };
  return result;
}

/** Tag every word in `text`. Offsets index into the original text. */
export function posTags(text: string, language: Language = 'en'): PosTag[] {
  return cached(text, 0, text.length, language, () => tagSlice(maskMarkup(maskCode(text)), 0, language));
}

/**
 * Tag only the paragraphs overlapping `[from, to]`. The range is widened to
 * paragraph boundaries so sentences stay intact; offsets index into `text`.
 * The last `(text, from, to)` result is cached.
 */
export function posTagsInRange(text: string, from: number, to: number, language: Language = 'en'): PosTag[] {
  return cached(text, from, to, language, () => {
    const range = snapToParagraphs(text, from, to);
    const masked = maskMarkup(maskCode(text)).slice(range.from, range.to);
    return tagSlice(masked, range.from, language);
  });
}
