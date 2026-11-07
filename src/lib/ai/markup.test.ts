import { describe, expect, it } from 'vitest';
import { markupChanges } from './markup';

describe('markup an answer changed', () => {
  const doc = 'See [[Earth]] and [[1.2 The white rabbit|the rabbit]].\n\n/margin.png\n\nWrite a tag like #draft. https://example.com';

  it('nothing to report when links, tags, blocks and URLs survive (labels may change)', () => {
    const fr = 'Voir [[Earth|Terre]] et [[1.2 The white rabbit|le lapin]].\n\n/margin.png\n\nÉcrivez un tag comme #draft. https://example.com';
    expect(markupChanges(doc, fr)).toEqual([]);
  });

  it('names what was changed or dropped', () => {
    const broken = 'Voir [[Terre]].\n\nÉcrivez un tag comme #brouillon. https://example.com';
    expect(markupChanges(doc, broken)).toEqual(['[[Earth]]', '[[1.2 The white rabbit]]', '/margin.png', '#draft']);
  });

  it('ignores headings and code', () => {
    expect(markupChanges('# Title\n\n```\n#x [[y]]\n```', '# Titre')).toEqual([]);
  });
});
