import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { tags } from '@lezer/highlight';
import { makeView, textsWithClass } from '../testView';
import { markdownHighlight, markdownHighlightStyle } from './markdownHighlight';

const ext = () => [markdown({ base: markdownLanguage }), markdownHighlight()];

describe('markdownHighlight', () => {
  test('colours wikilinks and brackets separately', () => {
    const view = makeView({ doc: 'see [[Earth]] now', extensions: ext() });

    expect(textsWithClass(view, 'cm-wikilink')).toEqual(['Earth']);
    expect(textsWithClass(view, 'cm-wikilink-bracket')).toEqual(['[[', ']]']);
  });

  test('colours hashtags', () => {
    const view = makeView({ doc: 'tagged #draft and #two-words', extensions: ext() });

    expect(textsWithClass(view, 'cm-hashtag')).toEqual(['#draft', '#two-words']);
  });

  test('defines styles for strong, emphasis, heading and markers', () => {
    expect(markdownHighlightStyle.style([tags.strong])).toBeTruthy();
    expect(markdownHighlightStyle.style([tags.emphasis])).toBeTruthy();
    expect(markdownHighlightStyle.style([tags.heading])).toBeTruthy();
    expect(markdownHighlightStyle.style([tags.processingInstruction])).toBeTruthy();
  });

  test('applies syntax classes to bold text in the DOM', () => {
    const view = makeView({ doc: 'a **bold** b', extensions: ext() });
    const cls = markdownHighlightStyle.style([tags.strong])!;

    expect(textsWithClass(view, cls)).toContain('bold');
  });

  test('wikilink brackets wrap the Markdown link styling, so it can be switched off inside them', () => {
    const view = makeView({ doc: 'see [[Earth]] now', extensions: ext() });
    const brackets = Array.from(view.contentDOM.querySelectorAll('.cm-wikilink-bracket'));
    expect(brackets.length).toBe(2);
    for (const el of brackets) {
      expect(el.parentElement?.classList.contains('cm-line')).toBe(true);
    }
  });
});
