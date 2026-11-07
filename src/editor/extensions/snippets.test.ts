import { history, undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { makeView } from '../testView';
import { expandSnippet, snippetKeys } from './snippets';

const LIST = [{ abbr: 'sig', text: 'Best,\n{cursor}' }, { abbr: 'hi', text: 'Hello' }];

function view(doc: string, at = doc.length): EditorView {
  return makeView({ doc, anchor: at, extensions: [history(), snippetKeys(() => LIST, () => 'en')] });
}

describe('snippet expansion', () => {
  test('Tab after an abbreviation puts its text in, with the caret at {cursor}', () => {
    const v = view('Thanks. sig');
    expect(expandSnippet(v, LIST, 'en')).toBe(true);
    expect(v.state.doc.toString()).toBe('Thanks. Best,\n');
    expect(v.state.selection.main.head).toBe(v.state.doc.length);
  });

  test('without a {cursor} the caret goes after the text', () => {
    const v = view('hi');
    expandSnippet(v, LIST, 'en');
    expect(v.state.doc.toString()).toBe('Hello');
    expect(v.state.selection.main.head).toBe(5);
  });

  test('no abbreviation before the caret, or text selected: Tab does what it always did', () => {
    expect(expandSnippet(view('design'), LIST, 'en')).toBe(false);
    const selected = makeView({ doc: 'sig', anchor: 0, head: 3 });
    expect(expandSnippet(selected, LIST, 'en')).toBe(false);
  });

  test('one ⌘Z brings the abbreviation back', () => {
    const v = view('sig');
    expandSnippet(v, LIST, 'en');
    undo(v);
    expect(v.state.doc.toString()).toBe('sig');
  });
});
