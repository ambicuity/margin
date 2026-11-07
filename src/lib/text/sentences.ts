/** Sentence bounds for Focus mode (editor/extensions/focusMode.ts), from the prototype's `focusRange`. */

const SENTENCE_RE = /[^.!?…]*(?:[.!?…]+["”’)\]]*|$)\s*/g;

/** `[from, to]` of the sentence around `offset` in `para` (which may span lines). */
export function sentenceWithin(para: string, offset: number): [number, number] | null {
  const re = new RegExp(SENTENCE_RE.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(para)) && match[0]) {
    const end = match.index + match[0].length;
    if (offset < end || end >= para.length) {
      return [match.index, match.index + match[0].trimEnd().length];
    }
  }
  return null;
}
