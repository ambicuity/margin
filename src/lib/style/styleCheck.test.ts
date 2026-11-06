import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, rulesFor, styleIssues, type Issue } from './styleCheck';

const kinds = (issues: Issue[]) => issues.map((i) => i.kind);
const words = (text: string, issues: Issue[]) => issues.map((i) => text.slice(i.from, i.to));

describe('DEFAULT_RULES', () => {
  it('ships the prototype filler list plus the extra fillers', () => {
    const prototypeFillers = ['actually', 'really', 'very', 'just', 'so-called', 'basically', 'quite', 'simply', 'literally', 'somewhat', 'rather', 'totally', 'pretty'];
    const extra = ['honestly', 'truly', 'extremely', 'absolutely', 'definitely', 'kind of', 'sort of', 'in order to'];
    for (const f of [...prototypeFillers, ...extra]) expect(DEFAULT_RULES.fillers).toContain(f);
  });

  it('meets the minimum list sizes', () => {
    expect(DEFAULT_RULES.cliches.length).toBeGreaterThanOrEqual(40);
    expect(DEFAULT_RULES.weakVerbs.length).toBeGreaterThanOrEqual(20);
    expect(DEFAULT_RULES.redundancies.length).toBeGreaterThanOrEqual(20);
    expect(DEFAULT_RULES.stopWords).toContain('that');
    expect(DEFAULT_RULES.stopWords).toContain('down');
  });
});

describe('styleIssues: fillers', () => {
  it('flags "very" with the right offsets', () => {
    const text = 'This is very good';
    const issues = styleIssues(text);
    expect(issues).toEqual([{ from: 8, to: 12, kind: 'filler', word: 'very' }]);
  });

  it('is case-insensitive and respects word boundaries', () => {
    expect(kinds(styleIssues('Very nice'))).toEqual(['filler']);
    expect(styleIssues('everyone justified it')).toEqual([]);
  });

  it('matches multi-word fillers with flexible whitespace', () => {
    const text = 'We did it in  order\tto win';
    const issues = styleIssues(text);
    expect(issues).toHaveLength(1);
    expect(issues[0].kind).toBe('filler');
    expect(text.slice(issues[0].from, issues[0].to)).toBe('in  order\tto');
  });

  it('does not flag a filler inside backticks', () => {
    expect(styleIssues('run `very` now')).toEqual([]);
  });

  it('does not flag anything inside a fenced code block', () => {
    const text = 'Intro\n\n```js\nvery very at the end of the day\n```\n\nOutro';
    expect(styleIssues(text)).toEqual([]);
  });
});

describe('styleIssues: repeats', () => {
  it('flags the second word of an immediate double regardless of length', () => {
    const issues = styleIssues('the the cat');
    expect(issues).toEqual([{ from: 4, to: 7, kind: 'repeat', word: 'the' }]);
  });

  it('flags "is is" even though "is" is short', () => {
    expect(styleIssues('it is is fine')).toEqual([{ from: 6, to: 8, kind: 'repeat', word: 'is' }]);
  });

  it('flags a repeated 4+ letter word within the same paragraph', () => {
    const text = 'Alice walked. Alice talked.';
    const issues = styleIssues(text);
    expect(issues).toEqual([{ from: 14, to: 19, kind: 'repeat', word: 'Alice' }]);
  });

  it('flags every occurrence after the first', () => {
    const issues = styleIssues('Alice, Alice and Alice.');
    expect(kinds(issues)).toEqual(['repeat', 'repeat']);
    expect(issues.map((i) => i.from)).toEqual([7, 17]);
  });

  it('does not flag repeats across paragraphs', () => {
    expect(styleIssues('Alice walked.\n\nAlice talked.')).toEqual([]);
    expect(kinds(styleIssues('Alice walked.\nAlice talked.'))).toEqual(['repeat']);
  });

  it('ignores stop words, fillers, and short words', () => {
    expect(styleIssues('that cat and that dog')).toEqual([]);
    expect(kinds(styleIssues('very good, very bad'))).toEqual(['filler', 'filler']);
    expect(styleIssues('cat sat; cat ran')).toEqual([]);
  });

  it('ignores repeated words inside inline code', () => {
    expect(styleIssues('Alice uses `Alice`')).toEqual([]);
  });
});

describe('styleIssues: phrase lists', () => {
  it('flags clichés', () => {
    const text = 'So, at the end of the day, we win.';
    const issues = styleIssues(text);
    expect(kinds(issues)).toEqual(['cliche']);
    expect(words(text, issues)).toEqual(['at the end of the day']);
  });

  it('flags weak verbs', () => {
    const text = 'She is able to swim.';
    const issues = styleIssues(text);
    expect(kinds(issues)).toEqual(['weak']);
    expect(words(text, issues)).toEqual(['is able to']);
  });

  it('flags redundancies', () => {
    const text = 'Enjoy your free gift.';
    const issues = styleIssues(text);
    expect(kinds(issues)).toEqual(['redundant']);
    expect(words(text, issues)).toEqual(['free gift']);
  });

  it('returns issues sorted by from across kinds', () => {
    const text = 'free gift is very nice at the end of the day';
    const froms = styleIssues(text).map((i) => i.from);
    expect(froms).toEqual([...froms].sort((a, b) => a - b));
    expect(kinds(styleIssues(text))).toEqual(['redundant', 'filler', 'cliche']);
  });

  it('accepts custom rules', () => {
    const rules = { fillers: ['zorp'], cliches: [], weakVerbs: [], redundancies: [], stopWords: [] };
    const issues = styleIssues('a zorp and a very', { rules });
    expect(issues).toEqual([{ from: 2, to: 6, kind: 'filler', word: 'zorp' }]);
  });
});

describe('styleIssues: range', () => {
  it('returns only issues inside the range', () => {
    const text = 'very one. very two. very three.';
    const all = styleIssues(text);
    expect(all).toHaveLength(3);
    const ranged = styleIssues(text, { from: 9, to: 19 });
    expect(ranged).toEqual([all[1]]);
  });

  it('still computes repeats over the whole paragraph', () => {
    const text = 'Alice walked.\nAlice talked.\nAlice sang.';
    const second = text.indexOf('Alice', 1);
    const ranged = styleIssues(text, { from: second, to: text.length });
    expect(ranged.map((i) => i.from)).toEqual([second, text.lastIndexOf('Alice')]);
    const tail = styleIssues(text, { from: text.lastIndexOf('Alice'), to: text.length });
    expect(tail.map((i) => i.from)).toEqual([text.lastIndexOf('Alice')]);
  });
});

describe('styleIssues: performance (Review Focus 3)', () => {
  it('processes a 100,000-character single line in under 50 ms', () => {
    const unit = 'The quick brown fox jumps over the lazy dog and is very happy. ';
    const text = unit.repeat(Math.ceil(100_000 / unit.length)).slice(0, 100_000);
    expect(text).not.toContain('\n');
    styleIssues(text);
    const issues = styleIssues(text);
    // Best of three, so a busy machine doesn't fail a budget meant for slow code.
    const elapsed = Math.min(...[0, 1, 2].map(() => {
      const t0 = performance.now();
      styleIssues(text);
      return performance.now() - t0;
    }));
    expect(issues.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(50);
  });

  test('flags the writer’s custom words and phrases, case-insensitively', () => {
    const issues = styleIssues('The Synergy of a deep dive is clear.', { custom: ['synergy', 'deep dive'] });
    expect(issues.filter((i) => i.kind === 'custom').map((i) => i.word)).toEqual(['Synergy', 'deep dive']);
  });

  test('reports only the requested kinds', () => {
    const text = 'It is very very basically a fact.';
    expect(styleIssues(text, { kinds: ['repeat'] }).every((i) => i.kind === 'repeat')).toBe(true);
    expect(styleIssues(text, { kinds: [] })).toEqual([]);
  });
});

describe('style check in any language', () => {
  const words = (issues: { from: number; to: number }[], text: string) => issues.map((i) => text.slice(i.from, i.to));

  it('matches words with accents and umlauts as whole words', () => {
    const text = 'Un café très noir, évidemment. Ein größeres Haus.';
    const custom = styleIssues(text, { custom: ['café', 'évidemment', 'größeres'], kinds: ['custom'] });
    expect(words(custom, text)).toEqual(['café', 'évidemment', 'größeres']);
  });

  it('never matches inside a longer word', () => {
    const text = 'cafés and größeresHaus';
    expect(styleIssues(text, { custom: ['café', 'größeres'], kinds: ['custom'] })).toEqual([]);
  });

  it('repeated words are whole words in any script', () => {
    const text = 'Die größte Stadt hat die größte Brücke.';
    expect(words(styleIssues(text, { kinds: ['repeat'] }), text)).toContain('größte');
  });
});

describe('style rules per language', () => {
  const flagged = (text: string, lang: Parameters<typeof rulesFor>[0]) =>
    styleIssues(text, { rules: rulesFor(lang) }).map((i) => `${i.kind}:${text.slice(i.from, i.to)}`);

  it('German, French, Spanish and Italian each have their own lists', () => {
    expect(flagged('Das ist eigentlich ein weißer Schimmel.', 'de')).toEqual(['filler:eigentlich', 'redundant:weißer Schimmel']);
    expect(flagged('Il faut vraiment sortir dehors.', 'fr')).toEqual(['filler:vraiment', 'redundant:sortir dehors']);
    expect(flagged('Es básicamente un regalo gratis.', 'es')).toEqual(['filler:básicamente', 'redundant:regalo gratis']);
    expect(flagged('È davvero un lasso di tempo.', 'it')).toEqual(['filler:davvero', 'redundant:lasso di tempo']);
  });

  it('English lists do not fire on other languages, and vice versa', () => {
    expect(flagged('Das ist eigentlich gut.', 'en')).toEqual([]);
    expect(flagged('This is actually fine.', 'de')).toEqual([]);
  });

  it('straight and curly apostrophes both match', () => {
    expect(flagged("Il faut le faire au jour d'aujourd'hui.", 'fr')).toEqual(["redundant:au jour d'aujourd'hui"]);
    expect(flagged('Il faut le faire au jour d’aujourd’hui.', 'fr')).toEqual(['redundant:au jour d’aujourd’hui']);
  });
});

