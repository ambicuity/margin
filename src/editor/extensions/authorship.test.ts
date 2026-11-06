import { EditorSelection } from '@codemirror/state';
import { makeView, textsWithClass } from '../testView';
import { authorship, authorSpans, markAuthor, setAuthors } from './authorship';

const ext = (hidden: string[] = []) => authorship(() => hidden as never);

describe('authorship', () => {
  test('pasted text is marked Reference; typed text stays Human', () => {
    const view = makeView({ doc: 'Mine.', anchor: 5, extensions: ext() });
    view.dispatch({ changes: { from: 5, insert: ' A quote.' }, userEvent: 'input.paste' });
    view.dispatch({ changes: { from: view.state.doc.length, insert: ' Me again.' }, userEvent: 'input.type' });
    expect(authorSpans(view.state)).toEqual([{ from: 5, to: 14, author: 'reference' }]);
    expect(textsWithClass(view, 'cm-author-reference').join('')).toBe(' A quote.');
  });

  test('typing inside marked text makes that part Human', () => {
    const view = makeView({ doc: 'abcdef', extensions: ext() });
    view.dispatch({ effects: setAuthors.of([{ from: 0, to: 6, author: 'ai' }]) });
    view.dispatch({ changes: { from: 3, insert: 'XY' }, userEvent: 'input.type' });
    expect(authorSpans(view.state)).toEqual([
      { from: 0, to: 3, author: 'ai' },
      { from: 5, to: 8, author: 'ai' },
    ]);
  });

  test('a selection can be re-marked as AI, Reference or Human', () => {
    const view = makeView({ doc: 'one two three', extensions: ext() });
    view.dispatch({ effects: markAuthor.of({ from: 4, to: 13, author: 'ai' }) });
    view.dispatch({ effects: markAuthor.of({ from: 8, to: 13, author: 'human' }) });
    expect(authorSpans(view.state)).toEqual([{ from: 4, to: 8, author: 'ai' }]);
  });

  test('hiding Human marks the writer’s own text in the visible range', () => {
    const view = makeView({ doc: 'mine ai mine', extensions: ext(['human']) });
    view.dispatch({ effects: setAuthors.of([{ from: 5, to: 7, author: 'ai' }]) });
    expect(textsWithClass(view, 'cm-author-human')).toEqual(['mine ', ' mine']);
  });

  test('marks follow the text through edits elsewhere', () => {
    const view = makeView({ doc: 'abc QUOTE', extensions: ext() });
    view.dispatch({ effects: setAuthors.of([{ from: 4, to: 9, author: 'reference' }]) });
    view.dispatch({ changes: { from: 0, insert: '>> ' }, userEvent: 'input.type', selection: EditorSelection.cursor(3) });
    expect(authorSpans(view.state)).toEqual([{ from: 7, to: 12, author: 'reference' }]);
  });
});
