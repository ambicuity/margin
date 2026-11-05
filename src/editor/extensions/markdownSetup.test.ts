import { insertNewlineContinueMarkup } from '@codemirror/lang-markdown';
import { makeView, runInputHandlers } from '../testView';
import { dedentOrNothing, insertTabOrIndent, markdownSetup, shouldWrapSelection } from './markdownSetup';

const setup = () => markdownSetup({ smartQuotes: () => false });

describe('shouldWrapSelection', () => {
  test('recognises the wrapping pairs', () => {
    expect(shouldWrapSelection('*')).toBe('*');
    expect(shouldWrapSelection('_')).toBe('_');
    expect(shouldWrapSelection('~')).toBe('~');
    expect(shouldWrapSelection('`')).toBe('`');
    expect(shouldWrapSelection('(')).toBe(')');
    expect(shouldWrapSelection('[')).toBe(']');
    expect(shouldWrapSelection('{')).toBe('}');
    expect(shouldWrapSelection('"')).toBe('"');
    expect(shouldWrapSelection('a')).toBeNull();
  });
});

describe('markdownSetup input handling', () => {
  test('wraps a selection when typing a pair character', () => {
    const view = makeView({ doc: 'say hi', anchor: 4, head: 6, extensions: setup() });

    expect(runInputHandlers(view, 4, 6, '*')).toBe(true);

    expect(view.state.doc.toString()).toBe('say *hi*');
    expect([view.state.selection.main.from, view.state.selection.main.to]).toEqual([5, 7]);
  });

  test('closes brackets when nothing is selected', () => {
    const view = makeView({ doc: '', extensions: setup() });

    expect(runInputHandlers(view, 0, 0, '(')).toBe(true);

    expect(view.state.doc.toString()).toBe('()');
  });

  test('leaves single quotes and asterisks alone without a selection', () => {
    const view = makeView({ doc: '', extensions: setup() });

    expect(runInputHandlers(view, 0, 0, "'")).toBe(false);
    expect(runInputHandlers(view, 0, 0, '*')).toBe(false);
  });

  test('continues lists on Enter via the markdown keymap command', () => {
    const view = makeView({ doc: '- a', anchor: 3, extensions: setup() });

    expect(insertNewlineContinueMarkup(view)).toBe(true);

    expect(view.state.doc.toString()).toBe('- a\n- ');
  });
});

describe('tab commands', () => {
  test('indents list items and multi-line selections', () => {
    const list = makeView({ doc: '- item', anchor: 6, extensions: setup() });
    insertTabOrIndent(list);
    expect(list.state.doc.toString()).toBe('  - item');

    const multi = makeView({ doc: 'a\nb', anchor: 0, head: 3, extensions: setup() });
    insertTabOrIndent(multi);
    expect(multi.state.doc.toString()).toBe('  a\n  b');
  });

  test('inserts a tab character on a plain line', () => {
    const view = makeView({ doc: 'ab', anchor: 1, extensions: setup() });

    insertTabOrIndent(view);

    expect(view.state.doc.toString()).toBe('a\tb');
  });

  test('shift-tab dedents', () => {
    const view = makeView({ doc: '  - item', anchor: 8, extensions: setup() });

    expect(dedentOrNothing(view)).toBe(true);

    expect(view.state.doc.toString()).toBe('- item');
  });
});
