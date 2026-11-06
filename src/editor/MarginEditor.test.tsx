import { act, render } from '@testing-library/react';
import { createRef } from 'react';
import { undoDepth } from '@codemirror/commands';
import { authorSpans, setAuthors } from './extensions/authorship';
import { MarginEditor, type MarginEditorHandle, type MarginEditorProps } from './MarginEditor';

function baseProps(overrides: Partial<MarginEditorProps> = {}): MarginEditorProps {
  return {
    docId: 'a.md',
    value: 'hello',
    onChange: vi.fn(),
    onCaret: vi.fn(),
    focus: 'off',
    syntax: [],
    style: { kinds: [], custom: [] },
    hiddenAuthors: [],
    authors: null,
    typewriter: false,
    smartQuotes: true,
    spell: false,
    font: 'IBM Plex Mono',
    fontSize: 16,
    lineChars: 66,
    files: [],
    language: 'en',
    ...overrides,
  };
}

describe('MarginEditor', () => {
  test('an empty document shows a quiet placeholder that goes once there is text', () => {
    const { container, rerender } = render(<MarginEditor {...baseProps({ value: '' })} />);
    expect(container.querySelector('.cm-placeholder')?.textContent).toBe('Start writing…');

    rerender(<MarginEditor {...baseProps({ value: 'Words' })} />);
    expect(container.querySelector('.cm-placeholder')).toBeNull();
  });

  test('mounts one view with the initial value and exposes it through the ref', () => {
    const ref = createRef<MarginEditorHandle>();
    render(<MarginEditor ref={ref} {...baseProps()} />);

    expect(ref.current?.view?.state.doc.toString()).toBe('hello');
    expect(ref.current?.view?.contentDOM.getAttribute('spellcheck')).toBe('false');
  });

  test('reports edits through onChange and caret moves through onCaret', () => {
    const ref = createRef<MarginEditorHandle>();
    const props = baseProps();
    render(<MarginEditor ref={ref} {...props} />);

    act(() => {
      ref.current!.view!.dispatch({ changes: { from: 5, insert: '!' }, selection: { anchor: 6 } });
    });

    expect(props.onChange).toHaveBeenCalledWith('hello!');
    expect(props.onCaret).toHaveBeenCalledWith(6, 6);
  });

  test('replaces the document when value changes from outside', () => {
    const ref = createRef<MarginEditorHandle>();
    const props = baseProps();
    const { rerender } = render(<MarginEditor ref={ref} {...props} />);

    rerender(<MarginEditor ref={ref} {...props} value="external" />);

    expect(ref.current?.view?.state.doc.toString()).toBe('external');
    expect(props.onChange).not.toHaveBeenCalled();
  });

  test('keeps undo history per document when switching docIds', () => {
    const ref = createRef<MarginEditorHandle>();
    const props = baseProps();
    const { rerender } = render(<MarginEditor ref={ref} {...props} />);
    act(() => {
      ref.current!.view!.dispatch({ changes: { from: 5, insert: ' there' } });
    });
    expect(undoDepth(ref.current!.view!.state)).toBe(1);

    rerender(<MarginEditor ref={ref} {...props} docId="b.md" value="second" />);
    expect(ref.current?.view?.state.doc.toString()).toBe('second');
    expect(undoDepth(ref.current!.view!.state)).toBe(0);

    rerender(<MarginEditor ref={ref} {...props} docId="a.md" value="hello there" />);
    expect(ref.current?.view?.state.doc.toString()).toBe('hello there');
    expect(undoDepth(ref.current!.view!.state)).toBe(1);
  });

  test('applies the typewriter class and spellcheck attribute from props', () => {
    const ref = createRef<MarginEditorHandle>();
    const props = baseProps();
    const { container, rerender } = render(<MarginEditor ref={ref} {...props} />);

    rerender(<MarginEditor ref={ref} {...props} typewriter spell />);

    expect(container.querySelector('.margin-editor--typewriter')).not.toBeNull();
    expect(ref.current?.view?.contentDOM.getAttribute('spellcheck')).toBe('true');
  });

  test('placeCaret and getSelection work through the handle', () => {
    const ref = createRef<MarginEditorHandle>();
    render(<MarginEditor ref={ref} {...baseProps()} />);

    act(() => ref.current!.placeCaret(1, 4));

    expect(ref.current!.getSelection()).toBe('ell');
  });

  test('a change from outside keeps the caret and authorship where they were', () => {
    const ref = createRef<MarginEditorHandle>();
    const { rerender } = render(<MarginEditor ref={ref} {...baseProps({ value: 'First line.\nSecond line.' })} />);
    const view = ref.current!.view!;
    view.dispatch({ selection: { anchor: 18 }, effects: setAuthors.of([{ from: 12, to: 18, author: 'ai' }]) });

    // Something outside the editor inserts a line in the middle (a drop, another app).
    rerender(<MarginEditor ref={ref} {...baseProps({ value: 'First line.\n/image.gif\nSecond line.' })} />);

    expect(view.state.doc.toString()).toBe('First line.\n/image.gif\nSecond line.');
    expect(view.state.selection.main.head).toBe(29);
    expect(authorSpans(view.state)).toEqual([{ from: 23, to: 29, author: 'ai' }]);
  });

  test('the document language drives Style Check and the spellchecker', () => {
    const ref = createRef<MarginEditorHandle>();
    const props = baseProps({ value: 'Das ist eigentlich gut.', style: { kinds: ['filler'], custom: [] }, language: 'de' });
    const { rerender } = render(<MarginEditor ref={ref} {...props} />);
    const view = ref.current!.view!;
    expect(view.contentDOM.getAttribute('lang')).toBe('de');
    expect(view.dom.querySelector('.cm-style-filler')?.textContent).toBe('eigentlich');
    rerender(<MarginEditor ref={ref} {...props} language="en" />);
    expect(view.contentDOM.getAttribute('lang')).toBe('en');
    expect(view.dom.querySelector('.cm-style-filler')).toBeNull();
  });
});
