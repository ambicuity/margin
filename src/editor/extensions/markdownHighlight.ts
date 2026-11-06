/** Markdown syntax styling from the prototype `buildBackdrop`, plus wikilink and hashtag marks. */
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import type { Extension } from '@codemirror/state';
import { Decoration, MatchDecorator, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { Prec } from '@codemirror/state';
import { isInCode } from './syntax';

export const markdownHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, fontWeight: '600' },
  { tag: [tags.processingInstruction, tags.meta], color: 'var(--faint)', fontWeight: 'normal' },
  { tag: tags.strong, fontWeight: '600' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: [tags.link, tags.url], color: 'var(--accent-ink)', textDecoration: 'underline', textUnderlineOffset: '3px' },
  { tag: tags.monospace, background: 'var(--field)', borderRadius: '3px' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.contentSeparator, color: 'var(--faint)' },
]);

const wikilinkMark = Decoration.mark({ class: 'cm-wikilink' });
const bracketMark = Decoration.mark({ class: 'cm-wikilink-bracket' });
const hashtagMark = Decoration.mark({ class: 'cm-hashtag' });

/** Group 1: `[[name]]`. Groups 2+3: a hashtag with the character before it (no lookbehind for Safari 15). */
const LINK_OR_TAG_RE = /\[\[[^[\]\n]+\]\]|(^|[^\w/&#])(#[A-Za-z][\w-]*)/g;

const linkDecorator = new MatchDecorator({
  regexp: LINK_OR_TAG_RE,
  decorate(add, from, to, match, view) {
    if (isInCode(view.state, from + 1)) return;
    if (match[2] !== undefined) {
      const start = from + (match[1]?.length ?? 0);
      add(start, to, hashtagMark);
      return;
    }
    add(from, from + 2, bracketMark);
    add(from + 2, to - 2, wikilinkMark);
    add(to - 2, to, bracketMark);
  },
});

const linkPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: Parameters<typeof linkDecorator.createDeco>[0]) {
      this.decorations = linkDecorator.createDeco(view);
    }

    update(update: ViewUpdate): void {
      this.decorations = linkDecorator.updateDeco(update, this.decorations);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

/** Syntax highlighting for markdown plus `cm-wikilink*` and `cm-hashtag` marks. */
export function markdownHighlight(): Extension {
  // Prec.high: wikilink and hashtag marks wrap the syntax highlighting, so their styles win.
  return [syntaxHighlighting(markdownHighlightStyle), Prec.high(linkPlugin)];
}
