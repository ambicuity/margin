/** Focus-mode range computation ported verbatim from the prototype `focusRange`. */

export type FocusMode = 'sentence' | 'paragraph';

const SENTENCE_RE = /[^.!?…]*(?:[.!?…]+["”’)\]]*|$)\s*/g;

function sentenceWithin(para: string, offset: number): [number, number] | null {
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

/** `[from, to]` of the line (paragraph mode) or sentence (sentence mode) around `caret`. */
export function focusRange(text: string, caret: number, mode: FocusMode): [number, number] {
  const lineStart = text.lastIndexOf('\n', caret - 1) + 1;
  const newline = text.indexOf('\n', caret);
  const lineEnd = newline < 0 ? text.length : newline;
  if (mode === 'paragraph') return [lineStart, lineEnd];
  const sentence = sentenceWithin(text.slice(lineStart, lineEnd), caret - lineStart);
  if (!sentence) return [lineStart, lineEnd];
  return [lineStart + sentence[0], lineStart + sentence[1]];
}
