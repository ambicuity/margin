/** Part-of-speech colouring over the visible ranges, debounced on edits. */
import { StateEffect, type Extension, type Range } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { onTaggerReady, posTagsInRange, type PosClass } from '../../lib/style/pos';
import type { Language } from '../../lib/text/language';
import { hasEffect, settingsChanged } from './refresh';

/** The parts of speech to colour; empty means off. */
export type SyntaxSetting = readonly PosClass[];

export const POS_DEBOUNCE_MS = 150;

const posRecomputed = StateEffect.define<null>();

const MARKS: Record<PosClass, Decoration> = {
  adj: Decoration.mark({ class: 'cm-pos-adj' }),
  noun: Decoration.mark({ class: 'cm-pos-noun' }),
  adv: Decoration.mark({ class: 'cm-pos-adv' }),
  verb: Decoration.mark({ class: 'cm-pos-verb' }),
  conj: Decoration.mark({ class: 'cm-pos-conj' }),
};

function buildPos(view: EditorView, setting: SyntaxSetting, language: Language): DecorationSet {
  if (setting.length === 0) return Decoration.none;
  const text = view.state.doc.toString();
  const ranges: Range<Decoration>[] = [];
  for (const { from, to } of view.visibleRanges) {
    for (const tag of posTagsInRange(text, from, to, language)) {
      if (tag.from >= tag.to) continue;
      if (!setting.includes(tag.cls)) continue;
      ranges.push(MARKS[tag.cls].range(tag.from, tag.to));
    }
  }
  ranges.sort((a, b) => a.from - b.from || a.to - b.to);
  return Decoration.set(ranges, true);
}

/** Colours words by part of speech with `cm-pos-<cls>` marks; idle when no class is chosen. */
export function posHighlight(get: () => SyntaxSetting, getLanguage: () => Language = () => 'en'): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      private timer: ReturnType<typeof setTimeout> | null = null;

      private readonly stopListening: () => void;

      constructor(view: EditorView) {
        this.decorations = buildPos(view, get(), getLanguage());
        // Another language's tagger loads on first use: redraw when it arrives.
        this.stopListening = onTaggerReady(() => view.dispatch({ effects: posRecomputed.of(null) }));
      }

      update(update: ViewUpdate): void {
        const setting = get();
        if (setting.length === 0) {
          this.decorations = Decoration.none;
          return;
        }
        if (update.docChanged) {
          this.decorations = this.decorations.map(update.changes);
          this.schedule(update.view);
          return;
        }
        const shouldRebuild =
          update.viewportChanged || hasEffect(update, settingsChanged) || hasEffect(update, posRecomputed);
        if (shouldRebuild) this.decorations = buildPos(update.view, setting, getLanguage());
      }

      destroy(): void {
        this.clearTimer();
        this.stopListening();
      }

      private schedule(view: EditorView): void {
        this.clearTimer();
        this.timer = setTimeout(() => {
          this.timer = null;
          view.dispatch({ effects: posRecomputed.of(null) });
        }, POS_DEBOUNCE_MS);
      }

      private clearTimer(): void {
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = null;
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}
