/** Style check decorations: fillers, repeats, clichés, weak verbs, redundancies. */
import type { Extension, Range } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { rulesFor, styleIssues, type IssueKind } from '../../lib/style/styleCheck';
import type { Language } from '../../lib/text/language';
import { hasEffect, settingsChanged } from './refresh';

const MARKS: Record<IssueKind, Decoration> = {
  filler: Decoration.mark({ class: 'cm-style-filler' }),
  repeat: Decoration.mark({ class: 'cm-style-repeat' }),
  cliche: Decoration.mark({ class: 'cm-style-cliche' }),
  weak: Decoration.mark({ class: 'cm-style-weak' }),
  redundant: Decoration.mark({ class: 'cm-style-redundant' }),
  custom: Decoration.mark({ class: 'cm-style-custom' }),
};

/** The rules to show and the writer's own words; no kinds means off. */
export interface StyleSetting {
  kinds: readonly IssueKind[];
  custom: readonly string[];
}

function buildStyle(view: EditorView, setting: StyleSetting, language: Language): DecorationSet {
  if (setting.kinds.length === 0) return Decoration.none;
  const text = view.state.doc.toString();
  const ranges: Range<Decoration>[] = [];
  for (const { from, to } of view.visibleRanges) {
    for (const issue of styleIssues(text, { from, to, kinds: setting.kinds, custom: setting.custom, rules: rulesFor(language) })) {
      if (issue.from < issue.to) ranges.push(MARKS[issue.kind].range(issue.from, issue.to));
    }
  }
  ranges.sort((a, b) => a.from - b.from || a.to - b.to);
  return Decoration.set(ranges, true);
}

/** Underlines and strikes style issues in the visible ranges; overlapping marks are allowed. */
export function styleCheckDeco(get: () => StyleSetting, getLanguage: () => Language = () => 'en'): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = buildStyle(view, get(), getLanguage());
      }

      update(update: ViewUpdate): void {
        if (update.docChanged || update.viewportChanged || hasEffect(update, settingsChanged)) {
          this.decorations = buildStyle(update.view, get(), getLanguage());
        }
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}
