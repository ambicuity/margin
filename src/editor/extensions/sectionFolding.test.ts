import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { foldedRanges, syntaxTree } from '@codemirror/language';
import type { EditorView } from '@codemirror/view';
import { makeView } from '../testView';
import { foldAllSections, foldSection, sectionFolding, unfoldAllSections, unfoldSection } from './sectionFolding';

const DOC = [
  '# Book',
  'Intro.',
  '## One',
  'First section.',
  'More of one.',
  '## Two',
  'Second section.',
  '# Appendix',
  'End.',
].join('\n');

function setup(anchor = 0): EditorView {
  const view = makeView({ doc: DOC, anchor, extensions: [markdown({ base: markdownLanguage }), sectionFolding()] });
  syntaxTree(view.state); // parse now
  return view;
}

const folds = (view: EditorView): string[] => {
  const out: string[] = [];
  foldedRanges(view.state).between(0, view.state.doc.length, (from, to) => { out.push(view.state.sliceDoc(from, to)); });
  return out;
};

describe('section folding', () => {
  test('Fold Section hides the section the caret is in, from its heading to the next heading of its level', () => {
    const view = setup(DOC.indexOf('More of one'));
    expect(foldSection(view)).toBe(true);
    expect(folds(view)).toEqual(['\nFirst section.\nMore of one.']);
    expect(view.state.selection.main.head).toBe(DOC.indexOf('## One') + '## One'.length);
  });

  test('on a heading line it folds that heading, sub-sections included', () => {
    const view = setup(1);
    foldSection(view);
    expect(folds(view)).toEqual(['\nIntro.\n## One\nFirst section.\nMore of one.\n## Two\nSecond section.']);
  });

  test('Unfold Section opens it again; text before the first heading has nothing to fold', () => {
    const view = setup(DOC.indexOf('Second'));
    foldSection(view);
    expect(unfoldSection(view)).toBe(true);
    expect(folds(view)).toEqual([]);
    const plain = makeView({ doc: 'No headings here.', extensions: [markdown({ base: markdownLanguage }), sectionFolding()] });
    expect(foldSection(plain)).toBe(false);
  });

  test('Fold All folds every top-level section; Unfold All opens everything', () => {
    const view = setup(0);
    foldAllSections(view);
    expect(folds(view)).toHaveLength(2);
    expect(view.state.doc.toString()).toBe(DOC);
    unfoldAllSections(view);
    expect(folds(view)).toEqual([]);
  });

  test('every heading line has a fold button; it folds and unfolds its section', () => {
    const view = setup(DOC.length);
    const buttons = Array.from(view.contentDOM.querySelectorAll<HTMLElement>('.cm-fold-toggle'));
    expect(buttons).toHaveLength(4);
    expect(buttons[1]).toHaveAttribute('aria-label', 'Fold section');
    buttons[1]!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    expect(folds(view)).toEqual(['\nFirst section.\nMore of one.']);
    const folded = view.contentDOM.querySelectorAll<HTMLElement>('.cm-fold-toggle')[1]!;
    expect(folded).toHaveAttribute('aria-label', 'Unfold section');
    expect(view.contentDOM.querySelector('.cm-foldPlaceholder')).toHaveTextContent('2 lines');
    folded.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    expect(folds(view)).toEqual([]);
  });

  test('moving the caret into a folded section opens it', () => {
    const view = setup(DOC.indexOf('More of one'));
    foldSection(view);
    view.dispatch({ selection: { anchor: DOC.indexOf('More of one') } });
    expect(folds(view)).toEqual([]);
  });

  test('the fold button adds nothing to the line’s text', () => {
    const view = setup(0);
    const heading = view.contentDOM.querySelector('.cm-line')!;
    expect(heading.textContent).toBe('# Book');
  });

  test('Fold All puts the caret on the heading of the section it was in, not the first one', () => {
    const view = setup(DOC.indexOf('End.'));
    foldAllSections(view);
    expect(view.state.selection.main.head).toBe(DOC.indexOf('# Appendix') + '# Appendix'.length);
  });

  test('Fold All with the caret on a sub-heading moves it to the top heading (it would be hidden in the fold)', () => {
    const view = setup(DOC.indexOf('## Two') + 3);
    foldAllSections(view);
    expect(view.state.selection.main.head).toBe('# Book'.length);
  });

  test('Fold All leaves the caret where it is on a top-level heading', () => {
    const view = setup(DOC.indexOf('# Appendix') + 2);
    foldAllSections(view);
    expect(view.state.selection.main.head).toBe(DOC.indexOf('# Appendix') + 2);
  });
});

