/**
 * Style check engine: fillers, repeated words, clichés, weak verbs, and
 * redundancies. Pure TypeScript, no DOM or framework imports.
 *
 * Each rule list is compiled once into a single alternation regex so a scan is
 * one linear pass per list. Repeats are a single pass over word tokens.
 */
import rulesJson from './rules.json';
import rulesDe from './rules.de.json';
import rulesEs from './rules.es.json';
import rulesFr from './rules.fr.json';
import rulesIt from './rules.it.json';
import type { Language } from '../text/language';
import { maskCode, snapToParagraphs } from './codeMask';

export type IssueKind = 'filler' | 'repeat' | 'cliche' | 'weak' | 'redundant' | 'custom';

export interface Issue {
  from: number;
  to: number;
  kind: IssueKind;
  word: string;
}

export interface Rules {
  fillers: string[];
  cliches: string[];
  weakVerbs: string[];
  redundancies: string[];
  stopWords: string[];
}

export interface StyleOptions {
  rules?: Rules;
  from?: number;
  to?: number;
  /** The writer's own words and phrases to flag (kind 'custom'). */
  custom?: readonly string[];
  /** Only report these kinds; all kinds when omitted. */
  kinds?: readonly IssueKind[];
}

export const DEFAULT_RULES: Rules = rulesJson as Rules;

const RULES_BY_LANGUAGE: Record<Language, Rules> = { en: DEFAULT_RULES, de: rulesDe, fr: rulesFr, es: rulesEs, it: rulesIt };

/** The Style Check lists for a document's language. */
export const rulesFor = (language: Language): Rules => RULES_BY_LANGUAGE[language];

/** Minimum word length for the paragraph-level repeat rule (immediate doubles ignore it). */
const MIN_REPEAT_LENGTH = 4;
/** A word in any script (letters, combining marks, apostrophes, hyphens). */
const WORD_RE = /\p{L}[\p{L}\p{M}’'-]*/gu;
/**
 * Word edges for any script (JavaScript's \b only knows ASCII letters). The
 * edge before a phrase is captured, not looked behind: lookbehind needs
 * Safari 16.4, and Margin supports macOS 13 with Safari 16.0.
 */
const BEFORE_WORD = '(^|[^\\p{L}\\p{M}\\p{N}_])';
const AFTER_WORD = '(?![\\p{L}\\p{M}\\p{N}_])';
const PARAGRAPH_BREAK_RE = /\n[ \t\r]*\n/;
const WHITESPACE_ONLY_RE = /^\s*$/;

interface PhraseList {
  kind: IssueKind;
  regex: RegExp | null;
}

interface CompiledRules {
  phrases: PhraseList[];
  stopWords: Set<string>;
  singleFillers: Set<string>;
}

const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Build one case-insensitive, word-bounded alternation for a phrase list. Longest phrases first. */
function compilePhrases(list: string[]): RegExp | null {
  const cleaned = list.map((p) => p.trim()).filter((p) => p.length > 0);
  if (cleaned.length === 0) return null;
  const alternatives = [...cleaned]
    .sort((a, b) => b.length - a.length)
    // Writers type ' or ’ (Smart Quotes): either matches.
    .map((p) => p.split(/\s+/).map((w) => escapeRegex(w).replace(/['’]/g, "['’]")).join('\\s+'));
  return new RegExp(`${BEFORE_WORD}(${alternatives.join('|')})${AFTER_WORD}`, 'giu');
}

function compileRules(rules: Rules): CompiledRules {
  return {
    phrases: [
      { kind: 'filler', regex: compilePhrases(rules.fillers) },
      { kind: 'cliche', regex: compilePhrases(rules.cliches) },
      { kind: 'weak', regex: compilePhrases(rules.weakVerbs) },
      { kind: 'redundant', regex: compilePhrases(rules.redundancies) },
    ],
    stopWords: new Set(rules.stopWords.map((w) => w.toLowerCase())),
    singleFillers: new Set(rules.fillers.map((w) => w.toLowerCase()).filter((w) => !/\s/.test(w))),
  };
}

const compiledCache = new WeakMap<Rules, CompiledRules>();

function getCompiled(rules: Rules): CompiledRules {
  const cached = compiledCache.get(rules);
  if (cached) return cached;
  const compiled = compileRules(rules);
  compiledCache.set(rules, compiled);
  return compiled;
}

const customCache = new Map<string, PhraseList>();

/** One compiled list per distinct custom word set (the writer rarely has more than one). */
function customPhrases(words: readonly string[] | undefined): PhraseList | null {
  if (!words?.length) return null;
  const key = words.join('\u0000');
  let list = customCache.get(key);
  if (!list) {
    customCache.clear();
    list = { kind: 'custom', regex: compilePhrases([...words]) };
    customCache.set(key, list);
  }
  return list;
}

// Precompile the shipped rules at module load.
getCompiled(DEFAULT_RULES);

/** Scan `masked[from, to)` with one phrase regex, pushing issues with absolute offsets. */
function scanPhrases(masked: string, from: number, to: number, list: PhraseList, out: Issue[]): void {
  if (!list.regex) return;
  const slice = masked.slice(from, to);
  list.regex.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = list.regex.exec(slice))) {
    // Group 1 is the character before the phrase (see BEFORE_WORD); group 2 the phrase.
    const start = from + m.index + m[1]!.length;
    out.push({ from: start, to: start + m[2]!.length, kind: list.kind, word: m[2]! });
  }
}

/** Flag repeated words: immediate doubles, and 4+ letter non-stop words seen twice in a paragraph. */
function scanRepeats(masked: string, from: number, to: number, rules: CompiledRules, out: Issue[]): void {
  const slice = masked.slice(from, to);
  let seen = new Set<string>();
  let prevLower = '';
  let prevEnd = 0;
  WORD_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = WORD_RE.exec(slice))) {
    const word = m[0];
    const lower = word.toLowerCase();
    const gap = slice.slice(prevEnd, m.index);
    if (PARAGRAPH_BREAK_RE.test(gap)) {
      seen = new Set<string>();
      prevLower = '';
    }
    const isDouble = lower === prevLower && WHITESPACE_ONLY_RE.test(gap);
    const isCandidate =
      lower.length >= MIN_REPEAT_LENGTH && !rules.stopWords.has(lower) && !rules.singleFillers.has(lower);
    if (isDouble || (isCandidate && seen.has(lower))) {
      out.push({ from: from + m.index, to: from + m.index + word.length, kind: 'repeat', word });
    }
    if (isCandidate) seen.add(lower);
    prevLower = lower;
    prevEnd = m.index + word.length;
  }
}

/**
 * Find style issues in `text`, sorted by `from`.
 *
 * With `from`/`to`, only issues overlapping that range are returned, but the
 * scan still covers whole paragraphs so repeat counts are complete.
 */
export function styleIssues(text: string, opts: StyleOptions = {}): Issue[] {
  const compiled = getCompiled(opts.rules ?? DEFAULT_RULES);
  const masked = maskCode(text);
  const hasRange = opts.from !== undefined || opts.to !== undefined;
  const range = hasRange ? snapToParagraphs(text, opts.from ?? 0, opts.to ?? text.length) : { from: 0, to: text.length };

  const wants = (kind: IssueKind): boolean => !opts.kinds || opts.kinds.includes(kind);
  const custom = customPhrases(opts.custom);
  const lists = custom ? [...compiled.phrases, custom] : compiled.phrases;
  const issues: Issue[] = [];
  for (const list of lists) if (wants(list.kind)) scanPhrases(masked, range.from, range.to, list, issues);
  if (wants('repeat')) scanRepeats(masked, range.from, range.to, compiled, issues);
  issues.sort((a, b) => a.from - b.from || a.to - b.to);

  if (!hasRange) return issues;
  const lo = opts.from ?? 0;
  const hi = opts.to ?? text.length;
  return issues.filter((i) => i.to > lo && i.from < hi);
}
