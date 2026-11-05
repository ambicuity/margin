import { EditorSelection } from '@codemirror/state';
import { makeView } from './testView';
import {
  goTo,
  indentLines,
  insertBlock,
  insertLink,
  moveLine,
  selectAll,
  setHeading,
  toggleLines,
  wrapSelection,
} from './commands';

const sel = (view: ReturnType<typeof makeView>) => view.state.selection.main;

describe('wrapSelection', () => {
  test('wraps the selection with ** and keeps the inner text selected', () => {
    const view = makeView({ doc: 'hello world', anchor: 0, head: 5 });

    expect(wrapSelection(view, '**', '**')).toBe(true);

    expect(view.state.doc.toString()).toBe('**hello** world');
    expect([sel(view).from, sel(view).to]).toEqual([2, 7]);
  });

  test('toggles the wrapper off when the selection already carries it', () => {
    const view = makeView({ doc: '**hello** world', anchor: 0, head: 9 });

    wrapSelection(view, '**', '**');

    expect(view.state.doc.toString()).toBe('hello world');
    expect([sel(view).from, sel(view).to]).toEqual([0, 5]);
  });
});

describe('setHeading', () => {
  test('replaces an existing heading level', () => {
    const view = makeView({ doc: '# T', anchor: 3 });

    setHeading(view, 2);

    expect(view.state.doc.toString()).toBe('## T');
    expect(sel(view).head).toBe(4);
  });

  test('removes the heading when the same level is applied again', () => {
    const view = makeView({ doc: '## T', anchor: 1 });

    setHeading(view, 2);

    expect(view.state.doc.toString()).toBe('T');
  });

  test('adds a heading to a plain line without touching other lines', () => {
    const view = makeView({ doc: 'a\nb\nc', anchor: 2 });

    setHeading(view, 3);

    expect(view.state.doc.toString()).toBe('a\n### b\nc');
  });
});

describe('toggleLines', () => {
  test('adds and removes task markers over all selected lines', () => {
    const view = makeView({ doc: 'a\nb', anchor: 0, head: 3 });

    toggleLines(view, 'task');
    expect(view.state.doc.toString()).toBe('- [ ] a\n- [ ] b');

    view.dispatch({ selection: EditorSelection.single(0, view.state.doc.length) });
    toggleLines(view, 'task');
    expect(view.state.doc.toString()).toBe('a\nb');
  });

  test('numbers ordered lists and replaces other markers', () => {
    const view = makeView({ doc: '- a\n> b', anchor: 0, head: 7 });

    toggleLines(view, 'ol');

    expect(view.state.doc.toString()).toBe('1. a\n2. b');
  });

  test('quotes a single line at the caret', () => {
    const view = makeView({ doc: 'x\ny', anchor: 3 });

    toggleLines(view, 'quote');

    expect(view.state.doc.toString()).toBe('x\n> y');
  });

  test('does not treat a task line as a plain bullet', () => {
    const view = makeView({ doc: '- [ ] a', anchor: 0 });

    toggleLines(view, 'ul');

    expect(view.state.doc.toString()).toBe('- a');
  });
});

describe('insertBlock', () => {
  test('inserts at the start of an empty document', () => {
    const view = makeView({ doc: '' });

    insertBlock(view, '---');

    expect(view.state.doc.toString()).toBe('---');
    expect(sel(view).head).toBe(3);
  });

  test('inserts after the current line separated by a blank line', () => {
    const view = makeView({ doc: 'para\nnext', anchor: 2 });

    insertBlock(view, '---');

    expect(view.state.doc.toString()).toBe('para\n\n---\nnext');
    expect(sel(view).head).toBe(9);
  });
});

describe('insertLink', () => {
  test('wraps the selection in a link and selects the placeholder url', () => {
    const view = makeView({ doc: 'see x', anchor: 4, head: 5 });

    insertLink(view);

    expect(view.state.doc.toString()).toBe('see [x](https://)');
    expect(view.state.sliceDoc(sel(view).from, sel(view).to)).toBe('https://');
  });

  test('uses "link" when nothing is selected', () => {
    const view = makeView({ doc: '' });

    insertLink(view);

    expect(view.state.doc.toString()).toBe('[link](https://)');
  });
});

describe('goTo', () => {
  test('selects the range', () => {
    const view = makeView({ doc: 'abcdef' });

    goTo(view, 2, 3);

    expect([sel(view).from, sel(view).to]).toEqual([2, 5]);
  });
});

describe('moveLine', () => {
  test('moves the current line down and keeps the caret on it', () => {
    const view = makeView({ doc: 'a\nb\nc', anchor: 1 });

    expect(moveLine(view, 1)).toBe(true);

    expect(view.state.doc.toString()).toBe('b\na\nc');
    expect(sel(view).head).toBe(3);
  });

  test('moves the current line up', () => {
    const view = makeView({ doc: 'a\nb\nc', anchor: 4 });

    moveLine(view, -1);

    expect(view.state.doc.toString()).toBe('a\nc\nb');
    expect(sel(view).head).toBe(2);
  });

  test('is a no-op at the document edges', () => {
    const view = makeView({ doc: 'a\nb', anchor: 0 });

    expect(moveLine(view, -1)).toBe(true);
    expect(view.state.doc.toString()).toBe('a\nb');
  });
});

describe('indentLines', () => {
  test('indents every selected line by two spaces', () => {
    const view = makeView({ doc: 'a\nb', anchor: 0, head: 3 });

    indentLines(view, 1);

    expect(view.state.doc.toString()).toBe('  a\n  b');
  });

  test('removes up to two leading spaces or a tab', () => {
    const view = makeView({ doc: '  a\n\tb\n c', anchor: 0, head: 9 });

    indentLines(view, -1);

    expect(view.state.doc.toString()).toBe('a\nb\nc');
  });
});

describe('selectAll', () => {
  test('selects the whole document', () => {
    const view = makeView({ doc: 'abc' });

    selectAll(view);

    expect([sel(view).from, sel(view).to]).toEqual([0, 3]);
  });
});
