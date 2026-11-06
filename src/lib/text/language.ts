// Which language a document is written in, for Style Check rules, Show Syntax
// tagging and the spellchecker. Scores the most common function words of each
// language over the first few thousand words of prose; English unless another
// language clearly wins.

export type Language = 'en' | 'de' | 'fr' | 'es' | 'it';

export const LANGUAGES: readonly Language[] = ['en', 'de', 'fr', 'es', 'it'];

const FUNCTION_WORDS: Record<Language, readonly string[]> = {
  en: ['the', 'and', 'of', 'to', 'is', 'in', 'it', 'that', 'was', 'he', 'for', 'on', 'are', 'with', 'but', 'not', 'this', 'be', 'at', 'have'],
  de: ['der', 'die', 'das', 'und', 'ist', 'nicht', 'ein', 'eine', 'zu', 'den', 'mit', 'sich', 'auf', 'für', 'es', 'dem', 'aber', 'auch', 'er', 'sie'],
  fr: ['le', 'la', 'les', 'et', 'est', 'des', 'une', 'un', 'il', 'que', 'dans', 'pour', 'pas', 'sur', 'au', 'du', 'mais', 'qui', 'elle', 'avec'],
  es: ['el', 'la', 'los', 'las', 'y', 'es', 'que', 'en', 'del', 'por', 'una', 'un', 'con', 'para', 'pero', 'está', 'se', 'su', 'lo', 'como'],
  it: ['il', 'la', 'di', 'e', 'che', 'è', 'non', 'per', 'un', 'una', 'nel', 'della', 'del', 'ma', 'con', 'sono', 'gli', 'le', 'questo', 'lo'],
};

const LOOKUP = new Map<string, Language[]>();
for (const lang of LANGUAGES) {
  for (const word of FUNCTION_WORDS[lang]) LOOKUP.set(word, [...(LOOKUP.get(word) ?? []), lang]);
}

const SAMPLE_WORDS = 3000;
/** Fewer function words than this and the text says too little. */
const MIN_EVIDENCE = 4;
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})[\s\S]*?^ {0,3}\1/gm;
const WORD_RE = /\p{L}+/gu;

export function detectLanguage(text: string): Language {
  const prose = text.replace(FENCE_RE, ' ').replace(/`[^`\n]*`/g, ' ');
  const scores = new Map<Language, number>(LANGUAGES.map((l) => [l, 0]));
  let seen = 0;
  for (const match of prose.matchAll(WORD_RE)) {
    if (++seen > SAMPLE_WORDS) break;
    // A word shared by several languages counts a little for each.
    const langs = LOOKUP.get(match[0].toLowerCase());
    langs?.forEach((l) => scores.set(l, scores.get(l)! + 1 / langs.length));
  }
  const [best, score] = [...scores].reduce((a, b) => (b[1] > a[1] ? b : a));
  return score >= MIN_EVIDENCE ? best : 'en';
}
