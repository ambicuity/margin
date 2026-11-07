import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isListening, listen, speakable, stopListening } from './listen';

describe('speakable', () => {
  it('reads the words, not the Markdown', () => {
    expect(speakable('# Title\n\nSome **bold** and _italic_ text with a [link](https://x.y) and `code`.\n\n- item one\n- [ ] task\n\n![a picture](p.png)'))
      .toEqual(['Title', 'Some bold and italic text with a link and code.', 'item one', 'task', 'a picture']);
  });

  it('skips content-block lines; reads table rows as their cells; skips tag-only lines', () => {
    const doc = 'Intro.\n\n/margin.png\n/Earth.md\n\n| Chapter | Words |\n|---|--:|\n| 1 | 2,183 |\n\nA #draft about #work.\n\n#guide #notes';
    expect(speakable(doc)).toEqual(['Intro.', 'Chapter, Words', '1, 2,183', 'A draft about work.']);
  });

  it('reads a wikilink by its shown name', () => {
    expect(speakable('See [[Earth]] and [[Research/Mars|the red planet]].')).toEqual(['See Earth and the red planet.']);
  });

  it('underscores inside words and spaced stars are not emphasis', () => {
    expect(speakable('Use snake_case_name and 2 * 3 * 4 here, but _this_ is *emphasis*.')).toEqual(['Use snake_case_name and 2 * 3 * 4 here, but this is emphasis.']);
  });

  it('skips code blocks, rules and empty lines', () => {
    expect(speakable('Before.\n\n```js\nconst x = 1;\n```\n\n---\n\nAfter.')).toEqual(['Before.', 'After.']);
  });
});

describe('listen', () => {
  const spoken: { text: string; lang: string }[] = [];
  let cancel: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    spoken.length = 0;
    cancel = vi.fn();
    class FakeUtterance { lang = ''; voice = null; onend: (() => void) | null = null; constructor(public text: string) {} }
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('speechSynthesis', {
      speak: (u: { text: string; lang: string }) => spoken.push({ text: u.text, lang: u.lang }),
      cancel,
      getVoices: () => [{ lang: 'de-DE', name: 'Anna' }, { lang: 'en-US', name: 'Samantha' }],
    });
  });
  afterEach(() => { stopListening(); vi.unstubAllGlobals(); });

  it('queues one utterance per paragraph, in the document language', () => {
    expect(listen('Hallo Welt.\n\nZweiter Absatz.', 'de')).toBe(true);
    expect(spoken).toEqual([{ text: 'Hallo Welt.', lang: 'de' }, { text: 'Zweiter Absatz.', lang: 'de' }]);
    expect(isListening()).toBe(true);
    stopListening();
    expect(cancel).toHaveBeenCalled();
    expect(isListening()).toBe(false);
  });

  it('a stopped reading’s late “end” doesn’t end a new one; an error ends it', () => {
    const utterances: { onend: (() => void) | null; onerror: (() => void) | null }[] = [];
    const cancel = vi.fn();
    vi.stubGlobal('speechSynthesis', {
      speak: (u: { onend: (() => void) | null; onerror: (() => void) | null }) => utterances.push(u),
      cancel, getVoices: () => [],
    });
    listen('One.\n\nTwo.', 'en');
    const first = utterances.slice();
    listen('Three.', 'en');
    first.forEach((u) => u.onend?.());
    expect(isListening()).toBe(true);
    cancel.mockClear();
    utterances.at(-1)!.onerror?.();
    expect(isListening()).toBe(false);
    // The rest of that reading is dropped too: nothing keeps speaking after Listen says it stopped.
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('nothing to read, nothing spoken', () => {
    expect(listen('```\ncode\n```', 'en')).toBe(false);
    expect(spoken).toEqual([]);
  });
});
