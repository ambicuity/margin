/**
 * macOS can ask the web view to format text itself (Touch Bar, Font menu,
 * the web view's own ⌘B / ⌘I). Those arrive as `beforeinput` format events;
 * they become Markdown toggles instead of rich-text markup.
 */
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { toggleInline, type InlineKind } from '../inlineFormat';

const FORMATS: Record<string, InlineKind | null> = {
  formatBold: 'bold',
  formatItalic: 'italic',
  formatStrikeThrough: 'strike',
  // Markdown has no underline: swallow it so no <u> markup sneaks in.
  formatUnderline: null,
};

export function nativeFormatting(): Extension {
  return EditorView.domEventHandlers({
    beforeinput(event, view) {
      if (!(event.inputType in FORMATS)) return false;
      event.preventDefault();
      const kind = FORMATS[event.inputType];
      if (kind) view.dispatch(toggleInline(view.state, kind));
      return true;
    },
  });
}
