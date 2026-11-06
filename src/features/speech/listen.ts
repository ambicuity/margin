// Listen: reads the selection or the document aloud with the Mac's voices
// (Web Speech, on-device). Markdown is stripped so the voice reads words, and
// each paragraph is its own utterance so long texts are never cut off.

const FENCE_RE = /^\s*(```|~~~)/;
const RULE_RE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const INLINE: [RegExp, string | ((...groups: string[]) => string)][] = [
  [/!\[([^\]]*)\]\([^)]*\)/g, '$1'],
  [/\[([^\]]+)\]\([^)]*\)/g, '$1'],
  [/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, name: string, shown?: string) => shown ?? name],
  [/`([^`]*)`/g, '$1'],
  [/(\*\*|__)(.+?)\1/g, '$2'],
  [/(\*|_)(.+?)\1/g, '$2'],
  [/~~(.+?)~~/g, '$1'],
];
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
    if (inFence || RULE_RE.test(raw)) continue;
    let line = raw.replace(LINE_PREFIX_RE, '');
    for (const [re, to] of INLINE) line = typeof to === 'string' ? line.replace(re, to) : line.replace(re, to);
    line = line.trim();
    if (line) out.push(line);
  }
  return out;
}

let active = false;

export const isListening = (): boolean => active;

const supported = (): boolean => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

/** Starts reading `markdown` aloud in `lang` (e.g. 'de'); false when there is nothing to read or no speech. */
export function listen(markdown: string, lang: string): boolean {
  if (!supported()) return false;
  const paragraphs = speakable(markdown);
  if (paragraphs.length === 0) return false;
  speechSynthesis.cancel();
  const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase())) ?? null;
  active = true;
  paragraphs.forEach((text, i) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.voice = voice;
    if (i === paragraphs.length - 1) utterance.onend = () => { active = false; };
    speechSynthesis.speak(utterance);
  });
  return true;
}

export function stopListening(): void {
  active = false;
  if (supported()) speechSynthesis.cancel();
}
