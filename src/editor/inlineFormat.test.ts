import { EditorSelection, EditorState } from '@codemirror/state';
import { toggleInline, type InlineKind } from './inlineFormat';

/** Applies the toggle to `doc` with the selection written as [ ] (or | for a caret). */
function run(doc: string, kind: InlineKind): string {
  const caret = doc.indexOf('|');
  const from = caret >= 0 ? caret : doc.indexOf('[');
  const to = caret >= 0 ? caret : doc.indexOf(']') - 1;
  const text = doc.replace(/[[\]|]/g, '');
  const state = EditorState.create({ doc: text, selection: EditorSelection.single(from, to) });
  const next = state.update(toggleInline(state, kind)).state;
  const sel = next.selection.main;
  const out = next.doc.toString();
  return sel.empty ? `${out.slice(0, sel.from)}|${out.slice(sel.from)}` : `${out.slice(0, sel.from)}[${out.slice(sel.from, sel.to)}]${out.slice(sel.to)}`;
}

describe('toggleInline', () => {
  test('bolds a selection and keeps the words selected', () => {
    expect(run('hello [world]', 'bold')).toBe('hello **[world]**');
  });

  test('a second ⌘B removes the bold instead of stacking markers', () => {
    expect(run('hello **[world]**', 'bold')).toBe('hello [world]');
    expect(run('hello [**world**]', 'bold')).toBe('hello [world]');
  });

  test('italic and bold do not disturb each other', () => {
    expect(run('a **[bold]** b', 'italic')).toBe('a ***[bold]*** b');
    expect(run('a ***[both]*** b', 'italic')).toBe('a **[both]** b');
    expect(run('a ***[both]*** b', 'bold')).toBe('a *[both]* b');
    expect(run('a [**bold**] b', 'italic')).toBe('a *[**bold**]* b');
  });

  test('recognises underscore emphasis', () => {
    expect(run('an _[aside]_ here', 'italic')).toBe('an [aside] here');
    expect(run('a __[strong]__ word', 'bold')).toBe('a [strong] word');
  });

  test('with no selection, formats the word under the caret', () => {
    expect(run('make th|is bold', 'bold')).toBe('make **th|is** bold');
    expect(run('make **th|is** plain', 'bold')).toBe('make th|is plain');
  });

  test('with no word, inserts an empty pair and a second press removes it', () => {
    expect(run('end. |', 'italic')).toBe('end. *|*');
    expect(run('end. *|*', 'italic')).toBe('end. |');
  });

  test('strikethrough and inline code', () => {
    expect(run('[gone]', 'strike')).toBe('~~[gone]~~');
    expect(run('~~[gone]~~', 'strike')).toBe('[gone]');
    expect(run('run [npm test]', 'code')).toBe('run `[npm test]`');
    expect(run('run `[npm test]`', 'code')).toBe('run [npm test]');
  });

  test('formats every selection', () => {
    const state = EditorState.create({
      doc: 'one two',
      selection: EditorSelection.create([EditorSelection.range(0, 3), EditorSelection.range(4, 7)]),
      extensions: EditorState.allowMultipleSelections.of(true),
    });
    expect(state.update(toggleInline(state, 'bold')).state.doc.toString()).toBe('**one** **two**');
  });
});
