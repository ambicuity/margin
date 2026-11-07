/**
 * Spelling and grammar underlines from macOS's checker (lib/text/textCheck.ts):
 * the paragraphs on screen are checked shortly after typing stops, each in its
 * own language when the setting is Auto, and only paragraphs that changed are
 * sent again. A word being edited loses its mark at once; the word the caret
 * is still typing is not marked until the caret moves on.
 */
import { Facet, StateEffect, type Extension, type Range } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import type { Language } from '../../lib/text/language';
import { languageFor, maskForChecking, paragraphsIn, textChecker, type TextIssue } from '../../lib/text/textCheck';
import { hasEffect, settingsChanged } from './refresh';

export interface TextCheckConfig {
  spelling: boolean;
  grammar: boolean;
  /** The document's language. */
  language: Language;
  /** The Language setting is Auto: paragraphs may be in other languages. */
  auto: boolean;
}

export interface FoundIssue extends TextIssue {
  /** The marked text, as it was checked. */
  word: string;
  /** The language the paragraph was checked in. */
  language: Language;
}

export const CHECK_DELAY_MS = 450;
/** Headings and table rows are fragments, not sentences: grammar marks there are noise. */
const FRAGMENT_LINE_RE = /^\s*(?:#{1,6}\s|\|)/;
const CACHE_MAX = 3_000;

const checked = StateEffect.define<null>();

/** How each editor reads its settings (the latest value wins). */
const configFacet = Facet.define<() => TextCheckConfig, () => TextCheckConfig>({
  combine: (values) => values[values.length - 1] ?? (() => ({ spelling: false, grammar: false, language: 'en', auto: false })),
});

const MARKS = {
  spelling: Decoration.mark({ class: 'cm-spelling' }),
  grammar: Decoration.mark({ class: 'cm-grammar' }),
};

class TextCheckPlugin {
  issues: FoundIssue[] = [];
  decorations: DecorationSet = Decoration.none;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly cache = new Map<string, TextIssue[]>();
  private running: Promise<void> | null = null;

  constructor(readonly view: EditorView) {
    this.schedule(0);
  }

  private config(): TextCheckConfig {
    return this.view.state.facet(configFacet)();
  }

  /** Forgets every answer (Learn or Ignore changed them). */
  forget(): void {
    this.cache.clear();
  }

  update(update: ViewUpdate): void {
    if (update.docChanged) {
      // Marks follow the text; a mark whose word was edited goes at once.
      this.issues = this.issues.flatMap((issue) => {
        let touched = false;
        update.changes.iterChangedRanges((fromA, toA) => {
          if (fromA <= issue.to && toA >= issue.from) touched = true;
        });
        if (touched) return [];
        return [{ ...issue, from: update.changes.mapPos(issue.from, 1), to: update.changes.mapPos(issue.to, -1) }];
      });
    }
    if (update.docChanged || update.selectionSet || hasEffect(update, checked) || hasEffect(update, settingsChanged)) {
      this.decorations = this.build();
    }
    if (update.docChanged || update.viewportChanged || hasEffect(update, settingsChanged)) this.schedule(CHECK_DELAY_MS);
  }

  destroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }

  /** Only what is marked: the word still being typed has no mark, so no corrections either. */
  issueAt(pos: number): FoundIssue | null {
    const head = this.view.state.selection.main.head;
    return this.issues.find((i) => i.from <= pos && pos <= i.to && this.isMarked(i, head)) ?? null;
  }

  private isMarked(issue: FoundIssue, head: number): boolean {
    return !(issue.kind === 'spelling' && issue.to === head);
  }

  /** Checks now (tests, and the scheduled run). */
  run(): Promise<void> {
    this.running ??= this.check().finally(() => { this.running = null; });
    return this.running;
  }

  private schedule(delay: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run();
    }, delay);
  }

  private build(): DecorationSet {
    const head = this.view.state.selection.main.head;
    const ranges: Range<Decoration>[] = [];
    for (const issue of this.issues) {
      // The word the caret is still typing isn't marked yet.
      if (!this.isMarked(issue, head)) continue;
      const mark = issue.kind === 'grammar' && issue.message
        ? Decoration.mark({ class: 'cm-grammar', attributes: { title: issue.message } })
        : MARKS[issue.kind];
      ranges.push(mark.range(issue.from, issue.to));
    }
    return Decoration.set(ranges, true);
  }

  private async check(): Promise<void> {
    const config = this.config();
    const checker = textChecker();
    const doc = this.view.state.doc;
    if (!checker || (!config.spelling && !config.grammar)) {
      if (this.issues.length) {
        this.issues = [];
        this.view.dispatch({ effects: checked.of(null) });
      }
      return;
    }
    const text = doc.toString();
    const seen = new Set<number>();
    const paragraphs = this.view.visibleRanges
      .flatMap(({ from, to }) => paragraphsIn(text, from, to))
      .filter((p) => !seen.has(p.from) && seen.add(p.from));
    const jobs = paragraphs.map((p) => {
      const masked = maskForChecking(p.text);
      const language = languageFor(masked, config.language, config.auto);
      return { p, masked, language, key: `${language}\u0000${config.grammar ? 1 : 0}\u0000${masked}` };
    });
    const missing = jobs.filter((j) => !this.cache.has(j.key) && j.masked.trim());
    if (missing.length) {
      try {
        const answers = await checker.check(missing.map((j) => ({ text: j.masked, language: j.language })), config.grammar);
        missing.forEach((j, i) => this.remember(j.key, answers[i] ?? []));
      } catch (error) {
        console.warn('Could not check spelling', error);
        return;
      }
    }
    // The text changed while macOS was checking: check again shortly.
    if (this.view.state.doc !== doc) {
      this.schedule(CHECK_DELAY_MS);
      return;
    }
    this.issues = jobs.flatMap(({ p, key, language }) => (this.cache.get(key) ?? [])
      .filter((i) => (i.kind === 'spelling' ? config.spelling : config.grammar))
      .map((i) => ({ ...i, from: p.from + i.from, to: p.from + i.to, word: p.text.slice(i.from, i.to), language }))
      .filter((i) => i.kind === 'spelling' || !FRAGMENT_LINE_RE.test(doc.lineAt(i.from).text)));
    this.view.dispatch({ effects: checked.of(null) });
  }

  private remember(key: string, issues: TextIssue[]): void {
    if (this.cache.size >= CACHE_MAX) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, issues);
  }
}

const theme = EditorView.baseTheme({
  '.cm-spelling': {
    textDecoration: 'underline dotted var(--spelling)',
    textDecorationThickness: '2px',
    textUnderlineOffset: '3px',
  },
  '.cm-grammar': {
    textDecoration: 'underline dotted var(--grammar)',
    textDecorationThickness: '2px',
    textUnderlineOffset: '3px',
  },
});

const plugin = ViewPlugin.define((view) => new TextCheckPlugin(view), { decorations: (p) => p.decorations });

/** Spelling and grammar underlines; `config` is read on every check. */
export function textCheck(config: () => TextCheckConfig): Extension {
  return [configFacet.of(config), plugin, theme];
}

const instance = (view: EditorView): TextCheckPlugin | null => view.plugin(plugin);

/** The spelling or grammar issue at `pos`, for the right-click menu. */
export const issueAt = (view: EditorView, pos: number): FoundIssue | null => instance(view)?.issueAt(pos) ?? null;

/** Checks the visible text now and waits for the answer (tests; after Learn/Ignore). */
export const runTextCheckNow = async (view: EditorView): Promise<void> => {
  await instance(view)?.run();
};

/** Drops what was cached (after Learn or Ignore changed the answers) and checks again. */
export function recheck(view: EditorView): Promise<void> {
  const checker = instance(view);
  if (!checker) return Promise.resolve();
  checker.forget();
  return checker.run();
}
