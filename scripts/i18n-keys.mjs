// Every interface string Margin translates: t('…') and tn('…', '…') literals
// in src/, menu labels in commandIds.json, and tr("…") in src-tauri/src.
// Used by src/test/i18n.test.ts and by `node scripts/i18n-keys.mjs missing <lang>`.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const STR = String.raw`(['"])((?:\\.|(?!\1)[^\\])*)\1`;
const T_RE = new RegExp(String.raw`(?<![\w.])t\(\s*${STR}`, 'g');
const TN_RE = new RegExp(String.raw`(?<![\w.])tn\(\s*${STR}\s*,\s*(['"])((?:\\.|(?!\3)[^\\])*)\3`, 'g');
const NON_LITERAL_RE = /(?<![\w.])tn?\(\s*(?!['")\s])/g;
const RUST_TR_RE = /\btrf?\(\s*"((?:\\.|[^"\\])*)"/g;

const unescape = (s) => s.replace(/\\(['"\\])/g, '$1').replace(/\\n/g, '\n');

function walk(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, exts, out);
    else if (exts.some((e) => name.endsWith(e)) && !/\.test\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

/** { keys: Map<key, firstFile>, problems: string[] } */
export function collectKeys(ROOT = process.cwd()) {
  const keys = new Map();
  const problems = [];
  const add = (key, where) => { if (!keys.has(key)) keys.set(key, where); };
  for (const file of walk(join(ROOT, 'src'), ['.ts', '.tsx'])) {
    if (file.includes(`${join('src', 'i18n')}`)) continue;
    const text = readFileSync(file, 'utf8');
    const where = relative(ROOT, file);
    for (const m of text.matchAll(T_RE)) add(unescape(m[2]), where);
    for (const m of text.matchAll(TN_RE)) add(`${unescape(m[2])}|${unescape(m[4])}`, where);
    for (const m of text.matchAll(NON_LITERAL_RE)) {
      const line = text.slice(0, m.index).split('\n').length;
      problems.push(`${where}:${line} t()/tn() needs a string literal, so the text can be translated`);
    }
  }
  const registry = JSON.parse(readFileSync(join(ROOT, 'src/features/palette/commandIds.json'), 'utf8'));
  for (const g of registry.groups) add(g.label, 'commandIds.json');
  for (const c of registry.commands) add(c.label, 'commandIds.json');
  for (const file of walk(join(ROOT, 'src-tauri/src'), ['.rs'])) {
    for (const m of readFileSync(file, 'utf8').matchAll(RUST_TR_RE)) add(m[1].replace(/\\"/g, '"'), relative(ROOT, file));
  }
  return { keys, problems };
}

// The set of placeholders: a count may repeat {n} once per plural form (one in Japanese, three in Russian).
export const placeholders = (s) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(',');

if (process.argv[2] === 'missing') {
  const ROOT = fileURLToPath(new URL('..', import.meta.url));
  const lang = process.argv[3];
  const catalogue = JSON.parse(readFileSync(join(ROOT, `src/i18n/${lang}.json`), 'utf8'));
  const missing = [...collectKeys(ROOT).keys.keys()].filter((k) => !(k in catalogue));
  process.stdout.write(`${JSON.stringify(missing, null, 1)}\n`);
}
