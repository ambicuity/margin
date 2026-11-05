import { CompletionContext, type Completion, type CompletionResult } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { makeView } from '../testView';
import { wikilinkComplete, wikilinkSource } from './wikilinkComplete';

const FILES = [
  { id: 'notes/2.1 Pool of tears.md', name: '2.1 Pool of tears.md' },
  { id: 'Earth.md', name: 'Earth.md' },
];

type Apply = (view: EditorView, completion: Completion, from: number, to: number) => void;

function complete(doc: string, pos: number, activeId: string | null = null): CompletionResult | null {
  const source = wikilinkSource(() => FILES, () => activeId);
  return source(new CompletionContext(EditorState.create({ doc }), pos, false)) as CompletionResult | null;
}

function completeView(view: EditorView, pos: number): CompletionResult {
  const result = wikilinkSource(() => FILES, () => null)(new CompletionContext(view.state, pos, false));
  return result as CompletionResult;
}

describe('wikilinkSource', () => {
  test('ranks Earth first for the query Ear', () => {
    const result = complete('[[Ear', 5);

    expect(result).not.toBeNull();
    expect(result!.from).toBe(2);
    expect(result!.options[0]!.label).toBe('Earth');
  });

  test('labels names without extension and details with the folder', () => {
    const result = complete('[[tears', 7);

    expect(result!.options[0]!.label).toBe('2.1 Pool of tears');
    expect(result!.options[0]!.detail).toBe('notes');
  });

  test('returns null outside a wikilink', () => {
    expect(complete('plain text', 5)).toBeNull();
    expect(complete('[[done]] after', 14)).toBeNull();
  });

  test('excludes the active document', () => {
    const result = complete('[[e', 3, 'Earth.md');

    expect(result!.options.map((o) => o.label)).not.toContain('Earth');
  });
});

describe('wikilinkComplete apply', () => {
  test('inserts the name and consumes an existing closing bracket pair', () => {
    const view = makeView({ doc: 'see [[Ear]] end', anchor: 9, extensions: wikilinkComplete(() => FILES, () => null) });
    const result = completeView(view, 9);
    const option = result.options[0]!;

    (option.apply as Apply)(view, option, result.from, 9);

    expect(view.state.doc.toString()).toBe('see [[Earth]] end');
    expect(view.state.selection.main.head).toBe(13);
  });

  test('closes the link when no brackets follow', () => {
    const view = makeView({ doc: '[[Ear', anchor: 5, extensions: wikilinkComplete(() => FILES, () => null) });
    const result = completeView(view, 5);
    const option = result.options[0]!;

    (option.apply as Apply)(view, option, result.from, 5);

    expect(view.state.doc.toString()).toBe('[[Earth]]');
  });
});
