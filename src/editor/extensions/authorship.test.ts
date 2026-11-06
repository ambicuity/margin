import { history, redo, undo } from '@codemirror/commands';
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

  describe('undo history (roadmap #7)', () => {
    const withHistory = () => [history(), ext()];

    test('undoing a deletion brings the text back with its author', () => {
      const view = makeView({ doc: 'Mine. Quoted words. More.', extensions: withHistory() });
      view.dispatch({ effects: setAuthors.of([{ from: 6, to: 19, author: 'reference' }]) });
      view.dispatch({ changes: { from: 6, to: 19 }, userEvent: 'delete.selection' });
      expect(authorSpans(view.state)).toEqual([]);
      undo(view);
      expect(view.state.doc.toString()).toBe('Mine. Quoted words. More.');
      expect(authorSpans(view.state)).toEqual([{ from: 6, to: 19, author: 'reference' }]);
      redo(view);
      expect(authorSpans(view.state)).toEqual([]);
    });

    test('undoing part of a deletion restores only what was deleted', () => {
      const view = makeView({ doc: 'aaaa', extensions: withHistory() });
      view.dispatch({ effects: setAuthors.of([{ from: 0, to: 4, author: 'ai' }]) });
      view.dispatch({ changes: { from: 1, to: 3 }, userEvent: 'delete.selection' });
      expect(authorSpans(view.state)).toEqual([{ from: 0, to: 2, author: 'ai' }]);
      undo(view);
      expect(authorSpans(view.state)).toEqual([{ from: 0, to: 4, author: 'ai' }]);
    });

    test('undo and redo a re-mark', () => {
      const view = makeView({ doc: 'one two three', extensions: withHistory() });
      view.dispatch({ effects: setAuthors.of([{ from: 4, to: 7, author: 'reference' }]) });
      view.dispatch({ effects: markAuthor.of({ from: 0, to: 13, author: 'ai' }) });
      expect(authorSpans(view.state)).toEqual([{ from: 0, to: 13, author: 'ai' }]);
      undo(view);
      expect(authorSpans(view.state)).toEqual([{ from: 4, to: 7, author: 'reference' }]);
      redo(view);
      expect(authorSpans(view.state)).toEqual([{ from: 0, to: 13, author: 'ai' }]);
    });

    test('undoing typing leaves the surrounding marks alone', () => {
      const view = makeView({ doc: 'abcdef', extensions: withHistory() });
      view.dispatch({ effects: setAuthors.of([{ from: 0, to: 6, author: 'ai' }]) });
      view.dispatch({ changes: { from: 3, insert: 'XY' }, userEvent: 'input.type' });
      undo(view);
      expect(view.state.doc.toString()).toBe('abcdef');
      expect(authorSpans(view.state)).toEqual([{ from: 0, to: 6, author: 'ai' }]);
    });
  });

  test('paste over unmarked text, then undo: the restored text carries no Reference mark', () => {
    const v = makeView({ doc: 'Hello wrold.', extensions: [history(), authorship(() => [])] });
    v.dispatch({ changes: { from: 6, to: 11, insert: 'pasted longer text' }, userEvent: 'input.paste' });
    expect(authorSpans(v.state)).toEqual([{ from: 6, to: 24, author: 'reference' }]);
    undo(v);
    expect(v.state.doc.toString()).toBe('Hello wrold.');
    expect(authorSpans(v.state)).toEqual([]);
    redo(v);
    expect(authorSpans(v.state)).toEqual([{ from: 6, to: 24, author: 'reference' }]);
  });
});

