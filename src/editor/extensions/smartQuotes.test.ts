import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { makeView, runInputHandlers } from '../testView';
import { smartQuoteFor, smartQuotes } from './smartQuotes';

const md = () => markdown({ base: markdownLanguage });

describe('smartQuoteFor', () => {
  test('opens a double quote at the start of text', () => {
    expect(smartQuoteFor('', '"')).toBe('“');
  });

  test('closes a double quote after a letter', () => {
    expect(smartQuoteFor('a', '"')).toBe('”');
  });

  test('opens after whitespace or an opening bracket', () => {
    expect(smartQuoteFor(' ', '"')).toBe('“');
    expect(smartQuoteFor('(', "'")).toBe('‘');
    expect(smartQuoteFor('“', "'")).toBe('‘');
  });

  test('closes a single quote after a letter', () => {
    expect(smartQuoteFor('n', "'")).toBe('’');
  });
});

describe('smartQuotes extension', () => {
  test('replaces a typed double quote with a curly one', () => {
    const view = makeView({ doc: 'He said ', anchor: 8, extensions: [md(), smartQuotes(() => true)] });

    expect(runInputHandlers(view, 8, 8, '"')).toBe(true);

    expect(view.state.doc.toString()).toBe('He said “');
    expect(view.state.selection.main.head).toBe(9);
  });

  test('turns three dots into an ellipsis', () => {
    const view = makeView({ doc: 'a..', anchor: 3, extensions: [md(), smartQuotes(() => true)] });

    runInputHandlers(view, 3, 3, '.');

    expect(view.state.doc.toString()).toBe('a…');
    expect(view.state.selection.main.head).toBe(2);
  });

  test('stays out of inline code and fenced code', () => {
    const inline = makeView({ doc: '`ab`', anchor: 2, extensions: [md(), smartQuotes(() => true)] });
    expect(runInputHandlers(inline, 2, 2, '"')).toBe(false);

    const fenced = makeView({ doc: '```\ncode\n```', anchor: 6, extensions: [md(), smartQuotes(() => true)] });
    expect(runInputHandlers(fenced, 6, 6, "'")).toBe(false);
  });

  test('does nothing when disabled or when text is selected', () => {
    const off = makeView({ doc: '', extensions: [md(), smartQuotes(() => false)] });
    expect(runInputHandlers(off, 0, 0, '"')).toBe(false);

    const selected = makeView({ doc: 'ab', anchor: 0, head: 2, extensions: [md(), smartQuotes(() => true)] });
    expect(runInputHandlers(selected, 0, 2, '"')).toBe(false);
  });
});
