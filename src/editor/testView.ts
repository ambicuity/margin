/** Shared helpers for editor tests running under jsdom. */
import { EditorSelection, EditorState, type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

const ZERO_RECT = { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, toJSON: () => ({}) };

/** jsdom has no layout: give `Range` the rect methods CodeMirror's measure loop calls. */
function polyfillRangeRects(): void {
  const proto = Range.prototype as unknown as Record<string, unknown>;
  if (typeof proto['getClientRects'] !== 'function') {
    proto['getClientRects'] = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] });
  }
  if (typeof proto['getBoundingClientRect'] !== 'function') {
    proto['getBoundingClientRect'] = () => ZERO_RECT;
  }
}

polyfillRangeRects();

export interface MakeViewOptions {
  doc?: string;
  extensions?: Extension;
  anchor?: number;
  head?: number;
}

/** Create an `EditorView` attached to the document body. */
export function makeView(opts: MakeViewOptions = {}): EditorView {
  const parent = document.createElement('div');
  document.body.appendChild(parent);
  const anchor = opts.anchor ?? 0;
  return new EditorView({
    state: EditorState.create({
      doc: opts.doc ?? '',
      extensions: opts.extensions ?? [],
      selection: EditorSelection.single(anchor, opts.head ?? anchor),
    }),
    parent,
  });
}

/** Run the registered `EditorView.inputHandler`s as typing `text` over `[from, to)` would. */
export function runInputHandlers(view: EditorView, from: number, to: number, text: string): boolean {
  const insert = () => view.state.update({ changes: { from, to, insert: text }, userEvent: 'input.type' });
  return view.state.facet(EditorView.inputHandler).some((handler) => handler(view, from, to, text, insert));
}

/** Text content of every element with `cls` inside the editor content. */
export function textsWithClass(view: EditorView, cls: string): string[] {
  return Array.from(view.contentDOM.querySelectorAll(`.${cls}`), (el) => el.textContent ?? '');
}
