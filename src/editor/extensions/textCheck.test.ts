import type { EditorView } from '@codemirror/view';
import { setTextCheckForTests, type TextCheckTransport, type TextIssue } from '../../lib/text/textCheck';
import { makeView } from '../testView';
import { issueAt, runTextCheckNow, textCheck, type TextCheckConfig } from './textCheck';

const BAD = ['sentance', 'mispelled', 'Fehller'];

/** Marks the BAD words as spelling and "She have" as grammar; records what was asked. */
function fakeChecker() {
  const asked: { text: string; language: string | null }[][] = [];
  const transport: TextCheckTransport = {
    check: async (items, grammar) => {
      asked.push(items);
      return items.map(({ text }) => {
        const issues: TextIssue[] = [];
        for (const w of BAD) {
          const at = text.indexOf(w);
          if (at >= 0) issues.push({ from: at, to: at + w.length, kind: 'spelling', message: null, corrections: [] });
        }
        const g = text.indexOf('She have');
        if (grammar && g >= 0) issues.push({ from: g + 4, to: g + 8, kind: 'grammar', message: 'Use “has”.', corrections: ['has'] });
        return issues;
      });
    },
    guesses: async () => [],
    learn: async () => undefined,
    ignore: async () => undefined,
  };
  return { transport, asked };
}

const CONFIG: TextCheckConfig = { spelling: true, grammar: true, language: 'en', auto: true };

async function setup(doc: string, config: Partial<TextCheckConfig> = {}): Promise<{ view: EditorView; asked: { text: string; language: string | null }[][] }> {
  const fake = fakeChecker();
  setTextCheckForTests(fake.transport);
  const view = makeView({ doc, anchor: 0, extensions: textCheck(() => ({ ...CONFIG, ...config })) });
  await runTextCheckNow(view);
  return { view, asked: fake.asked };
}

const marked = (view: EditorView, cls: string): string[] =>
  Array.from(view.contentDOM.querySelectorAll(`.${cls}`)).map((e) => e.textContent ?? '');

describe('spelling and grammar underlines', () => {
  afterEach(() => setTextCheckForTests(undefined));

  test('misspellings and grammar in text already there are marked', async () => {
    const { view } = await setup('This sentance has a mispelled word.\n\nShe have three cats.');
    expect(marked(view, 'cm-spelling')).toEqual(['sentance', 'mispelled']);
    expect(marked(view, 'cm-grammar')).toEqual(['have']);
    expect(view.contentDOM.querySelector('.cm-grammar')).toHaveAttribute('title', 'Use “has”.');
  });

  test('each paragraph goes in its own language; markup is never sent', async () => {
    const { asked } = await setup('This sentance is English, plainly.\n\nIch habe einen Fehller gemacht und das ist wirklich nicht schlimm.\n\nSee [[Wikilnk]] here.');
    const items = asked[0]!;
    expect(items.map((i) => i.language)).toEqual(['en', 'de', 'en']);
    expect(items[2]!.text).not.toContain('Wikilnk');
  });

  test('switched off: nothing is checked or marked; grammar alone can be off', async () => {
    const off = await setup('This sentance.', { spelling: false, grammar: false });
    expect(off.asked).toHaveLength(0);
    expect(marked(off.view, 'cm-spelling')).toEqual([]);
    const noGrammar = await setup('She have a sentance.', { grammar: false });
    expect(marked(noGrammar.view, 'cm-spelling')).toEqual(['sentance']);
    expect(marked(noGrammar.view, 'cm-grammar')).toEqual([]);
  });

  test('editing a marked word clears its mark at once; the rest stay in place', async () => {
    const { view } = await setup('A sentance and a mispelled word.');
    const at = view.state.doc.toString().indexOf('sentance');
    view.dispatch({ changes: { from: at, to: at + 8, insert: 'sentence' } });
    expect(marked(view, 'cm-spelling')).toEqual(['mispelled']);
    expect(issueAt(view, view.state.doc.toString().indexOf('mispelled') + 2)?.kind).toBe('spelling');
  });

  test('the word the caret is still typing is neither marked nor offered corrections on right-click', async () => {
    const { view } = await setup('A sentance');
    const end = view.state.doc.length;
    view.dispatch({ selection: { anchor: end } });
    expect(marked(view, 'cm-spelling')).toEqual([]);
    expect(issueAt(view, end - 3)).toBeNull();
    view.dispatch({ selection: { anchor: 0 } });
    expect(marked(view, 'cm-spelling')).toEqual(['sentance']);
    expect(issueAt(view, end - 3)?.word).toBe('sentance');
  });

  test('headings and table rows are fragments: no grammar marks there, spelling still', async () => {
    const { view } = await setup('# She have a sentance\n\n| She have | x |\n|---|---|\n\nShe have cats.');
    expect(marked(view, 'cm-grammar')).toEqual(['have']);
    expect(view.state.doc.lineAt(view.state.doc.toString().lastIndexOf('have')).text).toBe('She have cats.');
    expect(marked(view, 'cm-spelling')).toEqual(['sentance']);
  });

  test('no checker (the browser build): nothing is marked', async () => {
    setTextCheckForTests(null);
    const view = makeView({ doc: 'This sentance.', extensions: textCheck(() => CONFIG) });
    await runTextCheckNow(view);
    expect(marked(view, 'cm-spelling')).toEqual([]);
  });
});
