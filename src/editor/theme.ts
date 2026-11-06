/** Editor theme built from the prototype's editor styles and the CSS tokens in `tokens.css`. */
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

export interface ThemeOptions {
  font: string;
  fontSize: number;
  lineChars: number;
}

export const LINE_HEIGHT = 1.75;
export const COLUMN_CHAR_WIDTH = 0.6;
/** Top: the prototype's 12vh + 40px, less the 56px header that sits above the editor here. */
export const EDITOR_PADDING = 'calc(12vh - 16px) clamp(18px, 6%, 48px) 34vh';
/**
 * Typewriter starts at the top like normal; the tall bottom padding lets the last
 * line scroll up to the middle, so centring begins once the text reaches it.
 */
export const TYPEWRITER_PADDING = 'calc(12vh - 16px) clamp(18px, 6%, 48px) 55vh';

/** Column width in px: `fontSize * 0.6 * lineChars`, as the prototype computed it. */
export function columnWidth(fontSize: number, lineChars: number): number {
  return Math.round(fontSize * COLUMN_CHAR_WIDTH * lineChars);
}

function fontStack(font: string): string {
  return `'${font}', ui-monospace, Menlo, monospace`;
}

type Rules = Record<string, Record<string, string>>;

const accentUnderline = { textDecorationColor: 'var(--accent)' };
/** Hide Authors: text by a hidden author fades almost out of sight. */
const hiddenAuthor = { opacity: '0.18', transition: 'opacity var(--dur-base) var(--ease-out)' };

/** Layout, typography, caret and selection: the parts that depend on the options. */
function layoutRules(opts: ThemeOptions): Rules {
  const font = fontStack(opts.font);
  return {
    '&': { backgroundColor: 'transparent', color: 'var(--ink)', height: '100%' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': { fontFamily: font, lineHeight: String(LINE_HEIGHT), padding: EDITOR_PADDING, overflow: 'auto' },
    '.margin-editor--typewriter & .cm-scroller': { padding: TYPEWRITER_PADDING },
    '.cm-content': {
      fontFamily: font,
      fontSize: `${opts.fontSize}px`,
      lineHeight: String(LINE_HEIGHT),
      maxWidth: `${columnWidth(opts.fontSize, opts.lineChars)}px`,
      width: '100%',
      margin: '0 auto',
      padding: '0',
      caretColor: 'var(--accent)',
      color: 'var(--ink)',
      userSelect: 'text',
      WebkitUserSelect: 'text',
      cursor: 'text',
      tabSize: '4',
    },
    '.cm-line': { padding: '0' },
    '.cm-cursor, .cm-dropCursor': { borderLeft: '2px solid var(--accent)' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': {
      background: 'var(--sel)',
    },
    '.cm-content ::selection': { background: 'var(--sel)' },
    '.cm-matchingBracket, .cm-nonmatchingBracket': { background: 'none', outline: 'none' },
    '.cm-searchMatch, .cm-searchMatch.cm-searchMatch-selected': { background: 'var(--match)', borderRadius: '2px' },
    '.cm-activeLine': { background: 'transparent' },
  };
}

/** Classes added by the mode plugins: focus dim, part of speech, style check, links, tags. */
function markRules(): Rules {
  return {
    // Drop indicator (extensions/dropTarget.ts): where a dragged image will go.
    '.cm-drop-before': { boxShadow: 'inset 0 2px 0 var(--accent)' },
    '.cm-drop-after': { boxShadow: 'inset 0 -2px 0 var(--accent)' },
    '.cm-placeholder': { color: 'var(--muted)', fontStyle: 'normal' },
    '.cm-dim': { opacity: '0.26', transition: 'opacity var(--dur-base) var(--ease-out)' },
    '.cm-pos-adj': { color: 'var(--syn-adj)' },
    '.cm-pos-noun': { color: 'var(--syn-noun)' },
    '.cm-pos-adv': { color: 'var(--syn-adv)' },
    '.cm-pos-verb': { color: 'var(--syn-verb)' },
    '.cm-pos-conj': { color: 'var(--syn-conj)' },
    '.cm-style-filler': { textDecoration: 'line-through', opacity: '0.5', ...accentUnderline },
    '.cm-style-custom': { textDecoration: 'underline wavy', textUnderlineOffset: '4px', ...accentUnderline },
    '.cm-style-repeat': { textDecoration: 'underline dotted', textUnderlineOffset: '5px', ...accentUnderline },
    '.cm-style-cliche, .cm-style-weak, .cm-style-redundant': {
      textDecoration: 'underline wavy',
      textUnderlineOffset: '3px',
      ...accentUnderline,
    },
    '.cm-wikilink': { color: 'var(--accent-ink)', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' },
    '.cm-wikilink-bracket': { color: 'var(--faint)' },
    // `[[name]]` also parses as a Markdown link; keep that styling off the brackets.
    '.cm-wikilink-bracket *': { color: 'inherit', textDecoration: 'none' },
    '.cm-hashtag': { color: 'var(--accent-ink)' },
    '.cm-author-ai': { color: 'var(--author-ai)' },
    '.cm-author-reference': { color: 'var(--author-ref)' },
    '.margin-editor--hide-ai & .cm-author-ai': hiddenAuthor,
    '.margin-editor--hide-reference & .cm-author-reference': hiddenAuthor,
    '.margin-editor--hide-human & .cm-author-human': hiddenAuthor,
  };
}

/** Completion tooltip and search panel chrome, styled like the prototype popovers. */
function chromeRules(): Rules {
  return {
    '.cm-tooltip': {
      background: 'var(--pop)',
      border: '1px solid var(--pop-border)',
      borderRadius: 'var(--r-md)',
      color: 'var(--ink)',
      boxShadow: 'var(--elev-3)',
      overflow: 'hidden',
    },
    '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'inherit', fontSize: '13px' },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '6px 12px' },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { background: 'var(--sel-pill)', color: 'var(--ink)' },
    '.cm-completionDetail': { color: 'var(--muted)', fontStyle: 'normal', marginLeft: '8px' },
    '.cm-panels': { background: 'var(--pop)', color: 'var(--ink)', borderColor: 'var(--line)' },
    '.cm-panel input, .cm-panel button': {
      background: 'var(--field)',
      color: 'inherit',
      border: '1px solid var(--line)',
      borderRadius: '6px',
    },
  };
}

/** The `EditorView.theme` for the given font, size and line width. */
const themeCache = new Map<string, Extension>();

/**
 * Each EditorView.theme() call injects a new stylesheet, so one theme is kept
 * per distinct option set instead of building a fresh one on every settings change.
 */
export function marginTheme(opts: ThemeOptions): Extension {
  const key = `${opts.font}|${opts.fontSize}|${opts.lineChars}`;
  let theme = themeCache.get(key);
  if (!theme) {
    theme = EditorView.theme({ ...layoutRules(opts), ...markRules(), ...chromeRules() });
    themeCache.set(key, theme);
  }
  return theme;
}
