import { describe, expect, it } from 'vitest';
import { compileCustom, splitPatternList } from './customPatterns';
import { styleIssues } from './styleCheck';

const words = (text: string, custom: string[], kinds = ['custom' as const]) =>
  styleIssues(text, { custom, kinds: [...kinds] }).map((i) => text.slice(i.from, i.to));

describe('splitPatternList', () => {
  it('splits on commas and new lines but not inside /regex/', () => {
    expect(splitPatternList('synergy, /a{1,3}b/\n-very well, -/x,y/')).toEqual(['synergy', '/a{1,3}b/', '-very well', '-/x,y/']);
  });

  it('keeps an escaped slash inside a regex', () => {
    expect(splitPatternList('/and\\/or/, next')).toEqual(['/and\\/or/', 'next']);
  });
});

describe('compileCustom', () => {
  it('reports invalid and empty-matching patterns instead of throwing', () => {
    const { errors, include } = compileCustom(['/(unclosed/', '/a*/', 'fine']);
    expect(errors.map((e) => e.pattern)).toEqual(['/(unclosed/', '/a*/']);
    expect(include).toHaveLength(1);
  });
});

describe('custom patterns in Style Check', () => {
  it('flags regular expression matches, case-insensitively', () => {
    expect(words('We utilise it. They Utilize them.', ['/utili[sz]e/'])).toEqual(['utilise', 'Utilize']);
  });

  it('a regex can contain commas', () => {
    expect(words('aab ab aaaab', ['/\\ba{1,2}b\\b/'])).toEqual(['aab', 'ab']);
  });

  it('exceptions silence custom marks they cover', () => {
    expect(words('Just do it. Just in time.', ['just', '-just in time'])).toEqual(['Just']);
  });

  it('exceptions silence built-in marks too', () => {
    const text = 'It went very well, and it is very big.';
    const found = styleIssues(text, { custom: ['-very well'], kinds: ['filler', 'custom'] }).map((i) => text.slice(i.from, i.to));
    expect(found).toEqual(['very']);
    expect(styleIssues(text, { custom: ['-very well'], kinds: ['filler'] })[0]!.from).toBe(text.lastIndexOf('very'));
  });

  it('regex exceptions work', () => {
    expect(words('item1 item22 item3', ['/item\\d+/', '-/item2\\d/'])).toEqual(['item1', 'item3']);
  });

  it('regex matches inside code are ignored like every other mark', () => {
    expect(words('utilise `utilise`', ['/utilise/'])).toEqual(['utilise']);
  });
});

describe('pattern safety and syntax', () => {
  it('rejects patterns that could take forever (nested repeats)', () => {
    for (const p of ['/(a+)+$/', '/(x*)*/', '/(?:ab+){2,}/']) {
      expect(compileCustom([p]).errors.map((e) => e.pattern)).toEqual([p]);
    }
    expect(compileCustom(['/(ab)+/', '/colou?r/']).errors).toEqual([]);
  });

  it('a regex left open ends at the line', () => {
    expect(splitPatternList('/unclosed\nword')).toEqual(['/unclosed', 'word']);
  });

  it('^ and $ work per line, and /…/flags is a regex', () => {
    expect(words('One.\nVery good.', ['/^very/'])).toEqual(['Very']);
    expect(words('A Very big day', ['/very/i'])).toEqual(['Very']);
    expect(compileCustom(['/x/q']).errors).toHaveLength(1);
  });
});
