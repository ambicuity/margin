/** Core markdown editing setup: language, keymaps, bracket pairs, history, wrapping. */
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown, markdownKeymap, markdownLanguage } from '@codemirror/lang-markdown';
import { indentUnit } from '@codemirror/language';
import { EditorSelection, Prec, type Extension } from '@codemirror/state';
import { drawSelection, EditorView, keymap, type Command } from '@codemirror/view';
import { indentLines, moveLine } from '../commands';
import { smartQuotes } from './smartQuotes';
import { clickBelowText } from './clickBelowText';
import { withoutAppShortcuts } from '../reservedKeys';
import { nativeFormatting } from './nativeFormatting';

export interface MarkdownSetupOptions {
  smartQuotes: () => boolean;
}

const INDENT_UNIT = '  ';
const AUTO_CLOSE_BRACKETS = ['(', '[', '{', '"'];
const LIST_LINE_RE = /^\s*([-*+]\s+(\[[ xX]\]\s+)?|\d+[.)]\s+|>\s?)/;
const WRAP_PAIRS: Readonly<Record<string, string>> = {
  '*': '*',
  _: '_',
  '~': '~',
  '`': '`',
  '(': ')',
  '[': ']',
  '{': '}',
  '"': '"',
  '“': '”',
};

/** The closing character for a typed opener that wraps a selection, or null. */
export function shouldWrapSelection(key: string): string | null {
  return WRAP_PAIRS[key] ?? null;
}

function wrapTypedPair(view: EditorView, from: number, to: number, text: string): boolean {
  const right = shouldWrapSelection(text);
  if (!right || from === to) return false;
  const spec = view.state.changeByRange((range) => {
    if (range.empty) {
      return { changes: { from: range.from, insert: text }, range: EditorSelection.cursor(range.from + text.length) };
    }
    return {
      changes: [
        { from: range.from, insert: text },
        { from: range.to, insert: right },
      ],
      range: EditorSelection.range(range.from + text.length, range.to + text.length),
    };
  });
  view.dispatch(spec, { userEvent: 'input.type', scrollIntoView: true });
  return true;
}

function isListOrMultiline(view: EditorView): boolean {
  const { from, to } = view.state.selection.main;
  const first = view.state.doc.lineAt(from);
  return LIST_LINE_RE.test(first.text) || view.state.doc.lineAt(to).number !== first.number;
}

/** Tab: indent list items and multi-line selections, otherwise insert a tab character. */
export const insertTabOrIndent: Command = (view) => {
  if (isListOrMultiline(view)) return indentLines(view, 1);
  view.dispatch(view.state.replaceSelection('\t'), { userEvent: 'input', scrollIntoView: true });
  return true;
};

/** Shift-Tab: always dedent the selected lines. */
export const dedentOrNothing: Command = (view) => indentLines(view, -1);

const editingKeymap = keymap.of([
  { key: 'Tab', run: insertTabOrIndent, shift: dedentOrNothing },
  { key: 'Alt-ArrowUp', run: (view) => moveLine(view, -1) },
  { key: 'Alt-ArrowDown', run: (view) => moveLine(view, 1) },
]);

/** Everything a Markdown document needs besides theme and the mode plugins. */
export function markdownSetup(opts: MarkdownSetupOptions): Extension[] {
  return [
    smartQuotes(opts.smartQuotes),
    editingKeymap,
    EditorView.inputHandler.of(wrapTypedPair),
    markdown({ base: markdownLanguage, addKeymap: false }),
    // Same high precedence markdown({ addKeymap: true }) would use: list continuation on Return.
    Prec.high(keymap.of(withoutAppShortcuts(markdownKeymap))),
    markdownLanguage.data.of({ closeBrackets: { brackets: AUTO_CLOSE_BRACKETS } }),
    closeBrackets(),
    history(),
    drawSelection(),
    EditorView.lineWrapping,
    indentUnit.of(INDENT_UNIT),
    keymap.of(withoutAppShortcuts([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap])),
    clickBelowText(),
    nativeFormatting(),
  ];
}
