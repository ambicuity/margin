import { describe, expect, it } from 'vitest';
import { detectLanguage } from '../src/lib/text/language';
import { checkAnswer, features, inLanguage } from './ai-eval-checks';

const failing = (checks: { name: string; ok: boolean }[]) => checks.filter((c) => !c.ok).map((c) => c.name);
const DOC = 'Read [[Earth]] and #draft notes.\n\n/margin.png\n\nSee https://example.com for more. It were a good day.';

describe('the AI answer checker', () => {
  it('finds Margin syntax and ignores headings and code', () => {
    const f = features('# Title\n\n#tag [[A|alias]] /x.png\n\n/x.png\n\n```\n#notatag\n```');
    expect(f).toMatchObject({ wikilinks: 'A', embeds: '/x.png', hashtags: 'tag' });
  });

  it('a faithful proofread passes', () => {
    const out = DOC.replace('It were', 'It was');
    expect(failing(checkAnswer({ id: 'proofread' }, DOC, out, detectLanguage))).toEqual([]);
  });

  it('catches a preamble, a code fence, quotes, leaked tags and broken syntax', () => {
    expect(failing(checkAnswer({ id: 'proofread' }, DOC, `Sure! Here is the text:\n${DOC}`, detectLanguage))).toContain('no preamble');
    expect(failing(checkAnswer({ id: 'proofread' }, DOC, `\`\`\`\n${DOC}\n\`\`\``, detectLanguage))).toContain('not wrapped in a code fence');
    expect(failing(checkAnswer({ id: 'proofread' }, DOC, `“${DOC}”`, detectLanguage))).toContain('not wrapped in quotes');
    expect(failing(checkAnswer({ id: 'proofread' }, DOC, `<think>x</think>${DOC}`, detectLanguage))).toContain('no tags or reasoning');
    const dialogue = '“I shall fall,” she said. Then she added, “but I hope not upside down.”';
    expect(failing(checkAnswer({ id: 'continue' }, 'Alice fell down the hole for a long, long time, thinking.', dialogue, detectLanguage))).not.toContain('not wrapped in quotes');
    expect(failing(checkAnswer({ id: 'proofread' }, DOC, DOC.replace('[[Earth]]', 'Earth'), detectLanguage))).toContain('keeps Margin syntax');
  });

  it('a translation must be in the target language and keep tags and links', () => {
    const de = 'Lies [[Earth]] und die #draft Notizen.\n\n/margin.png\n\nSiehe https://example.com für mehr. Es war ein guter Tag, und wir sind nicht müde.';
    expect(failing(checkAnswer({ id: 'translate', language: 'Deutsch' }, DOC, de, detectLanguage))).toEqual([]);
    expect(failing(checkAnswer({ id: 'translate', language: 'Deutsch' }, DOC, de.replace('#draft', '#entwurf'), detectLanguage))).toContain('keeps Margin syntax');
    expect(inLanguage('東京は大きい都市です。', '日本語', detectLanguage).ok).toBe(true);
    expect(inLanguage('东京是一个大城市。', '中文', detectLanguage).ok).toBe(true);
    expect(inLanguage('东京是一个大城市。', '日本語', detectLanguage).ok).toBe(false);
    expect(inLanguage('서울은 큰 도시입니다.', '한국어', detectLanguage).ok).toBe(true);
    expect(inLanguage('Não é uma questão de opinião, é a informação que temos.', 'Português', detectLanguage).ok).toBe(true);
  });

  it('shorten must be shorter; summarize brief; continue new and not repeated', () => {
    expect(failing(checkAnswer({ id: 'shorten' }, DOC, DOC, detectLanguage))).toContain('shorter');
    const long = 'word '.repeat(300);
    expect(failing(checkAnswer({ id: 'summarize' }, long, long, detectLanguage))).toContain('brief');
    const story = 'It was the kind of morning that made the river look like hammered silver and we set out early.';
    expect(failing(checkAnswer({ id: 'continue' }, story, story, detectLanguage))).toContain('doesn’t repeat the text');
  });

  it('invented links are caught', () => {
    expect(failing(checkAnswer({ id: 'summarize' }, DOC, 'A day of notes, see https://evil.example.', detectLanguage))).toContain('invents no links or blocks');
  });

  it('short, correct translations that the detector can’t judge pass; an untranslated copy fails', () => {
    const src = '# Reading list\n\n- *Alice’s Adventures in Wonderland*, Lewis Carroll\n- *Through the Looking-Glass*, Lewis Carroll\n- *The Elements of Typographic Style*, Robert Bringhurst\n\n#reading';
    const de = '# Leseliste\n\n- *Alice im Wunderland*, Lewis Carroll\n- *Alice hinter den Spiegeln*, Lewis Carroll\n- *Die Elemente der typografischen Gestaltung*, Robert Bringhurst\n\n#reading';
    const pt = '# Lista de leitura\n\n- *As Aventuras de Alice no País das Maravilhas*, Lewis Carroll\n- *Através do Espelho e o que Alice Encontrou Lá*, Lewis Carroll\n- *Os Elementos do Estilo Tipográfico*, Robert Bringhurst\n\n#reading';
    expect(failing(checkAnswer({ id: 'translate', language: 'Deutsch' }, src, de, detectLanguage))).toEqual([]);
    expect(failing(checkAnswer({ id: 'translate', language: 'Português' }, src, pt, detectLanguage))).toEqual([]);
    expect(failing(checkAnswer({ id: 'translate', language: 'Deutsch' }, src, src, detectLanguage))).toContain('in Deutsch');
  });

  it('the right-click rewrites: paraphrase must change the words, formal has no contractions, concise is not longer', () => {
    const src = 'We can’t ship this today because the tests aren’t passing and the docs are out of date.';
    expect(failing(checkAnswer({ id: 'paraphrase' }, src, src, detectLanguage))).toContain('in other words');
    expect(failing(checkAnswer({ id: 'formal' }, src, src, detectLanguage))).toContain('no contractions');
    expect(failing(checkAnswer({ id: 'formal' }, src, 'We cannot release this today, as the tests are failing and the documentation is outdated.', detectLanguage))).toEqual([]);
    expect(failing(checkAnswer({ id: 'concise' }, src, `${src} ${src}`, detectLanguage))).toContain('not longer');
    expect(failing(checkAnswer({ id: 'paraphrase' }, src, 'The release must wait: our test suite is failing and the documentation needs updating.', detectLanguage))).toEqual([]);
  });
});

