// What a right answer looks like for each assistant action (scripts/ai-eval.ts).

import type { AssistantAction } from '../src/lib/ai/prompts';

export interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

type Detect = (text: string) => string;

const words = (s: string): string[] => s.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
const sorted = (xs: Iterable<string>): string => [...xs].sort().join(' | ');
const all = (re: RegExp, s: string, group = 0): string[] => [...s.matchAll(re)].map((m) => m[group]!);

const PREAMBLE_RE = /^(sure|certainly|of course|okay|ok|here(?:'s| is| are)|below is|the (?:corrected|revised|translated|shortened)|voici|voilà|hier ist|claro|aquí (?:está|tienes)|ecco|certo)\b/i;
const TAGS_RE = /<\/?(text|think|thinking)>/i;

/** Margin's own syntax, which answers must keep intact. */
export function features(text: string) {
  const code = all(/```[\s\S]*?```/g, text);
  const prose = text.replace(/```[\s\S]*?```/g, '');
  return {
    wikilinks: sorted(all(/\[\[([^\]|]+)/g, prose, 1)),
    embeds: sorted(prose.split('\n').filter((l) => /^\/\S/.test(l.trim())).map((l) => l.trim())),
    urls: sorted(all(/https?:\/\/[^\s)>\]]+/g, prose)),
    hashtags: sorted(new Set(all(/(?:^|\s)#([\p{L}\p{N}_-]*[\p{L}][\p{L}\p{N}_-]*)/gu, prose, 1).map((t) => t.toLowerCase()))),
    code: code.join('\n'),
    tableRows: String(prose.split('\n').filter((l) => /^\s*\|/.test(l)).length),
    tasks: String(all(/^\s*[-*+] \[[ xX]\]/gm, prose).length),
  };
}

type Feature = keyof ReturnType<typeof features>;
const KEEP_ALL: Feature[] = ['wikilinks', 'embeds', 'urls', 'hashtags', 'code', 'tableRows', 'tasks'];
const NO_INVENTION: Feature[] = ['wikilinks', 'embeds', 'urls'];

function keeps(input: string, output: string, which: Feature[]): Check {
  const a = features(input);
  const b = features(output);
  const lost = which.filter((f) => a[f] !== b[f]).map((f) => `${f}: “${a[f]}” → “${b[f]}”`);
  return { name: 'keeps Margin syntax', ok: lost.length === 0, detail: lost.join('; ') };
}

function invents(input: string, output: string): Check {
  const a = features(input);
  const b = features(output);
  const added = NO_INVENTION.flatMap((f) => b[f].split(' | ').filter((x) => x && !a[f].split(' | ').includes(x)).map((x) => `${f}: ${x}`));
  return { name: 'invents no links or blocks', ok: added.length === 0, detail: added.join('; ') };
}

function overlap(a: string, b: string): number {
  const counts = new Map<string, number>();
  for (const w of words(a)) counts.set(w, (counts.get(w) ?? 0) + 1);
  let shared = 0;
  for (const w of words(b)) {
    const n = counts.get(w) ?? 0;
    if (n > 0) { shared++; counts.set(w, n - 1); }
  }
  return shared / Math.max(1, Math.max(words(a).length, words(b).length));
}

function ratio(name: string, input: string, output: string, min: number, max: number): Check {
  const r = words(output).length / Math.max(1, words(input).length);
  return { name, ok: r >= min && r <= max, detail: `${words(input).length} → ${words(output).length} words (${r.toFixed(2)}×)` };
}

const LANG_CODES: Record<string, string> = { English: 'en', Deutsch: 'de', Français: 'fr', Español: 'es', Italiano: 'it' };

/** Whether `text` is in `language` (a TRANSLATE_TO name). */
export function inLanguage(text: string, language: string, detect: Detect, source = ''): Check {
  const name = `in ${language}`;
  const kana = /[぀-ヿ]/u.test(text);
  if (language === '日本語') return { name, ok: kana, detail: kana ? '' : 'no kana' };
  if (language === '中文') {
    const han = (text.match(/\p{Script=Han}/gu) ?? []).length;
    return { name, ok: han > 3 && !kana, detail: `${han} Han characters${kana ? ', with kana' : ''}` };
  }
  if (language === '한국어') return { name, ok: /\p{Script=Hangul}/u.test(text), detail: 'no Hangul' };
  if (language === 'Português') {
    const hits = words(text).filter((w) => ['não', 'que', 'uma', 'um', 'de', 'do', 'da', 'em', 'para', 'com', 'os', 'as', 'é', 'à', 'ao'].includes(w)).length;
    const pt = /ção|ões|ão\b|ê|õ|á|ç/u.test(text);
    return { name, ok: hits >= 3 || (hits >= 2 && pt), detail: `${hits} Portuguese words` };
  }
  const want = LANG_CODES[language]!;
  const got = detect(text);
  // Detection needs a few function words; a very short answer can't be judged.
  if (got !== want && words(text).length < 12) return { name, ok: true, detail: 'too short to judge' };
  // With too few function words the detector falls back to English: then the
  // text must at least have changed from the original (titles, lists, names).
  if (got === 'en' && want !== 'en' && source && overlap(source, text) < 0.6) {
    return { name, ok: true, detail: 'translated (too few common words to detect the language)' };
  }
  return { name, ok: got === want, detail: `detected ${got}` };
}

function common(input: string, output: string): Check[] {
  const first = output.trim().split('\n')[0] ?? '';
  const trimmed = output.trim();
  return [
    { name: 'answers', ok: trimmed.length > 0, detail: 'empty answer' },
    { name: 'no preamble', ok: !PREAMBLE_RE.test(first), detail: first.slice(0, 60) },
    { name: 'not wrapped in a code fence', ok: !trimmed.startsWith('```') || input.trim().startsWith('```'), detail: '' },
    // Wrapped = one quotation around the whole answer (dialogue that opens and closes a paragraph is fine).
    { name: 'not wrapped in quotes', ok: !/^["“][^"“”]*["”]$/.test(trimmed) || /^["“]/.test(input.trim()), detail: '' },
    { name: 'no tags or reasoning', ok: !TAGS_RE.test(output), detail: '' },
  ];
}

function sameLanguage(input: string, output: string, detect: Detect): Check {
  const a = detect(input);
  const b = detect(output);
  const judged = words(output).length >= 12 && words(input).length >= 12;
  return { name: 'same language', ok: !judged || a === b, detail: `${a} → ${b}` };
}

/** Everything that should hold for `action` turning `input` into `output`. */
export function checkAnswer(action: AssistantAction, input: string, output: string, detect: Detect): Check[] {
  const checks = common(input, output);
  switch (action.id) {
    case 'proofread': {
      const o = overlap(input, output);
      checks.push(keeps(input, output, KEEP_ALL), sameLanguage(input, output, detect),
        { name: 'changes little', ok: o >= 0.75, detail: `${Math.round(o * 100)}% of words kept` });
      break;
    }
    case 'shorten':
      checks.push(ratio('shorter', input, output, 0.15, 0.95), invents(input, output), sameLanguage(input, output, detect));
      break;
    case 'simplify':
      checks.push(ratio('similar length', input, output, 0.4, 1.4), keeps(input, output, ['wikilinks', 'embeds', 'urls', 'code']), sameLanguage(input, output, detect));
      break;
    case 'rewrite':
    case 'clarify':
      checks.push(ratio('similar length', input, output, 0.5, 1.5), keeps(input, output, ['wikilinks', 'embeds', 'urls', 'code']), invents(input, output), sameLanguage(input, output, detect));
      break;
    case 'paraphrase': {
      const o = overlap(input, output);
      checks.push(ratio('similar length', input, output, 0.5, 1.6), keeps(input, output, ['wikilinks', 'embeds', 'urls', 'code']), invents(input, output), sameLanguage(input, output, detect),
        { name: 'in other words', ok: o < 0.85, detail: `${Math.round(o * 100)}% of words kept` });
      break;
    }
    case 'concise':
      checks.push(ratio('not longer', input, output, 0.25, 1.0), invents(input, output), sameLanguage(input, output, detect));
      break;
    case 'formal': {
      const contractions = (output.match(/\b\w+(?:n't|'re|'ll|'ve|'m|n’t|’re|’ll|’ve|’m)\b/gi) ?? []).length;
      checks.push(ratio('similar length', input, output, 0.5, 1.8), keeps(input, output, ['wikilinks', 'embeds', 'urls', 'code']), sameLanguage(input, output, detect),
        { name: 'no contractions', ok: contractions === 0, detail: `${contractions} contractions` });
      break;
    }
    case 'tone':
      checks.push(ratio('similar length', input, output, 0.4, 2.0), keeps(input, output, ['wikilinks', 'embeds', 'urls', 'code']), sameLanguage(input, output, detect));
      break;
    case 'translate':
      checks.push(inLanguage(output, action.language, detect, input), keeps(input, output, KEEP_ALL));
      break;
    case 'summarize': {
      const n = words(output).length;
      const max = Math.max(70, Math.round(words(input).length * 0.7));
      checks.push({ name: 'brief', ok: n >= 3 && n <= max, detail: `${n} words (max ${max})` }, invents(input, output), sameLanguage(input, output, detect));
      break;
    }
    case 'continue': {
      const n = words(output).length;
      const inWords = words(input);
      const outText = words(output).join(' ');
      const repeats = inWords.some((_, i) => i + 12 <= inWords.length && outText.includes(inWords.slice(i, i + 12).join(' ')));
      checks.push({ name: 'adds a paragraph', ok: n >= 15 && n <= 500, detail: `${n} words` },
        { name: 'doesn’t repeat the text', ok: !repeats, detail: '' }, invents(input, output), sameLanguage(input, output, detect));
      break;
    }
    case 'ask':
      if (/title/i.test(action.instruction)) {
        const rest = output.trim().split('\n').slice(1).join('\n');
        checks.push({ name: 'adds a heading on top', ok: /^#{1,6} \S/.test(output.trim()), detail: output.trim().split('\n')[0] ?? '' },
          { name: 'keeps the text', ok: overlap(input, rest) >= 0.7, detail: `${Math.round(overlap(input, rest) * 100)}%` });
      } else {
        const bullets = output.split('\n').filter((l) => /^\s*[-*•] \S/.test(l)).length;
        checks.push({ name: 'a bulleted list', ok: bullets >= 2, detail: `${bullets} bullets` }, invents(input, output));
      }
      break;
  }
  return checks;
}
