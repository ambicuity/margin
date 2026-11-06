/** Click on a `[[link]]` in the editor to open it. */
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

// `[` is excluded inside the name so a run of unclosed `[[` is scanned once, not once per bracket.
const WIKILINK_RE = /\[\[([^[\]\n]+)\]\]/g;

/** The name of the wikilink covering `offset` in `text`, or null. */
export function wikilinkAt(text: string, offset: number): string | null {
  for (const match of text.matchAll(WIKILINK_RE)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (offset >= start && offset <= end) return match[1] ?? null;
  }
  return null;
}

/** Calls `onOpen(name)` when the user clicks inside a wikilink. */
export function wikilinkClick(onOpen: (name: string) => void): Extension {
  return EditorView.domEventHandlers({
    click(event, view) {
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
      if (pos === null) return false;
      const line = view.state.doc.lineAt(pos);
      const name = wikilinkAt(line.text, pos - line.from);
      if (!name) return false;
      onOpen(name);
      return true;
    },
  });
}
