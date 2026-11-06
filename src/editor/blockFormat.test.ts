import { EditorSelection, EditorState } from '@codemirror/state';
import { makeLink, toggleCodeBlock } from './blockFormat';

const apply = (doc: string, from: number, to: number, fn: typeof makeLink) => {
  const state = EditorState.create({ doc, selection: EditorSelection.single(from, to) });
  const next = state.update(fn(state)).state;
  return { text: next.doc.toString(), sel: next.sliceDoc(next.selection.main.from, next.selection.main.to), head: next.selection.main.head };
};

describe('toggleCodeBlock', () => {
  test('fences the selected lines and keeps them selected', () => {
    const r = apply('intro\nlet a = 1\nlet b = 2\nend', 6, 25, toggleCodeBlock);
    expect(r.text).toBe('intro\n```\nlet a = 1\nlet b = 2\n```\nend');
    expect(r.sel).toBe('let a = 1\nlet b = 2');
  });

  test('a second press removes the fence', () => {
    const r = apply('```\nlet a = 1\n```', 4, 13, toggleCodeBlock);
    expect(r.text).toBe('let a = 1');
  });

  test('on an empty line inserts an empty fence with the caret inside', () => {
    const r = apply('text\n\n', 5, 5, toggleCodeBlock);
    expect(r.text).toBe('text\n```\n\n```\n');
    expect(r.head).toBe(9);
  });
});

describe('makeLink', () => {
  test('selected words become the label with the URL selected', () => {
    const r = apply('see docs here', 4, 8, makeLink);
    expect(r.text).toBe('see [docs](https://) here');
    expect(r.sel).toBe('https://');
  });

  test('a selected URL becomes the target with the caret in the label', () => {
    const r = apply('go https://example.com now', 3, 22, makeLink);
    expect(r.text).toBe('go [](https://example.com) now');
    expect(r.head).toBe(4);
  });
});
