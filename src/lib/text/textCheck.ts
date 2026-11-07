// Spelling and grammar with macOS's checker (src-tauri/src/textcheck.rs): what
// the editor sends (paragraphs with markup blanked out, so offsets stay put)
// and the calls to the app. The browser build has no checker and keeps
// WebKit's own spell checking instead.

import { maskCode, maskMarkup } from '../style/codeMask';
import { detectLanguage, type Language } from './language';

export interface TextIssue {
  /** Offsets into the paragraph. */
  from: number;
  to: number;
  kind: 'spelling' | 'grammar';
  message: string | null;
  corrections: string[];
}

export interface TextCheckTransport {
  check(items: { text: string; language: string | null }[], grammar: boolean): Promise<TextIssue[][]>;
  guesses(word: string, language: string | null): Promise<string[]>;
  learn(word: string): Promise<void>;
  ignore(word: string): Promise<void>;
}

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

function tauriTransport(): TextCheckTransport {
  const call = async <T>(cmd: string, args: Record<string, unknown>): Promise<T> => {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<T>(cmd, args);
  };
  return {
    check: (items, grammar) => call('check_texts', { items, grammar }),
    guesses: (word, language) => call('spelling_guesses', { word, language }),
    learn: (word) => call('learn_word', { word }),
    ignore: (word) => call('ignore_word', { word }),
  };
}

let override: TextCheckTransport | null | undefined;
/** Tests: a stand-in for the Mac's checker (null: none, as in a browser). */
export const setTextCheckForTests = (transport: TextCheckTransport | null | undefined): void => { override = transport; };
/** The Mac's checker, or null where there is none (the browser build). */
export const textChecker = (): TextCheckTransport | null => (override !== undefined ? override : isTauri() ? tauriTransport() : null);

const blank = (m: string): string => ' '.repeat(m.length);
const WIKILINK_RE = /\[\[[^\]\n]*\]\]/g;
const URL_RE = /\b(?:https?:\/\/|mailto:|www\.)[^\s<>()]+/gi;
const LINK_TARGET_RE = /\]\([^)\n]*\)/g;
const EMBED_LINE_RE = /^[ \t]*\/\S+[ \t]*$/gm;
const HTML_RE = /<\/?[a-zA-Z][^>\n]*>/g;

/** The text with code, links, URLs, tags, content blocks and line markup blanked (same length). */
export function maskForChecking(text: string): string {
  return maskMarkup(maskCode(text))
    .replace(WIKILINK_RE, blank)
    .replace(LINK_TARGET_RE, (m) => `]${blank(m.slice(1))}`)
    .replace(URL_RE, blank)
    .replace(EMBED_LINE_RE, blank)
    .replace(HTML_RE, blank);
}

export interface Paragraph {
  from: number;
  text: string;
}

const BREAK_RE = /\n[ \t]*\n/g;

/** The paragraphs (text between blank lines) that overlap `[from, to]`, trimmed of newlines. */
export function paragraphsIn(text: string, from: number, to: number): Paragraph[] {
  const out: Paragraph[] = [];
  let start = 0;
  const push = (end: number): void => {
    let a = start;
    let b = end;
    while (a < b && text[a] === '\n') a++;
    while (b > a && text[b - 1] === '\n') b--;
    if (b > a && b >= from && a <= to) out.push({ from: a, text: text.slice(a, b) });
  };
  BREAK_RE.lastIndex = 0;
  for (let m = BREAK_RE.exec(text); m; m = BREAK_RE.exec(text)) {
    push(m.index);
    start = m.index + m[0].length;
    if (start > to) return out;
  }
  push(text.length);
  return out;
}

/** Enough words to tell the language of a paragraph apart from the document's. */
const MIN_WORDS_TO_DETECT = 8;

/** The language to check a paragraph in: its own (with Auto and enough words), else the document's. */
export function languageFor(paragraph: string, documentLanguage: Language, auto: boolean): Language {
  if (!auto) return documentLanguage;
  const words = paragraph.match(/\p{L}+/gu)?.length ?? 0;
  return words >= MIN_WORDS_TO_DETECT ? detectLanguage(paragraph) : documentLanguage;
}
