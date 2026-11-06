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
import { customFor, isExcepted, type CompiledCustom } from './customPatterns';
import { compilePhrases, phraseSpans } from './phrases';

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

// Precompile the shipped rules at module load.
getCompiled(DEFAULT_RULES);

/** Scan `masked[from, to)` with one phrase regex, pushing issues with absolute offsets. */
function scanPhrases(masked: string, from: number, to: number, list: PhraseList, out: Issue[]): void {
  if (!list.regex) return;
  for (const span of phraseSpans(list.regex, masked, from, to)) {
    out.push({ from: span.from, to: span.to, kind: list.kind, word: span.text });
  }
}

/** The writer's own entries: custom marks, then exceptions that silence any mark they cover. */
function applyCustom(masked: string, from: number, to: number, custom: CompiledCustom | null, wantsCustom: boolean, out: Issue[]): Issue[] {
  if (!custom) return out;
  if (wantsCustom) {
    for (const matcher of custom.include) {
      for (const span of matcher.spans(masked, from, to)) out.push({ from: span.from, to: span.to, kind: 'custom', word: span.text });
    }
  }
  if (custom.exclude.length === 0) return out;
  const exceptions = custom.exclude.flatMap((m) => m.spans(masked, from, to));
  return out.filter((issue) => !isExcepted(exceptions, issue.from, issue.to));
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
  const found: Issue[] = [];
  for (const list of compiled.phrases) if (wants(list.kind)) scanPhrases(masked, range.from, range.to, list, found);
  if (wants('repeat')) scanRepeats(masked, range.from, range.to, compiled, found);
  const issues = applyCustom(masked, range.from, range.to, customFor(opts.custom), wants('custom'), found);
  issues.sort((a, b) => a.from - b.from || a.to - b.to);

  if (!hasRange) return issues;
  const lo = opts.from ?? 0;
  const hi = opts.to ?? text.length;
  return issues.filter((i) => i.to > lo && i.from < hi);
}
