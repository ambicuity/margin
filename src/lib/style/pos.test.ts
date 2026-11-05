import { describe, expect, it } from 'vitest';
import { posTags, posTagsInRange, type PosTag } from './pos';

const find = (text: string, tags: PosTag[], word: string) =>
  tags.find((t) => text.slice(t.from, t.to) === word);

describe('posTags', () => {
  const text = 'Alice ran quickly over the green hill and sat.';

  it('tags nouns, verbs, adverbs, adjectives, and conjunctions', () => {
    const tags = posTags(text);
    expect(find(text, tags, 'Alice')?.cls).toBe('noun');
    expect(find(text, tags, 'ran')?.cls).toBe('verb');
    expect(find(text, tags, 'quickly')?.cls).toBe('adv');
    expect(find(text, tags, 'green')?.cls).toBe('adj');
    expect(find(text, tags, 'and')?.cls).toBe('conj');
    expect(find(text, tags, 'hill')?.cls).toBe('noun');
  });

  it('does not tag determiners or prepositions', () => {
    const tags = posTags(text);
    expect(find(text, tags, 'the')).toBeUndefined();
    expect(find(text, tags, 'over')).toBeUndefined();
  });

  it('returns offsets into the original text, sorted by from', () => {
    const tags = posTags(text);
    expect(tags[0]).toEqual({ from: 0, to: 5, cls: 'noun' });
    const froms = tags.map((t) => t.from);
    expect(froms).toEqual([...froms].sort((a, b) => a - b));
  });

  it('skips words inside inline code and fenced blocks', () => {
    const t = 'Alice `ran` fast.\n\n```\nhill green\n```\n\nBob sat.';
    const tags = posTags(t);
    expect(find(t, tags, 'Alice')?.cls).toBe('noun');
    expect(find(t, tags, 'Bob')?.cls).toBe('noun');
    expect(find(t, tags, 'ran')).toBeUndefined();
    expect(find(t, tags, 'hill')).toBeUndefined();
    expect(find(t, tags, 'green')).toBeUndefined();
  });

  it('strips a trailing possessive from the tagged span', () => {
    const t = "Alice's hat.";
    const tags = posTags(t);
    expect(tags[0]).toEqual({ from: 0, to: 5, cls: 'noun' });
  });

  it('returns an empty list for empty text', () => {
    expect(posTags('')).toEqual([]);
  });
});

describe('posTagsInRange', () => {
  const text = 'First paragraph with Alice.\n\nAlice ran quickly over the green hill and sat.\n\nLast words here.';

  it('offsets match posTags for the same words', () => {
    const start = text.indexOf('Alice ran');
    const end = text.indexOf('sat.') + 4;
    const ranged = posTagsInRange(text, start, end);
    const full = posTags(text);
    for (const word of ['Alice', 'ran', 'quickly', 'green', 'and']) {
      const a = ranged.find((t) => text.slice(t.from, t.to) === word && t.from >= start);
      const b = full.find((t) => text.slice(t.from, t.to) === word && t.from >= start);
      expect(a).toBeDefined();
      expect(a).toEqual(b);
    }
  });

  it('snaps to paragraph boundaries so partial sentences are still tagged', () => {
    const mid = text.indexOf('quickly');
    const ranged = posTagsInRange(text, mid, mid + 3);
    expect(find(text, ranged, 'quickly')?.cls).toBe('adv');
    expect(find(text, ranged, 'Alice')?.from).toBe(text.indexOf('Alice ran'));
  });

  it('does not tag paragraphs outside the snapped range', () => {
    const start = text.indexOf('Alice ran');
    const ranged = posTagsInRange(text, start, start + 5);
    expect(find(text, ranged, 'First')).toBeUndefined();
    expect(find(text, ranged, 'Last')).toBeUndefined();
  });

  it('returns the cached array for a repeated call', () => {
    const a = posTagsInRange(text, 0, 10);
    const b = posTagsInRange(text, 0, 10);
    expect(b).toBe(a);
  });
});
