import { makeView, textsWithClass } from '../testView';
import { styleCheckDeco } from './styleCheckDeco';

describe('styleCheckDeco', () => {
  test('marks fillers', () => {
    const view = makeView({ doc: 'It was very good.', extensions: styleCheckDeco(() => ({ kinds: ['filler', 'weak', 'cliche', 'redundant', 'repeat', 'custom'], custom: [] })) });

    expect(textsWithClass(view, 'cm-style-filler')).toEqual(['very']);
  });

  test('marks repeated words', () => {
    const view = makeView({ doc: 'the the cat', extensions: styleCheckDeco(() => ({ kinds: ['filler', 'weak', 'cliche', 'redundant', 'repeat', 'custom'], custom: [] })) });

    expect(textsWithClass(view, 'cm-style-repeat')).toEqual(['the']);
  });

  test('marks clichés with the cliche class and survives overlapping issues', () => {
    const view = makeView({ doc: 'At the end of the day it was very very hard.', extensions: styleCheckDeco(() => ({ kinds: ['filler', 'weak', 'cliche', 'redundant', 'repeat', 'custom'], custom: [] })) });

    expect(textsWithClass(view, 'cm-style-cliche').join('')).toBe('At the end of the day');
    expect(textsWithClass(view, 'cm-style-filler').length).toBeGreaterThan(0);
  });

  test('adds nothing when disabled', () => {
    const view = makeView({ doc: 'It was very good.', extensions: styleCheckDeco(() => ({ kinds: [], custom: [] })) });

    expect(textsWithClass(view, 'cm-style-filler')).toEqual([]);
  });

  test('updates after edits', () => {
    const view = makeView({ doc: 'good.', extensions: styleCheckDeco(() => ({ kinds: ['filler', 'weak', 'cliche', 'redundant', 'repeat', 'custom'], custom: [] })) });

    view.dispatch({ changes: { from: 0, insert: 'really ' } });

    expect(textsWithClass(view, 'cm-style-filler')).toEqual(['really']);
  });

  test('shows only the chosen categories and the writer’s custom words', () => {
    const view = makeView({
      doc: 'It was very good synergy.',
      extensions: styleCheckDeco(() => ({ kinds: ['custom'], custom: ['synergy'] })),
    });

    expect(textsWithClass(view, 'cm-style-custom')).toEqual(['synergy']);
    expect(textsWithClass(view, 'cm-style-filler')).toEqual([]);
  });
});
