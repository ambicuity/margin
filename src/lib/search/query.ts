// The library's search language: words (all must appear), "exact phrases",
// -exclusions, OR, name:, #tag, NEAR(a, b, n) and [ ] / [x] tasks.
// Malformed syntax degrades to plain words; nothing here throws.

export interface SearchDoc {
  name: string;
  text: string;
  /** Lower-case tags (hashtags and tags set on the file). */
  tags: readonly string[];
}

type Term =
  | { kind: 'text'; value: string; field: 'any' | 'name' }
  | { kind: 'tag'; value: string }
  | { kind: 'task'; done: boolean }
  | { kind: 'near'; a: string; b: string; distance: number }
  | { kind: 'or'; options: Clause[] };

interface Clause {
  term: Term;
  negated: boolean;
}

export interface CompiledQuery {
  isEmpty: boolean;
  matches(doc: SearchDoc): boolean;
}

const NEAR_DEFAULT = 10;
const OPEN_TASK_RE = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[ \]/m;
const DONE_TASK_RE = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\[[xX]\]/m;
const WORD_RE = /[\p{L}\p{N}][\p{L}\p{M}\p{N}'’_-]*/gu;
const NEAR_RE = /^near\(([^)]*)\)/i;
const TAG_RE = /^#([\p{L}\p{N}_][\p{L}\p{N}_/-]*)/u;

const squash = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();

type Token = Clause | 'OR';

/** Reads one token at `i`; returns it (or null to skip) and the next index. */
function readToken(q: string, start: number): { token: Token | null; next: number } {
  let i = start;
  let negated = false;
  if (q[i] === '-' && i + 1 < q.length && !/\s/.test(q[i + 1]!)) {
    negated = true;
    i += 1;
  }
  const rest = q.slice(i);
  const clause = (term: Term, next: number) => ({ token: { term, negated }, next });

  const task = /^\[([ xX])\]/.exec(rest);
  if (task) return clause({ kind: 'task', done: task[1] !== ' ' }, i + 3);

  const near = NEAR_RE.exec(rest);
  if (near) {
    const [a, b, n] = near[1]!.split(',').map((s) => s.trim());
    const distance = Number.parseInt(n ?? '', 10);
    if (a && b) return clause({ kind: 'near', a: a.toLowerCase(), b: b.toLowerCase(), distance: distance > 0 ? distance : NEAR_DEFAULT }, i + near[0].length);
  }
  if (/^near\(/i.test(rest) && !near) return { token: null, next: i + 5 }; // unclosed: read what follows as words

  const tag = TAG_RE.exec(rest);
  if (tag) return clause({ kind: 'tag', value: tag[1]!.toLowerCase() }, i + tag[0].length);

  let field: 'any' | 'name' = 'any';
  if (/^name:/i.test(rest)) {
    field = 'name';
    i += 5;
  }
  if (q[i] === '"') {
    const close = q.indexOf('"', i + 1);
    const phrase = close > i ? squash(q.slice(i + 1, close)) : '';
    if (phrase) return clause({ kind: 'text', value: phrase, field }, close + 1);
    if (close > i) return { token: null, next: close + 1 }; // "" or "  ": nothing to look for
    i += 1; // unclosed quote: ignore it
  }
  let end = i;
  while (end < q.length && !/\s/.test(q[end]!)) end += 1;
  const word = q.slice(i, end);
  if (!negated && field === 'any' && word === 'OR') return { token: 'OR', next: end };
  if (!word || word === '-') return { token: null, next: Math.max(end, start + 1) };
  return clause({ kind: 'text', value: word.toLowerCase(), field }, end);
}

function tokenize(query: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < query.length) {
    if (/\s/.test(query[i]!)) {
      i += 1;
      continue;
    }
    const { token, next } = readToken(query, i);
    if (token) tokens.push(token);
    i = next;
  }
  return tokens;
}

/** Joins `a OR b OR c` into one clause; a dangling OR is dropped. */
function group(tokens: Token[]): Clause[] {
  const clauses: Clause[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token === 'OR') {
      const next = tokens[i + 1];
      const prev = clauses.pop();
      if (!prev || !next || next === 'OR') {
        if (prev) clauses.push(prev);
        continue;
      }
      const options = prev.term.kind === 'or' && !prev.negated ? [...prev.term.options, next] : [prev, next];
      clauses.push({ term: { kind: 'or', options }, negated: false });
      i += 1;
      continue;
    }
    clauses.push(token);
  }
  return clauses;
}

/** What every query needs from a document's text, worked out once per text. */
interface Derived {
  text: string;
  docName: string;
  all: string;
  name: string;
  words?: string[];
}

interface Prepared {
  doc: SearchDoc;
  derived: Derived;
}

/** Typing in the palette re-runs the query over the whole library: keep each document's lowercased text. */
const derivedOf = new WeakMap<SearchDoc, Derived>();

function prepare(doc: SearchDoc): Prepared {
  let derived = derivedOf.get(doc);
  if (!derived || derived.text !== doc.text || derived.docName !== doc.name) {
    derived = { text: doc.text, docName: doc.name, all: squash(`${doc.name} ${doc.text}`), name: squash(doc.name) };
    derivedOf.set(doc, derived);
  }
  return { doc, derived };
}

function wordsOf(p: Prepared): string[] {
  p.derived.words ??= (p.doc.text.toLowerCase().match(WORD_RE) ?? []);
  return p.derived.words;
}

function isNear(p: Prepared, a: string, b: string, distance: number): boolean {
  let lastA = -Infinity;
  let lastB = -Infinity;
  const words = wordsOf(p);
  for (let i = 0; i < words.length; i++) {
    if (a === b) {
      // NEAR(rome, rome): two occurrences within the distance.
      if (words[i] !== a) continue;
      if (i - lastA <= distance) return true;
      lastA = i;
      continue;
    }
    if (words[i] === a) lastA = i;
    if (words[i] === b) lastB = i;
    if ((words[i] === a || words[i] === b) && Math.abs(lastA - lastB) <= distance) return true;
  }
  return false;
}

function test(p: Prepared, term: Term): boolean {
  switch (term.kind) {
    case 'text': return (term.field === 'name' ? p.derived.name : p.derived.all).includes(term.value);
    case 'tag': return p.doc.tags.includes(term.value);
    case 'task': return (term.done ? DONE_TASK_RE : OPEN_TASK_RE).test(p.doc.text);
    case 'near': return isNear(p, term.a, term.b, term.distance);
    case 'or': return term.options.some((c) => test(p, c.term) !== c.negated);
  }
}

export function compileQuery(query: string): CompiledQuery {
  const clauses = group(tokenize(query));
  return {
    isEmpty: clauses.length === 0,
    matches: (doc) => {
      if (clauses.length === 0) return true;
      const p = prepare(doc);
      return clauses.every((c) => test(p, c.term) !== c.negated);
    },
  };
}
