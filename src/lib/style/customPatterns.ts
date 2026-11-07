// The writer's own Style Check entries: words and phrases, /regular expressions/,
// and -exceptions (a leading minus) that silence any mark they cover.

import { compilePhrases, phraseSpans, regexSpans, type Span } from './phrases';
import { t } from '../../i18n';

export interface PatternError {
  pattern: string;
  message: string;
}

interface Matcher {
  spans(text: string, from: number, to: number): Span[];
}

export interface CompiledCustom {
  include: Matcher[];
  exclude: Matcher[];
  errors: PatternError[];
}

const ENTRY_START_RE = /^\s*-?\s*$/;
/** `/body/` or `/body/flags`. */
const REGEX_ENTRY_RE = /^\/(.+)\/([a-z]*)$/s;
const isRegex = (entry: string): boolean => REGEX_ENTRY_RE.test(entry);
/** Always: every match, Unicode, case-insensitive, ^ and $ per line. `s` may be added. */
const BASE_FLAGS = 'gimu';
const ALLOWED_FLAGS = /^[imsu]*$/;

/**
 * A repeat inside a repeated group, like `(a+)+`: on text that almost matches,
 * such a pattern can take minutes and freeze the editor.
 */
export function hasNestedRepeat(source: string): boolean {
  const groups: boolean[] = [];
  let inClass = false;
  const markParent = (): void => { if (groups.length) groups[groups.length - 1] = true; };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!;
    if (ch === '\\') { i++; continue; }
    if (inClass) { if (ch === ']') inClass = false; continue; }
    if (ch === '[') { inClass = true; continue; }
    if (ch === '(') { groups.push(false); continue; }
    if (ch === ')') {
      const repeatsInside = groups.pop() ?? false;
      const repeated = /^(?:[+*]|\{\d+,\d*\})/.test(source.slice(i + 1));
      if (repeatsInside && repeated) return true;
      if (repeatsInside || repeated) markParent();
      continue;
    }
    if (ch === '+' || ch === '*' || (ch === '{' && /^\{\d+,\d*\}/.test(source.slice(i)))) markParent();
  }
  return false;
}

/**
 * Split the Settings text into entries at commas and new lines, except inside
 * `/…/` (a regex may contain commas, and `\/` is an escaped slash).
 */
export function splitPatternList(text: string): string[] {
  const out: string[] = [];
  let current = '';
  let inRegex = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inRegex && ch === '\\') {
      current += ch + (text[i + 1] ?? '');
      i++;
      continue;
    }
    if (inRegex && ch === '\n') {
      // A regex left open ends with its line.
      inRegex = false;
      out.push(current);
      current = '';
      continue;
    }
    if (ch === '/' && (inRegex || ENTRY_START_RE.test(current))) {
      // A slash opens a regex only at the start of an entry ("and/or" is a word).
      inRegex = !inRegex;
    } else if (!inRegex && (ch === ',' || ch === '\n')) {
      out.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  out.push(current);
  return out.map((e) => e.trim()).filter(Boolean);
}

function compileRegex(entry: string): { matcher?: Matcher; error?: string } {
  const [, source = '', flags = ''] = REGEX_ENTRY_RE.exec(entry) ?? [];
  if (!ALLOWED_FLAGS.test(flags)) return { error: t('Not a valid pattern') };
  if (hasNestedRepeat(source)) return { error: t('A repeat inside a repeat can freeze Margin; simplify the pattern') };
  let regex: RegExp;
  try {
    regex = new RegExp(source, BASE_FLAGS + (flags.includes('s') ? 's' : ''));
  } catch (error) {
    return { error: error instanceof Error ? error.message : t('Not a valid pattern') };
  }
  if (regex.test('')) return { error: t('Matches empty text, so it would mark nothing useful') };
  return { matcher: { spans: (text, from, to) => regexSpans(regex, text, from, to) } };
}

function phraseMatcher(words: string[]): Matcher | null {
  const regex = compilePhrases(words);
  return regex ? { spans: (text, from, to) => phraseSpans(regex, text, from, to) } : null;
}

function compileSide(entries: string[], errors: PatternError[], prefix: string): Matcher[] {
  const matchers: Matcher[] = [];
  const words: string[] = [];
  for (const entry of entries) {
    if (!isRegex(entry)) {
      words.push(entry);
      continue;
    }
    const { matcher, error } = compileRegex(entry);
    if (matcher) matchers.push(matcher);
    else errors.push({ pattern: prefix + entry, message: error ?? t('Not a valid pattern') });
  }
  const phrases = phraseMatcher(words);
  return phrases ? [phrases, ...matchers] : matchers;
}

export function compileCustom(entries: readonly string[]): CompiledCustom {
  const errors: PatternError[] = [];
  const includes = entries.filter((e) => !e.startsWith('-'));
  const excludes = entries.filter((e) => e.startsWith('-')).map((e) => e.slice(1).trim()).filter(Boolean);
  return { include: compileSide(includes, errors, ''), exclude: compileSide(excludes, errors, '-'), errors };
}

let cache: { key: string; compiled: CompiledCustom } | null = null;

/** Compiled once per distinct entry list (the writer rarely has more than one). */
export function customFor(entries: readonly string[] | undefined): CompiledCustom | null {
  if (!entries?.length) return null;
  const key = entries.join('\u0000');
  if (cache?.key !== key) cache = { key, compiled: compileCustom(entries) };
  return cache.compiled;
}

/** Whether any exception span covers `[from, to)`. */
export function isExcepted(exceptions: readonly Span[], from: number, to: number): boolean {
  return exceptions.some((e) => e.from <= from && to <= e.to);
}
