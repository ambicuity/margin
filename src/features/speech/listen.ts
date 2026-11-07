// Listen: reads the selection or the document aloud with the Mac's voices
// (Web Speech, on-device). Markdown is stripped so the voice reads words (no
// content-block paths, table pipes or tag signs), and
// each paragraph is its own utterance so long texts are never cut off.

const FENCE_RE = /^\s*(```|~~~)/;
const RULE_RE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const INLINE: [RegExp, string | ((...groups: string[]) => string)][] = [
  [/!\[([^\]]*)\]\([^)]*\)/g, '$1'],
  [/\[([^\]]+)\]\([^)]*\)/g, '$1'],
  [/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, name: string, shown?: string) => shown ?? name],
  [/`([^`]*)`/g, '$1'],
  // Emphasis only where Markdown sees it (no lookbehind: macOS 13's WebKit lacks it): not inside words (snake_case) or around spaces (2 * 3).
  [/(^|[^\p{L}\p{N}*_])(\*\*|__)(\S(?:.*?\S)?)\2(?![\p{L}\p{N}*_])/gu, '$1$3'],
  [/(^|[^\p{L}\p{N}*_])([*_])(\S(?:.*?\S)?)\2(?![\p{L}\p{N}*_])/gu, '$1$3'],
  [/~~(.+?)~~/g, '$1'],
];
/** A content-block line (`/image.png` on its own): embedded content, not words. */
const EMBED_RE = /^\s*\/\S+\s*$/;
const TABLE_SEPARATOR_RE = /^\s*\|?[\s:|-]+\|[\s:|-]*$/;
const TABLE_ROW_RE = /^\s*\|.*\|\s*$/;
const TAG_ONLY_RE = /^(\s*#[\p{L}\p{N}_/-]+)+\s*$/u;
const TAG_RE = /(^|\s)#([\p{L}\p{N}_/-]+)/gu;
const LINE_PREFIX_RE = /^\s*(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+(?:\[[ xX]\]\s+)?)/;

/** The text as paragraphs of plain words. */
export function speakable(markdown: string): string[] {
  const out: string[] = [];
  let inFence = false;
  for (const raw of markdown.split('\n')) {
    if (FENCE_RE.test(raw)) {
      inFence = !inFence;
      continue;
    }
    if (inFence || RULE_RE.test(raw) || EMBED_RE.test(raw) || TABLE_SEPARATOR_RE.test(raw) || TAG_ONLY_RE.test(raw)) continue;
    // A table row is read as its cells, not its pipes.
    let line = TABLE_ROW_RE.test(raw)
      ? raw.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).filter(Boolean).join(', ')
      : raw.replace(LINE_PREFIX_RE, '');
    line = line.replace(TAG_RE, '$1$2');
    for (const [re, to] of INLINE) line = typeof to === 'string' ? line.replace(re, to) : line.replace(re, to);
    line = line.trim();
    if (line) out.push(line);
  }
  return out;
}

let active = false;
/** Bumped by every listen and stop, so a cancelled reading's late events change nothing. */
let reading = 0;

export const isListening = (): boolean => active;

const supported = (): boolean => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

/** Starts reading `markdown` aloud in `lang` (e.g. 'de'); false when there is nothing to read or no speech. */
export function listen(markdown: string, lang: string): boolean {
  if (!supported()) return false;
  const paragraphs = speakable(markdown);
  if (paragraphs.length === 0) return false;
  speechSynthesis.cancel();
  const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase())) ?? null;
  const id = ++reading;
  active = true;
  const end = (): void => { if (reading === id) active = false; };
  // A paragraph that fails ends the reading: the queued ones are cancelled with it.
  const fail = (): void => {
    if (reading !== id) return;
    reading++;
    active = false;
    speechSynthesis.cancel();
  };
  paragraphs.forEach((text, i) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.voice = voice;
    if (i === paragraphs.length - 1) utterance.onend = end;
    // Any failed paragraph ends the reading (the rest is cancelled with it).
    utterance.onerror = fail;
    speechSynthesis.speak(utterance);
  });
  return true;
}

export function stopListening(): void {
  reading++;
  active = false;
  if (supported()) speechSynthesis.cancel();
}
